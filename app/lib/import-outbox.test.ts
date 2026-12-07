import {eq} from 'drizzle-orm';
import {execFileSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {projects, reviewItems} from '../db/schema.ts';
import {crawlerWarnings} from './crawler-status.ts';
import {importOutbox} from './import-outbox.ts';
import {approveReview, rejectReview} from './review.ts';
import {describeItem} from './review-view.ts';

const AN = 'an@example.com';
let db: Db;
let root: string;
let dirs: {outbox: string; pending: string};
let photo: Buffer;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-outbox-'));
  dirs = {outbox: join(root, 'outbox'), pending: join(root, 'pending')};
  mkdirSync(dirs.outbox);
  mkdirSync(join(root, 'approved'));
  db = openMigratedDb(':memory:');
  db.insert(projects).values({id: 1, topicId: 100, kind: 'GB', category: 'keycap', name: 'GMK Cũ', author: 'zed', opensOn: '2026-12-01', closesOn: '2026-12-20', summary: 'Admin viết'}).run();
  photo = await sharp({create: {width: 800, height: 600, channels: 3, background: 'navy'}}).withExif({IFD0: {Copyright: 'bi-mat'}}).webp().toBuffer();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); rmSync(root, {recursive: true, force: true}); });

interface Over { fields?: object; [key: string]: unknown }
const item = (topicId: number, rev: number, {fields, ...over}: Over = {}) => ({
  version: 1, topicId, rev, title: `[GB] GMK ${topicId}`, crawledAt: '2026-12-08T00:00:00Z',
  fields: {kind: 'GB', category: 'keycap', name: `GMK ${topicId}`, author: 'yan', opensOn: '2026-12-01', closesOn: '2026-12-20', summary: 'Crawler viết', ...fields},
  uncertain: [], evidence: {closesOn: 'GB closes December 20'}, price: 'Base $120', vendors: [{name: 'Shop', url: 'https://shop.example'}], flags: [], incomplete: false, photos: [], ...over,
});
const nameOf = (topicId: number, rev: number) => `${topicId}-${String(rev).padStart(4, '0')}-${'a'.repeat(12)}`;
const put = (topicId: number, rev: number, over: Over = {}) => {
  const dir = join(dirs.outbox, nameOf(topicId, rev));
  mkdirSync(dir);
  writeFileSync(join(dir, 'item.json'), JSON.stringify(item(topicId, rev, over)));
  return dir;
};
const run = () => importOutbox(db, dirs);
const queue = () => db.select().from(reviewItems).where(eq(reviewItems.status, 'pending')).all();
const project = () => db.select().from(projects).where(eq(projects.topicId, 100)).get();
const approve = (id: number, values = {}) => approveReview(db, id, AN, {values}, {pending: dirs.pending, approved: join(root, 'approved')});

test('topic mới vào hàng chờ kèm ảnh đã xử lý lại, chưa có gì lên web', async () => {
  const dir = put(200, 1, {photos: ['1.webp'], flags: [{field: 'closesOn', text: 'Ngày đóng lệch nhau'}]});
  writeFileSync(join(dir, '1.webp'), photo);
  expect(await run()).toEqual({added: 1, unchanged: 0, failed: 0, postponed: 0});
  expect(db.select().from(projects).all()).toHaveLength(1);
  const [added] = queue();
  const view = describeItem(db, added!, dirs.pending);
  expect(view).toMatchObject({title: 'GMK 200', isNew: true, flags: ['Ngày đóng lệch nhau'], photoMode: 'cover'});
  expect(view.photos).toHaveLength(1);
  const saved = readFileSync(join(dirs.pending, view.photos[0]!.largeFile));
  expect(saved.includes('bi-mat')).toBe(false);
  expect(existsSync(dir)).toBe(false);
});

test('nhập lại cùng một mục không thêm gì, kể cả khi mục đã được duyệt', async () => {
  const dir = put(200, 1);
  cpSync(dir, join(root, 'copy'), {recursive: true});
  await run();
  const again = () => { cpSync(join(root, 'copy'), dir, {recursive: true}); return run(); };
  expect((await again()).added).toBe(0);
  approve(queue()[0]!.id);
  expect((await again()).added).toBe(0);
  // Mất cả dấu đã nhập thì so với database vẫn không trùng.
  rmSync(join(dirs.outbox, '.imported'), {recursive: true});
  expect(await again()).toMatchObject({added: 0, unchanged: 1});
  expect(db.select().from(reviewItems).all()).toHaveLength(1);
});

