import {eq} from 'drizzle-orm';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import {articlesAbout, findArticle, listArticles} from '../db/articles.ts';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {articles, auditLog, boards, images} from '../db/schema.ts';
import {createArticle, saveArticle, unpublishArticle} from './article-edit.ts';
import {previewArticle} from './article-preview.ts';
import {textVersion} from './article-rules.ts';
import {addImages, arrangeImages} from './edit.ts';
import {createExportScheduler, setExportScheduler} from './export-scheduler.ts';
import {describeChanges} from './fields.ts';
import {importArticles} from './import-articles.ts';
import {restoreEntry} from './restore.ts';
import {UserError} from './user-error.ts';

const AN = 'an@example.com';
let db: Db;
let dir: string;
let id: number;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-articles-'));
  db = openMigratedDb(':memory:');
  db.insert(boards).values([
    {slug: 'phim-a', name: 'Phím A', maker: 'M', layout: '60', marketMin: 500, marketMax: 600},
    {slug: 'phim-an', name: 'Phím Ẩn', maker: 'M', layout: '60', marketMin: 1, marketMax: 2, isHidden: true},
  ]).run();
  id = createArticle(db, 'Chọn plate thế nào?', AN);
});
afterEach(() => rmSync(dir, {recursive: true, force: true}));

const article = () => db.select().from(articles).where(eq(articles.id, id)).get()!;
const save = (over: Record<string, unknown> = {}, isPublishing = false, version = textVersion(article())) => {
  const {title, slug, summary, author, body} = article();
  return saveArticle(db, id, {title, slug, summary, author, body, ...over}, {version, actor: AN, isPublishing});
};
const publish = (over: Record<string, unknown> = {}) => save({summary: 'Tóm tắt', body: 'Chữ\n\n[[phim-a]]', ...over}, true);
const fieldsOf = (work: () => unknown) => {
  try { work(); } catch (error) { if (error instanceof UserError) return error.fields; throw error; }
  return {};
};
const log = () => db.select().from(auditLog).all();
const photo = (name: string) => ({largeFile: `${name}-lg.webp`, smallFile: `${name}-sm.webp`, width: 1, height: 1, author: 'B', sourceUrl: null});

test('bài mới là nháp, đường dẫn lấy từ tiêu đề và không trùng', () => {
  expect(article()).toMatchObject({slug: 'chon-plate-the-nao', status: 'draft', publishedAt: null});
  createArticle(db, 'Chọn plate thế nào', AN);
  expect(db.select().from(articles).all().map(a => a.slug)).toEqual(['chon-plate-the-nao', 'chon-plate-the-nao-2']);
  expect(fieldsOf(() => createArticle(db, ' ', AN))).toEqual({title: 'Cần điền'});
  expect(listArticles(db)).toEqual([]);
});

test('slug phím không tồn tại thì không lưu, kể cả bản nháp', () => {
  expect(fieldsOf(() => save({body: '[[khong-co]]'})).body).toContain('"khong-co"');
  expect(fieldsOf(() => save({body: 'Chiếc [[phim-a]] này'})).body).toContain('đứng riêng');
  expect(fieldsOf(() => save({body: '![a](https://trang-khac.test/a.png)'})).body).toContain('phần Ảnh');
  expect(article().body).toBe('');
  save({body: '[[phim-a]]'});
  expect(article().body).toBe('[[phim-a]]');
});

test('đăng, gỡ, sửa và khôi phục đều có nhật ký và báo xuất lại trang', () => {
  let exports = 0;
  const scheduler = createExportScheduler(async () => {});
  setExportScheduler({...scheduler, request: () => { exports++; }});
  expect(fieldsOf(() => save({}, true))).toEqual({summary: 'Cần có tóm tắt trước khi đăng', body: 'Cần có nội dung trước khi đăng'});
  expect(exports).toBe(0);
  publish();
  const {publishedAt} = article();
  expect(findArticle(db, 'chon-plate-the-nao')).toMatchObject({publishedAt, blocks: [{type: 'html'}, {type: 'board', board: {slug: 'phim-a', market: [500, 600]}}]});
  save({body: 'Chữ mới'});
  unpublishArticle(db, id, AN);
  expect(findArticle(db, 'chon-plate-the-nao')).toBeNull();
  expect(log().map(e => e.action)).toEqual(['create', 'publish', 'edit', 'unpublish']);
  expect(exports).toBe(3);

  // Khôi phục lần gỡ là đăng lại, giữ ngày đăng đầu tiên; khôi phục lần sửa trả lại nội dung cũ.
  restoreEntry(db, log()[3]!.id, AN, dir);
  restoreEntry(db, log()[2]!.id, AN, dir);
  expect(article()).toMatchObject({status: 'published', publishedAt, body: 'Chữ\n\n[[phim-a]]'});
  restoreEntry(db, log()[1]!.id, AN, dir);
  expect(article()).toMatchObject({status: 'draft', publishedAt: null, body: ''});
  expect(exports).toBe(6);
  setExportScheduler(scheduler);
});

test('hai người cùng sửa: người lưu sau bị từ chối, còn tải ảnh giữa chừng thì không sao', () => {
  const version = textVersion(article());
  addImages(db, 'article', id, [photo('a')], AN);
  save({body: 'Của An'}, false, version);
  expect(() => save({body: 'Của Bình'}, false, version)).toThrow('có người vừa sửa');
  expect(article().body).toBe('Của An');
});

