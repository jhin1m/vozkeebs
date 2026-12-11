import {and, desc, eq, gte, ne} from 'drizzle-orm';
import {constants, existsSync} from 'node:fs';
import {lstat, mkdir, open, readdir, realpath, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {z} from 'zod';
import {type Db, getDb} from '../db/client.ts';
import {auditLog, projects, reviewItems} from '../db/schema.ts';
import {buildColorway, readColorRows} from './keycap-colors.ts';
import {outboxDir, outboxDoneDir, pendingImagesDir} from './paths.ts';
import {colorRowSchema, colorwayProposalSchema, type CrawlProposal, crawlProposalSchema, MAX_COLOR_ROWS, parseProposal, pendingFiles, type PendingPhoto} from './proposals.ts';
import {enqueueReview, removeUnheldFiles} from './review.ts';
import {saveUpload, type Upload} from './upload.ts';
import {MAX_PHOTOS} from './upload-limits.ts';
import {UserError} from './user-error.ts';

// Crawler đọc nội dung do người lạ viết, nên outbox được coi như dữ liệu từ ngoài gửi vào.
// Module này chỉ ghi `review_items` và ảnh chờ duyệt, không bao giờ ghi `projects`. Nó chỉ đọc outbox, không sửa hay xoá gì ở đó.

const MAX_ITEM_BYTES = 256 * 1024;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_ENTRIES = 500;
/** `<topic>-<lần thứ mấy của topic>-<mã nội dung>`, nên xếp theo tên là đúng thứ tự crawler đã ghi. */
const ENTRY_NAME = /^(\d{1,9})-(\d{4,6})-[0-9a-f]{12}$/;
/** Hai thư mục trong `outboxDoneDir`, mỗi mục đã xử lý là một file mang tên mục. File trong `failed` ghi lý do; xoá nó thì mục được nhập lại. */
const IMPORTED = 'imported';
export const FAILED = 'failed';

/** Những trường web theo dõi sau khi mục đã lên trang. Tên và tóm tắt là câu chữ của admin, crawler không đề nghị sửa. */
const TRACKED = ['kind', 'opensOn', 'closesOn'] as const;
type Tracked = (typeof TRACKED)[number];

const proposed = crawlProposalSchema.options[0].shape;
const itemSchema = z.strictObject({
  version: z.literal(1),
  topicId: proposed.topicId,
  rev: z.int().positive(),
  title: z.string().max(300),
  crawledAt: z.iso.datetime(),
  fields: proposed.fields,
  /** Trường có nhắc tới trong bài nhưng crawler không chắc giá trị. */
  uncertain: z.array(z.enum(TRACKED)).max(TRACKED.length),
  evidence: proposed.evidence,
  price: proposed.price,
  vendors: proposed.vendors,
  flags: z.array(z.strictObject({field: z.enum([...TRACKED, 'summary']).nullable(), text: z.string().min(1).max(400)})).max(30),
  /** LLM không đọc được bài, chỉ có tiêu đề và link. */
  incomplete: z.boolean(),
  photos: z.array(z.string().regex(/^[1-9]\.webp$/)).max(MAX_PHOTOS),
  /** Bảng màu viết bằng chữ trong bài GB keycap. Crawler cũ không gửi trường này. */
  colors: z.array(colorRowSchema).max(MAX_COLOR_ROWS).default([]),
});
type OutboxItem = z.output<typeof itemSchema>;

/** Mục không dùng được, thử lại cũng vậy. */
class BadEntry extends Error {}

/** Đọc một file thường, không đi theo symlink và không treo khi gặp pipe. */
export const readPlainFile = async (path: string, limit: number) => {
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new BadEntry('không phải file thường');
    if (info.size > limit) throw new BadEntry(`nặng hơn ${limit} byte`);
    return await handle.readFile();
  } finally {
    await handle.close();
  }
};

const readEntry = async (dir: string, name: string) => {
  const parts = ENTRY_NAME.exec(name);
  if (!parts) throw new BadEntry('tên mục không đúng dạng');
  if (!(await lstat(dir)).isDirectory()) throw new BadEntry('không phải thư mục thường');
  const item = itemSchema.parse(JSON.parse((await readPlainFile(join(dir, 'item.json'), MAX_ITEM_BYTES)).toString('utf8')));
  if (item.topicId !== Number(parts[1]) || item.rev !== Number(parts[2])) throw new BadEntry('tên mục không khớp nội dung');
  const photos: Upload[] = [];
  for (const file of new Set(item.photos)) photos.push({name: file, bytes: await readPlainFile(join(dir, file), MAX_PHOTO_BYTES)});
  return {item, photos};
};

type Draft = {proposal: Omit<CrawlProposal, 'photos'>; flags: string[]; projectId?: number; identity: unknown};
const subjectOf = (topicId: number) => `crawl:${topicId}`;

