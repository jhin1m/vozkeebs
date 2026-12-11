import {and, eq, inArray, ne} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import {existsSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import type {Db} from '../db/client.ts';
import {boards, pricePoints, projects, reviewItems} from '../db/schema.ts';
import {type Tx, writeAudit} from './audit.ts';
import {appendImages, applyPatch, commit, type ImageRef, readEntity, recordPrice, replaceImages} from './edit.ts';
import type {Values} from './fields.ts';
import {topicUrl} from './geekhack.ts';
import {buildColorway, readColorRows} from './keycap-colors.ts';
import {copyImage} from './image-store.ts';
import {imagesDir, pendingImagesDir} from './paths.ts';
import {vietnamToday} from './project-state.ts';
import {crawledFields, newBoardSchema, parseProposal, type ParsedProposal, pendingFiles, type PendingPhoto, sheetProposalSchema} from './proposals.ts';
import {boardSchema, check, checkPairs, fillRange, pricePointSchema, profileSchema, projectSchema} from './records.ts';
import {fold} from './search.ts';
import {UserError} from './user-error.ts';

type ReviewRow = typeof reviewItems.$inferSelect;

type NewReviewItem = Pick<typeof reviewItems.$inferInsert, 'kind' | 'boardId' | 'projectId' | 'proposal' | 'flags'> & {
  subject: string;
  /** Thứ dùng để nhận ra đề xuất cũ; mặc định là chính `proposal`. */
  identity?: unknown;
  /** Đề xuất y hệt đã được duyệt cũng không hỏi lại. Dùng khi duyệt xong thì dữ liệu đã đúng như đề xuất, như màu keycap. */
  isApprovalFinal?: boolean;
};

/**
 * Đưa một đề xuất do máy tạo vào hàng chờ. Đề xuất y hệt đang chờ hoặc đã bị bỏ qua thì không hỏi lại;
 * đề xuất mới cho cùng mục thay thế đề xuất cũ chưa duyệt.
 */
export const enqueueReview = (db: Db, {identity, isApprovalFinal, ...item}: NewReviewItem): 'added' | 'duplicate' =>
  db.transaction(tx => {
    const fingerprint = createHash('sha256').update(JSON.stringify(identity ?? item.proposal)).digest('hex');
    const sameSubject = eq(reviewItems.subject, item.subject);
    tx.update(reviewItems).set({status: 'superseded'})
      .where(and(sameSubject, eq(reviewItems.status, 'pending'), ne(reviewItems.fingerprint, fingerprint))).run();
    const known = tx.select({id: reviewItems.id}).from(reviewItems)
      .where(and(sameSubject, eq(reviewItems.fingerprint, fingerprint), inArray(reviewItems.status, isApprovalFinal ? ['pending', 'rejected', 'approved'] : ['pending', 'rejected'])))
      .get();
    if (known) return 'duplicate';
    tx.insert(reviewItems).values({...item, fingerprint}).run();
    return 'added';
  }, {behavior: 'immediate'});

/** Điều admin chốt khi nhận. Bỏ trống phần nào thì lấy theo đề xuất. */
export interface Decision {
  /** Giá trị đã sửa. Trường không có trong đề xuất bị bỏ qua. */
  values?: Values;
  /** Tên file bản lớn của các ảnh được nhận. Với IC/GB, ảnh đầu tiên làm ảnh bìa. */
  photos?: string[];
}
export interface ImageDirs { pending: string; approved: string }
const DIRS: ImageDirs = {pending: pendingImagesDir, approved: imagesDir};

/** Đường dẫn gợi ý cho phím mới, admin sửa được trước khi đăng. */
const suggestSlug = (name: string) => fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');

/** Ô để admin tạo phím, khi người xem gửi cho một phím chưa có trên web. */
const newBoardValues = (boardName: string | null): Values =>
  boardName === null ? {} : {slug: suggestSlug(boardName), name: boardName, maker: null, layout: null};

/** Các ô sửa được của một đề xuất, kèm giá trị đề xuất. */
export const proposedValues = (parsed: ParsedProposal): Values => {
  switch (parsed.kind) {
    case 'sheet': return parsed.proposal.change === 'new' ? parsed.proposal.board : parsed.proposal.change === 'update' ? parsed.proposal.fields : {};
    case 'crawl': return parsed.proposal.fields;
    case 'profile': return parsed.proposal.fields;
    case 'colorway': return {colorway: buildColorway(readColorRows(parsed.proposal.rows)).colorway};
    case 'photo': return {...newBoardValues(parsed.proposal.boardName), author: parsed.proposal.author};
    case 'price': {
      const {boardName, marketMin, marketMax, observedOn, evidenceUrl} = parsed.proposal;
      return {...newBoardValues(boardName), marketMin, marketMax, observedOn, evidenceUrl};
    }
  }
};

/** Admin chọn nhóm ở trình duyệt nên server chỉ biết bộ màu chưa đủ, không biết thiếu nhóm nào; bảng duyệt đã chỉ ra nhóm thiếu. */
export const COLORWAY_INCOMPLETE = 'Chưa đủ màu nền và màu chữ. Chọn màu cho các ô còn trống trong bảng.';

const STATUS_TEXT = {approved: 'đăng', rejected: 'từ chối'} as const;

/** Giành quyền xử lý: chỉ người đầu tiên đổi được trạng thái, người sau nhận lỗi và không ghi gì. */
const claim = (tx: Tx, id: number, status: 'approved' | 'rejected', actor: string): ReviewRow => {
  const claimed = tx.update(reviewItems).set({status, reviewedBy: actor, reviewedAt: new Date().toISOString()})
    .where(and(eq(reviewItems.id, id), eq(reviewItems.status, 'pending'))).returning().get();
  if (claimed) return claimed;
  const item = tx.select().from(reviewItems).where(eq(reviewItems.id, id)).get();
  if (!item) throw new UserError('Không có đề xuất này.', {status: 404});
  throw new UserError(item.status === 'approved' || item.status === 'rejected'
    ? `Mục này đã được ${item.reviewedBy} ${STATUS_TEXT[item.status]} trước đó. Không có gì bị ghi thêm.`
    : 'Đã có đề xuất mới hơn cho mục này. Hãy xem đề xuất mới trong hàng chờ.', {status: 409});
};

const choosePhotos = (offered: PendingPhoto[], chosen: string[]) => chosen.map(file => {
  const photo = offered.find(p => p.largeFile === file);
  if (!photo) throw new UserError('Ảnh được chọn không thuộc đề xuất này.');
  return photo;
});

const requireBoard = (item: ReviewRow) => {
  if (item.boardId === null) throw new UserError('Đề xuất không gắn với phím nào. Hãy từ chối mục này.');
  return item.boardId;
};

const insertBoard = (tx: Tx, board: typeof boards.$inferInsert) => {
  const row = tx.insert(boards).values(board).onConflictDoNothing({target: boards.slug}).returning({id: boards.id}).get();
  if (!row) throw new UserError('Đã có phím dùng đường dẫn này.', {status: 409, fields: {slug: 'Đường dẫn đã có phím khác dùng'}});
  return row.id;
};

/** Ghi nội dung được nhận. Trả về phím hoặc IC/GB liên quan. */
const apply = (tx: Tx, item: ReviewRow, parsed: ParsedProposal, values: Values, photos: ImageRef[], actor: string): {boardId: number} | {projectId: number} => {
  const by = {actor, action: 'approve'} as const;
  const today = vietnamToday();
  // Mục mới: coi như trước đó đang ẩn, để khôi phục từ nhật ký là gỡ nó khỏi web.
  const created = (entityType: 'board' | 'project', entityId: number, after: Values) =>
    writeAudit(tx, {...by, entityType, entityId, before: {isHidden: true}, after: {...after, isHidden: false}});
  /** Phím của ảnh hoặc giá người xem gửi. Phím chưa có thì tạo từ các ô admin điền; phần còn lại của `values` thuộc về ảnh hoặc giá. */
  const sentFor = (boardName: string | null): [number, Values] => {
    if (item.boardId !== null || boardName === null) return [requireBoard(item), values];
    const {slug, name, maker, layout, ...rest} = values;
    const board = check(newBoardSchema, {slug, name, maker, layout});
    const boardId = insertBoard(tx, board);
    created('board', boardId, board);
    return [boardId, rest];
  };

  switch (parsed.kind) {
    case 'sheet': {
      if (parsed.proposal.change === 'new') {
        const {board} = check(sheetProposalSchema.options[0], {change: 'new', board: values});
        checkPairs(board);
        const boardId = insertBoard(tx, board);
        if (board.marketMin !== null && board.marketMax !== null) {
          tx.insert(pricePoints).values({boardId, marketMin: board.marketMin, marketMax: board.marketMax, source: 'sheet', observedOn: today}).run();
        }
        created('board', boardId, board);
        return {boardId};
      }
      const boardId = requireBoard(item);
      const patch = parsed.proposal.change === 'missing' ? {isHidden: true} : check(boardSchema.partial(), values);
      applyPatch(tx, 'board', boardId, patch, {...by, point: {source: 'sheet', observedOn: today}});
      return {boardId};
    }
    case 'crawl': {
      const {topicId, change} = parsed.proposal;
      const existing = tx.select({id: projects.id}).from(projects).where(eq(projects.topicId, topicId)).get();
      const covers = photos.map(photo => ({...photo, sourceUrl: topicUrl(topicId)}));
      if (change === 'new') {
        if (existing) throw new UserError('Topic này đã có trên web. Hãy từ chối mục này rồi sửa ở trang IC / GB.', {status: 409});
        const fields = check(crawledFields, values);
        checkPairs(fields);
        const {id} = tx.insert(projects).values({...fields, topicId}).returning({id: projects.id}).get();
        const list = covers.map(c => ({...c, author: fields.author}));
        replaceImages(tx, 'project', id, list);
        created('project', id, {...fields, images: list});
        return {projectId: id};
      }
      if (!existing) throw new UserError('Topic này chưa có trên web nên không cập nhật được. Hãy từ chối mục này.', {status: 409});
      const current = readEntity(tx, 'project', existing.id);
      const fields = check(crawledFields.partial(), values);
      const author = (fields.author === undefined ? current.author : fields.author) as string | null;
      const patch = covers.length ? {...fields, images: appendImages(covers.map(c => ({...c, author})), current.images)} : fields;
      applyPatch(tx, 'project', existing.id, patch, by);
      return {projectId: existing.id};
    }
    case 'colorway': {
      const project = tx.select({id: projects.id}).from(projects).where(eq(projects.topicId, parsed.proposal.topicId)).get();
      if (!project) throw new UserError('Topic này chưa có trên web. Đăng mục IC / GB trước rồi duyệt màu.', {status: 409});
      if (!values.colorway) throw new UserError('Chưa đủ màu.', {fields: {colorway: COLORWAY_INCOMPLETE}});
      const {colorway} = check(projectSchema.pick({colorway: true}), values);
      applyPatch(tx, 'project', project.id, {colorway}, by);
      return {projectId: project.id};
    }
    case 'profile': {
      const boardId = requireBoard(item);
      applyPatch(tx, 'board', boardId, check(profileSchema.partial(), values), by);
      return {boardId};
    }
    case 'photo': {
      if (!photos.length) throw new UserError('Chọn ít nhất một ảnh, hoặc bấm Từ chối.');
      const [boardId, rest] = sentFor(parsed.proposal.boardName);
      const {author} = check(projectSchema.pick({author: true}), rest);
      applyPatch(tx, 'board', boardId, {images: appendImages(readEntity(tx, 'board', boardId).images, photos.map(p => ({...p, author})))}, by);
      return {boardId};
    }
    case 'price': {
      const [boardId, rest] = sentFor(parsed.proposal.boardName);
      const {marketMin, marketMax, ...point} = check(pricePointSchema, fillRange(rest, 'marketMin', 'marketMax'));
      const {originalAmount, originalCurrency, exchangeRate, ...sent} = parsed.proposal;
      // Admin sửa số USD thì số tiền gốc không còn là nguồn của giá này. Số người gửi báo vẫn nằm trong đề xuất.
      const original = marketMin === sent.marketMin && marketMax === sent.marketMax ? {originalAmount, originalCurrency, exchangeRate} : {};
      recordPrice(tx, boardId, {...point, marketMin: marketMin!, marketMax: marketMax!, source: 'submission', ...original}, by);
      return {boardId};
    }
  }
};

/** Xoá ảnh chờ duyệt khi không còn đề xuất đang chờ nào giữ nó: hai người có thể gửi cùng một ảnh. Trả về số file đã xoá. */
export const removeUnheldFiles = (db: Db, files: string[], dir: string) => {
  if (!files.length) return 0;
  const held = new Set(db.select().from(reviewItems).where(and(eq(reviewItems.status, 'pending'), inArray(reviewItems.kind, ['crawl', 'photo']))).all().flatMap(pendingFiles));
  const unheld = files.filter(file => !held.has(file));
  for (const file of unheld) rmSync(join(dir, file), {force: true});
  return unheld.length;
};

/** Nhận một đề xuất, có thể sau khi sửa. Trạng thái, dữ liệu và nhật ký ghi trong cùng một transaction. */
export const approveReview = (db: Db, id: number, actor: string, decision: Decision = {}, dirs = DIRS) => {
  const copied: string[] = [];
  let item: ReviewRow;
  let target: ReturnType<typeof apply>;
  try {
    [item, target] = commit(db, tx => {
      const row = claim(tx, id, 'approved', actor);
      const parsed = parseProposal(row);
      if (!parsed) throw new UserError('Dữ liệu đề xuất bị hỏng nên không đăng được. Hãy từ chối mục này.');
      const proposed = proposedValues(parsed);
      const values = Object.fromEntries(Object.entries(proposed).map(([key, value]) => [key, decision.values && key in decision.values ? decision.values[key] : value]));

      const offered = 'photos' in parsed.proposal ? parsed.proposal.photos : [];
      // Ảnh người ngoài gửi thì mặc định nhận hết; ảnh bìa IC/GB phải do admin chọn, vì ảnh đầu bài hay là logo.
      const photos = choosePhotos(offered, decision.photos ?? (parsed.kind === 'photo' ? offered.map(p => p.largeFile) : []));
      if (parsed.kind === 'crawl' && photos.length > 1) throw new UserError('Chỉ chọn một ảnh bìa.');
      for (const file of photos.flatMap(p => [p.largeFile, p.smallFile])) {
        if (!existsSync(join(dirs.pending, file)) && !existsSync(join(dirs.approved, file))) throw new UserError('File ảnh không còn trong thư mục chờ duyệt. Hãy chọn ảnh khác.', {status: 409});
        if (copyImage(dirs.pending, dirs.approved, file)) copied.push(file);
      }
      const result = apply(tx, row, parsed, values, photos.map(p => ({...p, author: null, sourceUrl: null})), actor);
      // Đề xuất tạo mục mới thì giờ mới biết mục nào.
      tx.update(reviewItems).set(result).where(eq(reviewItems.id, id)).run();
      return [row, result] as const;
    });
  } catch (error) {
    // Thư mục này công khai, nên ảnh chưa thật sự được nhận không được nằm lại.
    for (const file of copied) rmSync(join(dirs.approved, file), {force: true});
    throw error;
  }
  removeUnheldFiles(db, pendingFiles(item), dirs.pending);
  return target;
};

/** Từ chối một đề xuất. Ảnh chờ duyệt của nó bị xoá ngay. */
export const rejectReview = (db: Db, id: number, actor: string, dirs = DIRS) => {
  const item = db.transaction(tx => {
    const row = claim(tx, id, 'rejected', actor);
    // Ảnh người ngoài gửi đã xoá thì không còn gì để đưa lại vào hàng chờ.
    writeAudit(tx, {actor, action: 'reject', entityType: 'review', entityId: id, before: row.kind === 'photo' ? null : {status: 'pending'}, after: {status: 'rejected'}});
    return row;
  }, {behavior: 'immediate'});
  removeUnheldFiles(db, pendingFiles(item), dirs.pending);
};