test('bài đã từng đăng không đổi đường dẫn được', () => {
  save({slug: 'chon-plate'});
  publish();
  expect(fieldsOf(() => save({slug: 'khac'}))).toHaveProperty('slug');
  unpublishArticle(db, id, AN);
  expect(fieldsOf(() => save({slug: 'khac'}))).toHaveProperty('slug');
  createArticle(db, 'Bài hai', AN);
  id = db.select().from(articles).all().at(-1)!.id;
  expect(fieldsOf(() => save({slug: 'chon-plate'})).slug).toContain('Bài khác');
  for (const slug of ['Có dấu', 'a/b', 'a.b', '../x', '']) expect(fieldsOf(() => save({slug})), slug).toHaveProperty('slug');
});

test('không xoá được ảnh đang nằm trong bài; xoá ảnh khác rồi khôi phục được', () => {
  addImages(db, 'article', id, [photo('a'), photo('b')], AN);
  save({body: '![Mặt trước](/anh/a-lg.webp)'});
  expect(() => arrangeImages(db, 'article', id, 'a-lg.webp', 'delete', AN)).toThrow('phần Ảnh');
  arrangeImages(db, 'article', id, 'b-lg.webp', 'delete', AN);
  for (const size of ['lg', 'sm']) for (const name of ['a', 'b']) writeFileSync(join(dir, `${name}-${size}.webp`), '');
  restoreEntry(db, log().at(-1)!.id, AN, dir);
  publish({body: '![Mặt trước](/anh/a-lg.webp)'});
  expect(findArticle(db, article().slug)!.photos.map(p => p.largeFile)).toEqual(['a-lg.webp', 'b-lg.webp']);
});

test('phím bị ẩn thì thẻ biến mất, người viết được báo, bài vẫn sửa được', () => {
  publish({body: 'Trước\n\n[[phim-a]]\n\n[[phim-an]]\n\nSau'});
  const shown = findArticle(db, article().slug)!;
  expect(shown.blocks.map(b => b.type)).toEqual(['html', 'board', 'html']);
  expect(JSON.stringify(shown)).not.toMatch(/phim-an|Phím Ẩn/);
  expect(previewArticle(db, id, article().body)).toMatchObject({blocks: shown.blocks, toc: shown.toc, problems: [], hidden: ['Phím Ẩn']});
  expect(save({title: 'Tên mới'})).toBe(true);
});

test('ảnh đại diện là ảnh đầu của bài, không có thì lấy ảnh phím đang hiện đầu tiên trong bài', () => {
  const [shown, hidden] = db.select().from(boards).all();
  db.insert(images).values([{...photo('phim'), boardId: shown!.id}, {...photo('phim-an'), boardId: hidden!.id}]).run();
  publish({body: '[[phim-an]]\n[[phim-a]]'});
  const covers = () => [listArticles(db)[0]!.cover?.largeFile, findArticle(db, article().slug)!.cover?.largeFile];
  expect(covers()).toEqual(['phim-lg.webp', 'phim-lg.webp']);
  addImages(db, 'article', id, [photo('rieng')], AN);
  expect(covers()).toEqual(['rieng-lg.webp', 'rieng-lg.webp']);
});

test('trang phím chỉ liệt kê bài đã đăng có thẻ của nó', () => {
  save({body: '[[phim-a]]'});
  expect(articlesAbout(db, 'phim-a')).toEqual([]);
  publish();
  expect(articlesAbout(db, 'phim-a')).toEqual([{slug: 'chon-plate-the-nao', title: 'Chọn plate thế nào?'}]);
  expect(articlesAbout(db, 'phim-an')).toEqual([]);
  save({body: 'Viết `[[phim-a]]` để chèn thẻ'});
  expect(articlesAbout(db, 'phim-a')).toEqual([]);
});

test('nhật ký chỉ hiện đoạn khác nhau của nội dung', () => {
  expect(describeChanges({body: '1\n2\n3\n4'}, {body: '1\nhai\n3\n4'})).toEqual([{label: 'Nội dung', before: '…\n2\n…', after: '…\nhai\n…'}]);
});

test('nạp bài từ file: luôn là nháp, chạy lại không đụng tới bài admin đã sửa', () => {
  const write = (name: string, body: string) => writeFileSync(join(dir, name), `---\ntitle: Các kiểu mounting: tóm tắt\nsummary: Ngắn\nauthor: vozkeebs\n---\n\n${body}\n`);
  write('mounting.md', '[[phim-a]]');
  expect(importArticles(db, dir)).toEqual({added: ['mounting'], skipped: []});
  id = db.select().from(articles).all().at(-1)!.id;
  expect(article()).toMatchObject({slug: 'mounting', title: 'Các kiểu mounting: tóm tắt', status: 'draft', publishedAt: null, body: '[[phim-a]]'});
  save({slug: 'kieu-mounting', body: 'Admin viết lại'});
  write('mounting.md', 'Bản trong file đã đổi');
  expect(importArticles(db, dir)).toEqual({added: [], skipped: ['mounting']});
  expect(db.select().from(articles).all()).toHaveLength(2);
  expect(article().body).toBe('Admin viết lại');
  write('hong.md', '[[khong-co]]');
  expect(() => importArticles(db, dir)).toThrow('hong.md: body: Không có phím nào có đường dẫn "khong-co"');
});