const decidedItems = (db: Db, topicId: number, status: 'approved' | 'rejected') =>
  db.select().from(reviewItems).where(and(eq(reviewItems.subject, subjectOf(topicId)), eq(reviewItems.status, status))).orderBy(desc(reviewItems.id)).all()
    .flatMap(row => {
      const parsed = parseProposal(row);
      return parsed?.kind === 'crawl' ? [{proposal: parsed.proposal, flags: row.flags, reviewedAt: row.reviewedAt ?? ''}] : [];
    });

/** Trường này có được sửa tay hay khôi phục sau lần duyệt đó không. */
const isEditedSince = (db: Db, projectId: number, key: Tracked, reviewedAt: string) =>
  db.select({after: auditLog.after}).from(auditLog)
    .where(and(eq(auditLog.entityType, 'project'), eq(auditLog.entityId, projectId), ne(auditLog.action, 'approve'), gte(auditLog.createdAt, reviewedAt))).all()
    .some(({after}) => after && key in after);

/** So mục của crawler với web và với những gì admin đã quyết. `null` khi không có gì mới để hỏi. */
const draftProposal = (db: Db, item: OutboxItem): Draft | null => {
  const {topicId, fields, evidence, price, vendors} = item;
  const context = {topicId, evidence, price, vendors};
  const project = db.select().from(projects).where(eq(projects.topicId, topicId)).get();

  if (!project) {
    // Admin đã bỏ qua topic này: chỉ hỏi lại khi IC thành GB hoặc ngày đổi, không hỏi lại vì tiêu đề đổi.
    const refused = decidedItems(db, topicId, 'rejected')[0]?.proposal;
    if (refused?.change === 'new' && TRACKED.every(key => refused.fields[key] === fields[key])) return null;
    const flags = item.flags.map(f => f.text);
    const {kind, opensOn, closesOn} = fields;
    return {proposal: {change: 'new', ...context, fields}, flags, identity: {change: 'new', title: item.title, kind, opensOn, closesOn, flags, incomplete: item.incomplete}};
  }

  const approved = decidedItems(db, topicId, 'approved');
  const flagsOf = (key: Tracked) => item.flags.filter(f => f.field === key).map(f => f.text);
  const changed: Partial<Record<Tracked, string | null>> = {};
  for (const key of TRACKED) {
    const [value, current] = [fields[key], project[key]];
    const lastSeen = approved.find(a => key in a.proposal.fields);
    if (value !== null) {
      // Admin có thể đã nhận đề xuất này sau khi sửa lại ngày; khi đó đừng đề nghị lại giá trị họ vừa bỏ.
      // Nhưng nếu trường được sửa sau lần duyệt thì giá trị cũ trong bài lại là tin mới, ví dụ GB gia hạn rồi rút lại.
      const isSettled = lastSeen && value === lastSeen.proposal.fields[key] && !isEditedSince(db, project.id, key, lastSeen.reviewedAt);
      if (value !== current && !isSettled) changed[key] = value;
    } else if (item.uncertain.includes(key) && current !== null && !flagsOf(key).every(text => lastSeen?.flags.includes(text))) {
      // Bài có nhắc ngày khác nhưng không đọc chắc được: giữ ngày đang có trong ô để admin xem cờ rồi tự sửa.
      changed[key] = current;
    }
  }
  if (!Object.keys(changed).length) return null;
  const flags = item.flags.filter(f => f.field === null || f.field in changed).map(f => f.text);
  const update = crawlProposalSchema.options[1].parse({change: 'update', ...context, fields: changed});
  return {proposal: update, flags, projectId: project.id, identity: {change: 'update', fields: changed, flags}};
};

/** Đề xuất đang chờ của topic này không còn đúng nữa. */
const dropOutdated = (db: Db, topicId: number) =>
  db.update(reviewItems).set({status: 'superseded'}).where(and(eq(reviewItems.subject, subjectOf(topicId)), eq(reviewItems.status, 'pending'))).run();

/**
 * Đề xuất màu cho bộ keycap, tách khỏi đề xuất `crawl` vì admin duyệt riêng. Bảng màu y hệt đã duyệt hoặc bỏ qua thì không hỏi lại.
 * Bài không còn đọc được màu thì đề xuất đang chờ vẫn giữ: LLM đọc lúc được lúc không.
 */
const enqueueColors = (db: Db, item: OutboxItem): boolean => {
  if (!item.colors.length) return false;
  const project = db.select({id: projects.id, category: projects.category, colorway: projects.colorway}).from(projects).where(eq(projects.topicId, item.topicId)).get();
  if ((project ? project.category : item.fields.category) !== 'keycap') return false;
  // Bài ghi đúng màu trang đang có thì không cần hỏi, kể cả khi tên nhóm viết khác lần trước.
  if (project?.colorway && isDeepStrictEqual(buildColorway(readColorRows(item.colors)).colorway, project.colorway)) return false;
  const proposal = colorwayProposalSchema.parse({topicId: item.topicId, rows: item.colors});
  return enqueueReview(db, {
    kind: 'colorway', subject: `colorway:${item.topicId}`, projectId: project?.id, proposal, flags: [], isApprovalFinal: true,
    identity: item.colors.map(({group, base, legend}) => ({group, base, legend})),
  }) === 'added';
};

