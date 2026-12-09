import {eq} from 'drizzle-orm';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {auditLog, boards, images, pricePoints, projects, reviewItems} from '../db/schema.ts';
import {type ExportScheduler, setExportScheduler} from './export-scheduler.ts';
import {queueSheetChanges} from './import-sheet.ts';
import type {CrawlProposal, PhotoProposal, PriceProposal} from './proposals.ts';
import {parseProposal} from './proposals.ts';
import {approveReview, enqueueReview, rejectReview} from './review.ts';
import {describeItem} from './review-view.ts';
import {restoreEntry} from './restore.ts';
import {diffSheet, readSheet, type SheetBoard} from './sheet.ts';
import {MAX_PHOTOS} from './upload-limits.ts';
import seed from '../../seed/boards.json' with {type: 'json'};

const AN = 'an@example.com';
const BINH = 'binh@example.com';

let db: Db;
let root: string;
let dirs: {pending: string; approved: string};
let exportRequest: ReturnType<typeof vi.fn<() => void>>;
beforeEach(() => {
  vi.useFakeTimers({now: new Date('2026-12-08T10:00:00+07:00'), toFake: ['Date']});
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-review-'));
  dirs = {pending: join(root, 'pending'), approved: join(root, 'approved')};
  mkdirSync(dirs.pending);
  mkdirSync(dirs.approved);
  db = openMigratedDb(':memory:');
  db.insert(boards).values({id: 1, slug: 'a', name: 'A', maker: 'M', layout: '60', retailMin: 300, retailMax: 400, marketMin: 500, marketMax: 600}).run();
  db.insert(pricePoints).values({boardId: 1, marketMin: 500, marketMax: 600, source: 'sheet', observedOn: '2026-12-07'}).run();
  db.insert(projects).values({id: 1, topicId: 100, kind: 'GB', category: 'keycap', name: 'GMK Cũ', author: 'zed', opensOn: '2026-12-01', closesOn: '2026-12-20', summary: 'Cũ'}).run();
  exportRequest = vi.fn<() => void>();
  setExportScheduler({request: exportRequest} as Partial<ExportScheduler> as ExportScheduler);
});
afterEach(() => { setExportScheduler(undefined); vi.useRealTimers(); rmSync(root, {recursive: true, force: true}); });

const photo = (n: number) => {
  const hash = String(n).repeat(20);
  const files = {largeFile: `${hash}-lg.webp`, smallFile: `${hash}-sm.webp`};
  for (const file of Object.values(files)) writeFileSync(join(dirs.pending, file), file);
  return {...files, width: 1600, height: 1200};
};
const add = (kind: 'crawl' | 'photo' | 'price' | 'sheet', proposal: unknown, over: Partial<typeof reviewItems.$inferInsert> = {}) =>
  db.insert(reviewItems).values({kind, proposal, boardId: kind === 'crawl' ? null : 1, ...over}).returning().get().id;
const crawlNew = (over: Partial<Extract<CrawlProposal, {change: 'new'}>> = {}): CrawlProposal => ({
  change: 'new', topicId: 200, fields: {kind: 'IC', category: 'keycap', name: 'GMK Mới', author: 'yan', opensOn: null, closesOn: null, summary: 'Tóm tắt'}, ...over,
});
const board = () => db.select().from(boards).where(eq(boards.id, 1)).get()!;
const item = (id: number) => db.select().from(reviewItems).where(eq(reviewItems.id, id)).get()!;
const prices = () => db.select().from(pricePoints).all();
const log = () => db.select().from(auditLog).all();

