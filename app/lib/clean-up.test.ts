import {mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, reviewItems, submissionCounts} from '../db/schema.ts';
import {cleanUp} from './clean-up.ts';

const NOW = Date.parse('2026-12-08T10:00:00+07:00');
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000);

let db: Db;
let dir: string;
beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'vozkeebs-clean-')), 'pending');
  mkdirSync(dir);
  db = openMigratedDb(':memory:');
  db.insert(boards).values({id: 1, slug: 'a', name: 'A', maker: 'M', layout: '60'}).run();
});
afterEach(() => { rmSync(join(dir, '..'), {recursive: true, force: true}); });

const write = (name: string, age: number) => {
  writeFileSync(join(dir, name), name);
  utimesSync(join(dir, name), daysAgo(age), daysAgo(age));
};
const photo = (n: number, age: number) => {
  const files = {largeFile: `${String(n).repeat(20)}-lg.webp`, smallFile: `${String(n).repeat(20)}-sm.webp`};
  for (const file of Object.values(files)) write(file, age);
  return {...files, width: 100, height: 100};
};
type Item = typeof reviewItems.$inferInsert;
const add = (photos: unknown[], age: number, over: Partial<Item> = {}) =>
  db.insert(reviewItems).values({kind: 'photo', boardId: 1, proposal: {photos, author: 'An'}, createdAt: daysAgo(age).toISOString(), ...over}).returning().get().id;
const left = () => [...new Set(readdirSync(dir).map(name => name[0]))].sort().join('');

test('quá 60 ngày chưa duyệt thì xoá cả mục lẫn file, trừ file mục khác đang giữ', () => {
  const [shared, old, fresh] = [photo(1, 61), photo(2, 61), photo(3, 59)];
  add([shared, old], 61);
  const kept = [add([shared], 5), add([fresh], 59), add([], 61, {kind: 'price', proposal: {marketMin: 1, marketMax: 1, observedOn: '2026-10-01', evidenceUrl: null}})];
  expect(cleanUp(db, dir, NOW)).toMatchObject({expired: 1, files: 2});
  expect(db.select().from(reviewItems).all().map(item => item.id)).toEqual(kept);
  expect(left()).toBe('13');
  expect(cleanUp(db, dir, NOW)).toMatchObject({expired: 0, files: 0});
});

test('xoá file của đề xuất đã bị thay và file không thuộc mục nào, giữ file vừa ghi', () => {
  const crawl = (n: number, status: Item['status']) => add([], 3, {
    kind: 'crawl', boardId: null, status,
    proposal: {change: 'update', topicId: 1, fields: {}, photos: [photo(n, 3)]},
  });
  crawl(1, 'superseded');
  crawl(2, 'pending');
  photo(3, 3);
  photo(4, 0);
  write(`.${'5'.repeat(20)}-lg.webp.1234`, 3);
  write('.gitkeep', 100);
  expect(cleanUp(db, dir, NOW)).toMatchObject({expired: 0, files: 5});
  expect(left()).toBe('.24');
  expect(readdirSync(dir)).toContain('.gitkeep');
});

test('số lần gửi bị xoá sau 7 ngày; chưa có thư mục ảnh thì không lỗi', () => {
  for (const day of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-08']) db.insert(submissionCounts).values({day, networkHash: 'x', count: 1}).run();
  expect(cleanUp(db, join(dir, 'chua-co'), NOW)).toEqual({expired: 0, files: 0, counts: 2});
  expect(db.select().from(submissionCounts).all().map(row => row.day)).toEqual(['2026-12-02', '2026-12-08']);
});
