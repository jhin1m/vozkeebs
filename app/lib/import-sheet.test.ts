import {eq} from 'drizzle-orm';
import {beforeEach, expect, test} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, reviewItems} from '../db/schema.ts';
import {queueSheetChanges} from './import-sheet.ts';
import {readSheet, type SheetBoard} from './sheet.ts';

const board = (slug: string, over: Partial<SheetBoard> = {}): SheetBoard => ({
  slug, name: slug, maker: 'Maker', layout: '60', mounting: 'Top Mount', shipYears: '2024', notes: ['Ghi chú'], isRare: false,
  retailMin: 300, retailMax: 400, marketMin: 500, marketMax: 600, ...over,
});
const pending = () => db.select().from(reviewItems).where(eq(reviewItems.status, 'pending')).all();

let db: Db;
beforeEach(() => {
  db = openMigratedDb(':memory:');
  db.insert(boards).values([board('a'), board('b')]).run();
});

test('sheet giống hệt thì không có gì để duyệt', () => {
  queueSheetChanges(db, [board('a'), board('b')]);
  expect(pending()).toHaveLength(0);
});

test('đưa phím đổi, phím mới và phím biến mất vào hàng chờ, không đụng bảng phím', () => {
  const before = db.select().from(boards).all();
  expect(queueSheetChanges(db, [board('a', {marketMax: 700}), board('c')])).toMatchObject({update: 1, new: 1, missing: 1});
  expect(pending().map(i => i.proposal)).toEqual([
    {change: 'update', slug: 'a', fields: {marketMin: 500, marketMax: 700}},
    {change: 'new', board: board('c')},
    {change: 'missing', slug: 'b'},
  ]);
  expect(db.select().from(boards).all()).toEqual(before);
});

test('ô trống trong sheet không đề nghị xoá thứ đang có', () => {
  queueSheetChanges(db, [board('a', {marketMin: null, marketMax: null, shipYears: null, mounting: null, notes: []}), board('b')]);
  expect(pending()).toHaveLength(0);
});

test('chạy lại không hỏi trùng, kể cả sau khi admin đã bỏ qua', () => {
  const sheet = [board('a', {marketMax: 700}), board('b')];
  queueSheetChanges(db, sheet);
  expect(queueSheetChanges(db, sheet)).toMatchObject({update: 0, duplicate: 1});
  db.update(reviewItems).set({status: 'rejected'}).run();
  expect(queueSheetChanges(db, sheet)).toMatchObject({update: 0, duplicate: 1});
  expect(db.select().from(reviewItems).all()).toHaveLength(1);
});

test('sheet đổi tiếp thì đề xuất mới thay đề xuất cũ; sheet trở lại như cũ thì huỷ đề xuất', () => {
  queueSheetChanges(db, [board('a', {marketMax: 700}), board('b')]);
  queueSheetChanges(db, [board('a', {marketMax: 800}), board('b')]);
  expect(pending().map(i => i.proposal)).toEqual([{change: 'update', slug: 'a', fields: {marketMin: 500, marketMax: 800}}]);
  expect(queueSheetChanges(db, [board('a'), board('b')])).toMatchObject({outdated: 1});
  expect(pending()).toHaveLength(0);
});

test('file sheet rỗng, trùng id hoặc giá lẻ bị từ chối', () => {
  const row = {id: 'a', layout: '60', name: 'A', maker: '', mount: '', ship: '~', retail: null, market: [1, 2], notes: [], rare: false};
  expect(readSheet([row])).toMatchObject([{slug: 'a', mounting: null, shipYears: null, retailMin: null, marketMax: 2}]);
  expect(() => readSheet([])).toThrow('không có dòng nào');
  expect(() => readSheet([row, row])).toThrow('trùng id');
  expect(() => readSheet([{...row, market: [1.5, 2]}])).toThrow('số nguyên');
});