test('nhận nguyên đề xuất: dữ liệu, mốc giá, nhật ký và trạng thái ghi cùng nhau', () => {
  const id = add('sheet', {change: 'update', slug: 'a', fields: {name: 'A2', marketMin: 700, marketMax: 800}});
  approveReview(db, id, AN, {}, dirs);
  expect(board()).toMatchObject({name: 'A2', marketMin: 700, marketMax: 800});
  expect(prices()).toHaveLength(2);
  expect(prices()[1]).toMatchObject({marketMin: 700, marketMax: 800, source: 'sheet', observedOn: '2026-12-08'});
  expect(log()).toMatchObject([{actor: AN, action: 'approve', entityType: 'board', entityId: 1, before: {name: 'A', marketMin: 500, marketMax: 600}, after: {name: 'A2', marketMin: 700, marketMax: 800}}]);
  expect(item(id)).toMatchObject({status: 'approved', reviewedBy: AN, reviewedAt: '2026-12-08T03:00:00.000Z'});
  expect(exportRequest).toHaveBeenCalledTimes(1);
});

test('sửa rồi nhận: ghi giá trị đã sửa, trường ngoài đề xuất bị bỏ qua', () => {
  const id = add('sheet', {change: 'update', slug: 'a', fields: {name: 'A2'}});
  approveReview(db, id, AN, {values: {name: 'A3', maker: 'Chen vào', isHidden: true}}, dirs);
  expect(board()).toMatchObject({name: 'A3', maker: 'M', isHidden: false});
});

test('bỏ qua: không đụng dữ liệu, không xuất lại, và đưa lại hàng chờ được', () => {
  const id = add('sheet', {change: 'update', slug: 'a', fields: {name: 'A2'}}, {subject: 'sheet:a', fingerprint: 'x'});
  const before = board();
  rejectReview(db, id, AN, dirs);
  expect(board()).toEqual(before);
  expect(item(id)).toMatchObject({status: 'rejected', reviewedBy: AN});
  expect(exportRequest).not.toHaveBeenCalled();
  restoreEntry(db, log()[0]!.id, BINH);
  expect(item(id)).toMatchObject({status: 'pending', reviewedBy: null});

  rejectReview(db, id, AN, dirs);
  enqueueReview(db, {kind: 'sheet', subject: 'sheet:a', boardId: 1, proposal: {change: 'update', slug: 'a', fields: {name: 'A4'}}});
  expect(() => restoreEntry(db, log().at(-1)!.id, BINH)).toThrow('đề xuất mới hơn');
});

test('hai người cùng duyệt: người sau được báo, dữ liệu không ghi hai lần', () => {
  const id = add('price', {marketMin: 700, marketMax: 700, observedOn: '2026-12-08', evidenceUrl: null} satisfies PriceProposal);
  approveReview(db, id, AN, {}, dirs);
  expect(() => approveReview(db, id, BINH, {values: {marketMin: 900, marketMax: 900}}, dirs)).toThrow(`Mục này đã được ${AN} đăng trước đó`);
  expect(() => rejectReview(db, id, BINH, dirs)).toThrow(`Mục này đã được ${AN} đăng trước đó`);
  expect(prices()).toHaveLength(2);
  expect(log()).toHaveLength(1);
  expect(item(id)).toMatchObject({status: 'approved', reviewedBy: AN});
  expect(board().marketMin).toBe(700);

  const other = add('sheet', {change: 'missing', slug: 'a'});
  rejectReview(db, other, BINH, dirs);
  expect(() => approveReview(db, other, AN, {}, dirs)).toThrow(`${BINH} từ chối`);
  expect(board().isHidden).toBe(false);
});

test('hai kết nối riêng tới cùng file cũng chỉ một bên nhận được', () => {
  const file = join(root, 'hai.sqlite');
  const [one, two] = [openMigratedDb(file), openMigratedDb(file)];
  one.insert(boards).values({id: 1, slug: 'a', name: 'A', maker: 'M', layout: '60'}).run();
  const {id} = one.insert(reviewItems).values({kind: 'price', boardId: 1, proposal: {marketMin: 1, marketMax: 2, observedOn: '2026-12-08', evidenceUrl: null}}).returning().get();
  approveReview(one, id, AN, {}, dirs);
  expect(() => approveReview(two, id, BINH, {}, dirs)).toThrow('trước đó');
  expect(two.select().from(pricePoints).all()).toHaveLength(1);
  one.$client.close();
  two.$client.close();
});