const importCrawl = async (db: Db, {item, photos}: Awaited<ReturnType<typeof readEntry>>, pendingDir: string): Promise<'added' | 'unchanged'> => {
  const draft = draftProposal(db, item);
  if (!draft) {
    dropOutdated(db, item.topicId);
    return 'unchanged';
  }
  const stored: PendingPhoto[] = [];
  const proposal = {...draft.proposal, photos: stored};
  try {
    for (const photo of photos) stored.push(await saveUpload(photo, pendingDir));
    // Ảnh trùng với file cũ thì dùng lại file đó, và nó có thể vừa bị dọn. Từ đây tới lúc tạo mục không có await, nên không ai chen vào xoá được.
    if (pendingFiles({kind: 'crawl', proposal}).some(file => !existsSync(join(pendingDir, file)))) throw new Error('ảnh vừa bị dọn khỏi thư mục chờ duyệt');
    const outcome = enqueueReview(db, {kind: 'crawl', subject: subjectOf(item.topicId), projectId: draft.projectId, proposal, flags: draft.flags, identity: draft.identity});
    if (outcome === 'added') return 'added';
  } catch (error) {
    removeUnheldFiles(db, pendingFiles({kind: 'crawl', proposal}), pendingDir);
    throw error;
  }
  removeUnheldFiles(db, pendingFiles({kind: 'crawl', proposal}), pendingDir);
  return 'unchanged';
};

const importEntry = async (db: Db, entry: Awaited<ReturnType<typeof readEntry>>, pendingDir: string): Promise<'added' | 'unchanged'> => {
  const crawled = await importCrawl(db, entry, pendingDir);
  return enqueueColors(db, entry.item) || crawled === 'added' ? 'added' : 'unchanged';
};

const exists = (path: string) => lstat(path).then(() => true, () => false);

export interface OutboxResult { added: number; unchanged: number; failed: number; postponed: number }

/** Nhập mọi mục chưa xử lý trong outbox. Mục hỏng được ghi vào `failed`, các mục khác vẫn nhập bình thường. */
export const importOutbox = async (db: Db, {outbox = outboxDir, pending = pendingImagesDir, done = outboxDoneDir} = {}): Promise<OutboxResult> => {
  const result: OutboxResult = {added: 0, unchanged: 0, failed: 0, postponed: 0};
  if (!await exists(outbox)) return result;
  const root = await realpath(outbox);
  const handled = new Set<string>();
  for (const dir of [IMPORTED, FAILED]) {
    await mkdir(join(done, dir), {recursive: true});
    for (const name of await readdir(join(done, dir))) handled.add(name);
  }
  const names = (await readdir(root)).filter(name => !name.startsWith('.') && name !== 'status.json' && !handled.has(name)).sort().slice(0, MAX_ENTRIES);

  for (const name of names) {
    const dir = join(root, name);
    const reject = async (error: unknown) => {
      // Crawler tự xoá mục quá cũ.
      if (!await exists(dir)) return;
      const reason = error instanceof z.ZodError ? error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ') : (error as Error).message;
      await writeFile(join(done, FAILED, name), `${reason}\n`);
      console.warn(`Mục ${JSON.stringify(name)} trong outbox bị lỗi: ${reason.slice(0, 500)}`);
      result.failed++;
    };

    try {
      // Lệnh nhập tay chạy cùng lúc với app có thể vừa xử lý xong mục này.
      if (await exists(join(done, IMPORTED, name))) continue;
      let entry;
      try {
        entry = await readEntry(dir, name);
      } catch (error) {
        await reject(error);
        continue;
      }
      try {
        result[await importEntry(db, entry, pending)]++;
      } catch (error) {
        if (!(error instanceof UserError)) throw error;
        await reject(error);
        continue;
      }
      await writeFile(join(done, IMPORTED, name), '');
    } catch (error) {
      // Database bận, đĩa đầy: không phải lỗi của mục này, lần sau thử lại.
      console.error(`Chưa nhập được mục ${JSON.stringify(name)}:`, error);
      result.postponed++;
    }
  }
  return result;
};

/** Nhập outbox ngay khi app chạy rồi lặp lại, mỗi lúc chỉ có một lần nhập. */
export const startOutboxImport = (every = 5 * 60_000) => {
  const run = async () => {
    try {
      const {added, failed} = await importOutbox(getDb());
      if (added || failed) console.log(`Outbox: thêm ${added} mục vào hàng chờ, ${failed} mục lỗi.`);
    } catch (error) {
      console.error('Không nhập được outbox:', error);
    }
    setTimeout(run, every).unref();
  };
  void run();
};