test('mục đã duyệt không đổi khi topic đổi, chỉ có thêm một đề xuất', async () => {
  const before = project();
  put(100, 1);
  expect(await run()).toMatchObject({added: 0, unchanged: 1});
  put(100, 2, {fields: {closesOn: '2026-12-27', name: 'Tên khác', summary: 'Câu khác'}});
  expect((await run()).added).toBe(1);
  expect(project()).toEqual(before);
  expect(queue()).toHaveLength(1);
  expect(queue()[0]).toMatchObject({projectId: 1, proposal: {change: 'update', fields: {closesOn: '2026-12-27'}}});
  approve(queue()[0]!.id);
  expect(project()).toMatchObject({closesOn: '2026-12-27', name: 'GMK Cũ', summary: 'Admin viết'});
});

test('topic đổi về như cũ thì đề xuất đang chờ được gỡ', async () => {
  put(100, 1, {fields: {closesOn: '2026-12-27'}});
  put(100, 2);
  expect(await run()).toMatchObject({added: 1, unchanged: 1});
  expect(queue()).toHaveLength(0);
});

test('admin nhận nhưng sửa lại ngày thì không bị hỏi lại ngày vừa bỏ', async () => {
  put(200, 1);
  await run();
  approve(queue()[0]!.id, {closesOn: '2026-12-22'});
  put(200, 2, {title: '[GB] GMK 200 | Đang mở'});
  expect((await run()).added).toBe(0);
  put(200, 3, {fields: {closesOn: '2026-12-31'}});
  expect((await run()).added).toBe(1);
});

test('topic đã bỏ qua chỉ được hỏi lại khi loại hoặc ngày đổi', async () => {
  put(200, 1);
  await run();
  rejectReview(db, queue()[0]!.id, AN, {pending: dirs.pending, approved: join(root, 'approved')});
  put(200, 2, {title: 'Tiêu đề khác', fields: {name: 'Tên khác', summary: 'Câu khác'}});
  expect((await run()).added).toBe(0);
  put(200, 3, {fields: {closesOn: '2026-12-31'}});
  expect((await run()).added).toBe(1);
});

test('ngày trong bài không rõ thì hiện cờ và giữ ngày đang có trong ô', async () => {
  const flags = [{field: 'closesOn', text: 'Ngày đóng chỉ được ghi chung chung'}];
  put(100, 1, {fields: {closesOn: null}, uncertain: ['closesOn'], flags});
  expect((await run()).added).toBe(1);
  expect(queue()[0]).toMatchObject({flags: ['Ngày đóng chỉ được ghi chung chung'], proposal: {fields: {closesOn: '2026-12-20'}}});
  approve(queue()[0]!.id);
  put(100, 2, {title: 'Tiêu đề khác', fields: {closesOn: null}, uncertain: ['closesOn'], flags});
  expect((await run()).added).toBe(0);
});

test('bản đầy đủ thay bản chỉ có tiêu đề', async () => {
  put(200, 1, {fields: {kind: null, category: null, opensOn: null, closesOn: null, summary: ''}, incomplete: true, flags: [{field: null, text: 'Chưa đọc được'}]});
  await run();
  put(200, 2);
  expect((await run()).added).toBe(1);
  expect(queue()).toHaveLength(1);
  expect(queue()[0]).toMatchObject({flags: [], proposal: {fields: {closesOn: '2026-12-20'}}});
});