test('giá trị sai thì mục vẫn chờ, không ghi dở thứ gì và lỗi gắn với đúng ô', () => {
  const id = add('sheet', {change: 'update', slug: 'a', fields: {name: 'A2', retailMin: 300, retailMax: 500}});
  for (const [values, field] of [[{name: ''}, 'name'], [{retailMin: '30x'}, 'retailMin'], [{retailMin: 900}, 'retailMax'], [{retailMin: null}, 'retailMin']] as const) {
    expect(() => approveReview(db, id, AN, {values}, dirs)).toThrow(expect.objectContaining({fields: {[field]: expect.any(String)}}));
  }
  expect(item(id)).toMatchObject({status: 'pending', reviewedBy: null});
  expect(board()).toMatchObject({name: 'A', retailMax: 400});
  expect(log()).toEqual([]);
  expect(exportRequest).not.toHaveBeenCalled();
});

test('sheet: phím mới được tạo kèm mốc giá, phím biến mất thì bị ẩn, và cả hai đều khôi phục được', () => {
  const sheetBoard: SheetBoard = {slug: 'b', name: 'B', maker: 'M', layout: '65', mounting: null, shipYears: null, notes: ['Hay'], isRare: false, retailMin: null, retailMax: null, marketMin: 100, marketMax: 200};
  queueSheetChanges(db, [sheetBoard]);
  const [created, missing] = db.select().from(reviewItems).all();
  expect(approveReview(db, created!.id, AN, {}, dirs)).toEqual({boardId: 2});
  expect(db.select().from(boards).where(eq(boards.slug, 'b')).get()).toMatchObject({...sheetBoard, isHidden: false});
  expect(prices().filter(p => p.boardId === 2)).toMatchObject([{marketMin: 100, marketMax: 200, source: 'sheet'}]);
  approveReview(db, missing!.id, AN, {}, dirs);
  expect(board().isHidden).toBe(true);

  for (const entry of log()) restoreEntry(db, entry.id, BINH);
  expect(board().isHidden).toBe(false);
  expect(db.select().from(boards).where(eq(boards.slug, 'b')).get()?.isHidden).toBe(true);
});

test('sheet: đường dẫn trùng phím khác thì báo lỗi, không ghi đè', () => {
  const id = add('sheet', {change: 'new', board: {slug: 'a', name: 'Khác', maker: 'M', layout: '65', mounting: null, shipYears: null, notes: [], isRare: false, retailMin: null, retailMax: null, marketMin: null, marketMax: null}}, {boardId: null});
  expect(() => approveReview(db, id, AN, {}, dirs)).toThrow('đường dẫn');
  expect(board().name).toBe('A');
});

test('mọi đề xuất mà sheet thật tạo ra đều đúng schema', () => {
  const sheet = readSheet(seed);
  const all = [...diffSheet(sheet, []), ...diffSheet(sheet.slice(0, 1), sheet), ...diffSheet(sheet, sheet.map(b => ({...b, name: '?', maker: '?', mounting: '?', shipYears: '?', notes: [], isRare: !b.isRare, retailMin: 1, retailMax: 1, marketMin: 1, marketMax: 1})))];
  expect(all.length).toBeGreaterThan(500);
  expect(all.filter(proposal => !parseProposal({kind: 'sheet', proposal}))).toEqual([]);
});

