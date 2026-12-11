import {eq} from 'drizzle-orm';
import {existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, projects, reviewItems} from '../db/schema.ts';
import {readQueue, rejectClosed} from './review-queue.ts';
import {rejectReview} from './review.ts';

const AN = 'an@example.com';
const TODAY = '2026-12-08';

let db: Db;
let root: string;
let dirs: {pending: string; approved: string};
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-queue-'));
  dirs = {pending: join(root, 'pending'), approved: join(root, 'approved')};
  mkdirSync(dirs.pending);
  db = openMigratedDb(':memory:');
  db.insert(boards).values({id: 1, slug: 'a', name: 'Phím A', maker: 'M', layout: '60'}).run();
  db.insert(projects).values({id: 1, topicId: 100, kind: 'GB', category: 'keycap', name: 'Đã đăng', author: 'zed', opensOn: '2026-11-01', closesOn: '2026-12-20', summary: ''}).run();
});
afterEach(() => rmSync(root, {recursive: true, force: true}));

const add = (kind: 'crawl' | 'photo' | 'price' | 'profile' | 'colorway', proposal: unknown, boardId: number | null = null) =>
  db.insert(reviewItems).values({kind, proposal, boardId}).returning().get().id;
let topic = 200;
const crawl = (name: string, kind: 'IC' | 'GB' | null, opensOn: string | null, closesOn: string | null, photos: unknown[] = []) =>
  add('crawl', {change: 'new', topicId: topic++, photos, fields: {kind, category: 'keycap', name, author: null, opensOn, closesOn, summary: ''}});
const queue = (asked: number | null = null) => readQueue(db, asked, TODAY, dirs.pending);
const shown = () => Object.fromEntries(queue().groups.map(g => [g.key, g.rows.map(r => r.title)]));
const statusOf = (id: number) => db.select().from(reviewItems).where(eq(reviewItems.id, id)).get()!.status;

test('đề xuất màu keycap nằm trong nhóm riêng, sau thông tin phím, kèm tình trạng mã', () => {
  const row = (group: string, base: string | null, legend: string | null) => ({group, base, legend, quote: `${group}: ${base} / ${legend}`});
  add('profile', {fields: {intro: 'Chào'}}, 1);
  add('colorway', {topicId: 100, rows: [row('Alphas', 'CP', 'N9'), row('Modifiers', 'N9', 'CP')]});
  add('colorway', {topicId: 555, rows: [row('Alphas', 'CP', 'R01'), row('Mods', 'N9', 'CP')]});
  add('colorway', {topicId: 556, rows: [row('Base', 'Pantone 4280 C', null)]});
  add('colorway', {topicId: 557, rows: [row('Alphas', 'CP', 'N9')]});
  // Dòng novelties ghi Pantone không được dùng, nên không tính là mã hỏng.
  add('colorway', {topicId: 558, rows: [row('Alphas', 'CP', 'N9'), row('Modifiers', 'N9', 'CP'), row('Novelties', 'Pantone 4280 C', null)]});
  const {groups} = queue();
  expect(groups.map(g => g.key)).toEqual(['board', 'colors']);
  expect(groups[1]!.rows.map(r => [r.title, r.detail, r.hasWarning])).toEqual([
    ['Đã đăng', '2 dòng màu · Đủ mã', false],
    ['Topic 555', '2 dòng màu · 1 mã đoán', true],
    ['Topic 556', '1 dòng màu · 1 mã không đổi được', true],
    ['Topic 557', '1 dòng màu · Thiếu nhóm màu', true],
    ['Topic 558', '3 dòng màu · Đủ mã', false],
  ]);
});

test('chia nhóm theo độ gấp, sắp hết hạn đứng trước', () => {
  crawl('Đóng lâu', 'GB', '2019-06-01', '2019-07-12');
  crawl('Còn lâu', 'GB', '2026-12-01', '2026-12-30');
  crawl('Đóng hôm nay', 'GB', '2026-12-01', TODAY);
  crawl('Sắp mở', 'GB', '2026-12-10', null);
  crawl('Hỏi ý kiến', 'IC', null, null);
  add('profile', {fields: {intro: 'Chào'}}, 1);
  add('price', {marketMin: 500, marketMax: 600, observedOn: TODAY, evidenceUrl: null}, 1);
  add('crawl', {change: 'new', topicId: 'x'});
  const {groups} = queue();
  expect(groups.map(g => g.key)).toEqual(['people', 'open', 'board', 'ic', 'closed', 'broken']);
  expect(shown().open).toEqual(['Đóng hôm nay', 'Còn lâu', 'Sắp mở']);
  expect(groups.find(g => g.key === 'closed')!.rows[0]!.detail).toBe('GB · Keycap · Đóng 12/07/2019');
});

test('GB thiếu ngày đóng là chưa rõ hạn, không phải đã đóng', () => {
  crawl('Không ngày nào', 'GB', null, null);
  crawl('Chỉ có ngày mở', 'GB', '2026-06-05', null);
  crawl('Không rõ loại', null, null, null);
  expect(shown()).toEqual({undated: ['Không ngày nào', 'Chỉ có ngày mở', 'Không rõ loại']});
});

test('xử lý xong một mục thì mở mục ngay sau, hết thì lùi về mục trước', () => {
  const [first, second, third] = [crawl('1', 'GB', null, '2026-12-10'), crawl('2', 'GB', null, '2026-12-11'), crawl('3', 'IC', null, null)];
  expect(queue()).toMatchObject({selected: {id: first}, isFound: false, total: 3});
  expect(queue(second)).toMatchObject({selected: {id: second}, isFound: true});
  rejectReview(db, second, AN, dirs);
  expect(queue(second)).toMatchObject({selected: {id: third}, isFound: true, total: 2});
  rejectReview(db, third, AN, dirs);
  expect(queue(third).selected?.id).toBe(first);
  rejectReview(db, first, AN, dirs);
  expect(queue(first)).toMatchObject({selected: null, groups: [], total: 0});
  expect(queue(999)).toMatchObject({isFound: false});
});

test('từ chối cả nhóm đã đóng: chỉ các mục được gửi lên và còn thuộc nhóm đó', () => {
  const photo = {largeFile: `${'1'.repeat(20)}-lg.webp`, smallFile: `${'1'.repeat(20)}-sm.webp`, width: 4, height: 3};
  for (const file of [photo.largeFile, photo.smallFile]) writeFileSync(join(dirs.pending, file), '');
  const old = crawl('Cũ', 'GB', null, '2024-02-29', [photo]);
  const unseen = crawl('Vào sau khi mở trang', 'GB', null, '2024-03-01');
  const open = crawl('Đang mở', 'GB', null, '2026-12-20');
  // Đề xuất báo mục trên web đã đóng sớm: từ chối nó thì web giữ ngày sai.
  const update = add('crawl', {change: 'update', topicId: 100, fields: {closesOn: '2026-12-01'}});
  expect(rejectClosed(db, [old, open, update, 999, NaN], AN, TODAY, dirs)).toBe(1);
  expect([old, unseen, open, update].map(statusOf)).toEqual(['rejected', 'pending', 'pending', 'pending']);
  expect(existsSync(join(dirs.pending, photo.largeFile))).toBe(false);
});