test('mục hỏng hoặc có ý xấu bị chuyển riêng, mục khác vẫn vào', async () => {
  const secret = join(root, 'secret');
  mkdirSync(secret);
  writeFileSync(join(secret, '1.webp'), photo);
  writeFileSync(join(secret, 'item.json'), JSON.stringify(item(301, 1)));

  const linkedPhoto = put(300, 1, {photos: ['1.webp']});
  symlinkSync(join(secret, '1.webp'), join(linkedPhoto, '1.webp'));
  symlinkSync(secret, join(dirs.outbox, nameOf(301, 1)));
  const linkedItem = join(dirs.outbox, nameOf(302, 1));
  mkdirSync(linkedItem);
  symlinkSync(join(secret, 'item.json'), join(linkedItem, 'item.json'));
  put(303, 1, {photos: ['../../secret/1.webp']});
  put(304, 1, {topicId: 100});
  const huge = put(305, 1);
  truncateSync(join(huge, 'item.json'), 300 * 1024);
  const heavy = put(306, 1, {photos: ['1.webp']});
  writeFileSync(join(heavy, '1.webp'), '');
  truncateSync(join(heavy, '1.webp'), 9 * 1024 * 1024);
  const notImage = put(307, 1, {photos: ['1.webp']});
  writeFileSync(join(notImage, '1.webp'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  put(308, 1, {vendors: [{name: 'X', url: 'javascript:alert(1)'}]});
  put(309, 1, {status: 'approved'});
  put(310, 1, {fields: {isHidden: false}});
  put(311, 1, {photos: ['1.webp']});
  const pipe = put(312, 1);
  rmSync(join(pipe, 'item.json'));
  execFileSync('mkfifo', [join(pipe, 'item.json')]);
  writeFileSync(join(dirs.outbox, 'la'), 'x');
  put(400, 1);

  expect(await run()).toEqual({added: 1, unchanged: 0, failed: 14, postponed: 0});
  expect(queue().map(row => row.subject)).toEqual(['crawl:400']);
  expect(readdirSync(dirs.outbox).filter(name => !name.startsWith('.'))).toEqual([]);
  expect(existsSync(join(secret, '1.webp')) && existsSync(join(secret, 'item.json'))).toBe(true);
  expect(existsSync(dirs.pending) ? readdirSync(dirs.pending) : []).toEqual([]);
  expect(await run()).toEqual({added: 0, unchanged: 0, failed: 0, postponed: 0});
  expect((await crawlerWarnings(Date.now(), dirs.outbox))[0]).toContain('14 mục từ crawler bị lỗi');
});

test('mục đang ghi dở không bị đọc', async () => {
  const dir = put(200, 1);
  cpSync(dir, join(dirs.outbox, `.tmp-${nameOf(200, 1)}`), {recursive: true});
  rmSync(dir, {recursive: true});
  expect(await run()).toEqual({added: 0, unchanged: 0, failed: 0, postponed: 0});
  expect(existsSync(join(dirs.outbox, `.tmp-${nameOf(200, 1)}`))).toBe(true);
});

const NOW = Date.parse('2026-12-08T12:00:00Z');
const healthy = {version: 1, lastRunAt: '2026-12-08T11:00:00Z', lastSuccessAt: '2026-12-08T11:00:00Z', consecutiveFailures: 0, topics: {70: 42, 132: 49}, error: null, llmError: null};
const warn = (status: unknown) => {
  writeFileSync(join(dirs.outbox, 'status.json'), typeof status === 'string' ? status : JSON.stringify(status));
  return crawlerWarnings(NOW, dirs.outbox);
};

test('cảnh báo theo trạng thái crawler', async () => {
  expect(await crawlerWarnings(NOW, dirs.outbox)).toEqual(['Crawler chưa chạy xong lượt nào, hoặc dữ liệu chưa được kéo về máy này.']);
  expect(await warn(healthy)).toEqual([]);
  expect(await warn({...healthy, consecutiveFailures: 2, error: 'mất mạng'})).toEqual([]);
  expect(await warn({...healthy, consecutiveFailures: 3, error: 'mất mạng'})).toEqual(['Crawler thất bại 3 lần liên tiếp: mất mạng.']);
  expect((await warn({...healthy, consecutiveFailures: 1, topics: {70: 42, 132: 0}}))[0]).toContain('0 topic');
  expect((await warn({...healthy, lastSuccessAt: '2026-12-07T23:00:00Z'}))[0]).toContain('06:00 08/12/2026');
  expect(await warn({...healthy, lastSuccessAt: null, consecutiveFailures: 1})).toEqual(['Crawler chưa có lần chạy nào thành công.']);
  expect((await warn({...healthy, llmError: 'HTTP 402'}))[0]).toContain('HTTP 402');
  expect(await warn('{')).toEqual(['File trạng thái của crawler bị hỏng.']);
});