test('crawl: mục mới tạo IC/GB với ảnh bìa đã chọn, ảnh còn lại bị xoá khỏi thư mục chờ', () => {
  const photos = [1, 2, 3, 4, 5].map(photo);
  const id = add('crawl', crawlNew({photos, evidence: {opensOn: 'GB opens soon'}}));
  approveReview(db, id, AN, {photos: [photos[2]!.largeFile], values: {closesOn: '2027-01-05'}}, dirs);
  const project = db.select().from(projects).where(eq(projects.topicId, 200)).get()!;
  expect(project).toMatchObject({kind: 'IC', name: 'GMK Mới', closesOn: '2027-01-05', stage: 'auto', isHidden: false});
  expect(db.select().from(images).all()).toMatchObject([{projectId: project.id, ...photos[2], author: 'yan', sourceUrl: 'https://geekhack.org/index.php?topic=200.0', position: 0}]);
  expect(readdirSync(dirs.approved).sort()).toEqual([photos[2]!.largeFile, photos[2]!.smallFile].sort());
  expect(readdirSync(dirs.pending)).toEqual([]);
  expect(item(id).projectId).toBe(project.id);
  expect(() => approveReview(db, add('crawl', crawlNew()), AN, {}, dirs)).toThrow('đã có trên web');
});

test('crawl: thiếu IC hay GB và loại thì admin phải điền mới nhận được', () => {
  const id = add('crawl', crawlNew({fields: {kind: null, category: null, name: 'Chỉ có tiêu đề', author: null, opensOn: null, closesOn: null, summary: ''}}));
  expect(() => approveReview(db, id, AN, {}, dirs)).toThrow(expect.objectContaining({fields: {kind: 'Chọn IC hoặc GB', category: 'Chọn loại'}}));
  approveReview(db, id, AN, {values: {kind: 'GB', category: 'keyboard'}}, dirs);
  expect(db.select().from(projects).where(eq(projects.topicId, 200)).get()).toMatchObject({kind: 'GB', category: 'keyboard', name: 'Chỉ có tiêu đề'});
});

test('crawl: "có thay đổi" chỉ đổi trường được đề xuất, ảnh bìa mới đứng trước ảnh cũ', () => {
  db.insert(images).values({projectId: 1, ...photo(9), position: 0}).run();
  const cover = photo(1);
  const id = add('crawl', {change: 'update', topicId: 100, fields: {closesOn: '2026-12-27'}, photos: [cover]} satisfies CrawlProposal);
  approveReview(db, id, AN, {photos: [cover.largeFile]}, dirs);
  expect(db.select().from(projects).where(eq(projects.id, 1)).get()).toMatchObject({name: 'GMK Cũ', opensOn: '2026-12-01', closesOn: '2026-12-27', summary: 'Cũ'});
  expect(db.select().from(images).orderBy(images.position).all().map(i => i.largeFile[0])).toEqual(['1', '9']);

  const wrong = add('crawl', {change: 'update', topicId: 100, fields: {closesOn: '2026-11-01'}} satisfies CrawlProposal);
  expect(() => approveReview(db, wrong, AN, {}, dirs)).toThrow(expect.objectContaining({fields: {closesOn: 'Ngày đóng phải sau ngày mở'}}));
  expect(() => approveReview(db, add('crawl', {change: 'update', topicId: 999, fields: {name: 'X'}}), AN, {}, dirs)).toThrow('chưa có trên web');
});

test('ảnh gửi: nhận các ảnh được chọn, ảnh đang có giữ nguyên thứ tự', () => {
  db.insert(images).values({boardId: 1, ...photo(9), position: 0}).run();
  const photos = [1, 2, 3].map(photo);
  const id = add('photo', {photos, author: 'Người gửi'} satisfies PhotoProposal);
  expect(() => approveReview(db, id, AN, {photos: []}, dirs)).toThrow('Chọn ít nhất một ảnh');
  approveReview(db, id, AN, {photos: [photos[0]!.largeFile, photos[2]!.largeFile]}, dirs);
  expect(db.select().from(images).orderBy(images.position).all().map(i => [i.largeFile[0], i.author])).toEqual([['9', null], ['1', 'Người gửi'], ['3', 'Người gửi']]);
  expect(existsSync(join(dirs.pending, photos[1]!.largeFile))).toBe(false);
});

test('nhận không thành thì ảnh chưa duyệt không nằm lại thư mục công khai', () => {
  const cover = photo(1);
  const id = add('crawl', crawlNew({photos: [cover]}));
  expect(() => approveReview(db, id, AN, {photos: [cover.largeFile], values: {name: ''}}, dirs)).toThrow();
  expect(readdirSync(dirs.approved)).toEqual([]);
  expect(existsSync(join(dirs.pending, cover.largeFile))).toBe(true);
  expect(() => approveReview(db, id, AN, {photos: [photo(2).largeFile]}, dirs)).toThrow('không thuộc đề xuất này');
});

test('bỏ qua thì xoá ảnh ngay, trừ khi một đề xuất khác đang chờ dùng cùng ảnh', () => {
  const shared = photo(1);
  const first = add('photo', {photos: [shared, photo(2)], author: null});
  const second = add('photo', {photos: [shared], author: null});
  rejectReview(db, first, AN, dirs);
  expect(readdirSync(dirs.pending).sort()).toEqual([shared.largeFile, shared.smallFile].sort());
  expect(() => restoreEntry(db, log()[0]!.id, AN)).toThrow('không khôi phục được');
  rejectReview(db, second, AN, dirs);
  expect(readdirSync(dirs.pending)).toEqual([]);
});

test('báo giá: thêm đúng một mốc kèm số gốc; báo giá cũ hơn chỉ vào lịch sử', () => {
  approveReview(db, add('price', {marketMin: 450, marketMax: 450, observedOn: '2026-12-08', evidenceUrl: 'https://voz.vn/t/1', originalAmount: 11_700_000, originalCurrency: 'VND'}), AN, {}, dirs);
  expect(prices()).toHaveLength(2);
  expect(prices()[1]).toMatchObject({marketMin: 450, source: 'submission', evidenceUrl: 'https://voz.vn/t/1', originalAmount: 11_700_000, originalCurrency: 'VND'});
  expect(board()).toMatchObject({marketMin: 450, marketMax: 450});

  approveReview(db, add('price', {marketMin: 999, marketMax: 999, observedOn: '2026-11-01', evidenceUrl: null}), AN, {}, dirs);
  expect(prices()).toHaveLength(3);
  expect(board().marketMin).toBe(450);
});

test('đề xuất sai schema không nhận được, màn hình vẫn hiện để bỏ qua', () => {
  const broken = [
    add('crawl', {change: 'new', topicId: 'x'}), add('price', {marketMin: 1.5, marketMax: 2, observedOn: '2026-12-08', evidenceUrl: null}),
    add('price', {marketMin: 1, marketMax: 2, observedOn: '2026-02-30', evidenceUrl: null}), add('price', {marketMin: 1, marketMax: 2, observedOn: '2026-12-08', evidenceUrl: 'javascript:alert(1)'}),
    add('photo', {photos: [{...photo(1), largeFile: '../../vozkeebs.sqlite'}], author: null}), add('crawl', crawlNew({photos: Array(MAX_PHOTOS + 1).fill(photo(1))})),
  ];
  for (const id of broken) {
    expect(() => approveReview(db, id, AN, {}, dirs)).toThrow('bị hỏng');
    expect(describeItem(db, item(id), dirs.pending)).toMatchObject({title: 'Đề xuất bị hỏng', approveLabel: null});
    rejectReview(db, id, AN, dirs);
  }
  expect(prices()).toHaveLength(1);
});

test('màn hình hiện giá trị đang có cạnh giá trị đề xuất', () => {
  const id = add('crawl', {change: 'update', topicId: 100, fields: {closesOn: '2026-12-27', author: null}, evidence: {closesOn: 'extended to Dec 27'}});
  expect(describeItem(db, item(id), dirs.pending)).toMatchObject({
    title: 'GMK Cũ', isNew: false,
    fields: expect.arrayContaining([{name: 'closesOn', label: 'Ngày đóng', value: '2026-12-27', current: '20/12/2026', evidence: 'extended to Dec 27'}, {name: 'author', label: 'Người làm', value: null, current: 'zed', evidence: null}]),
  });
});
