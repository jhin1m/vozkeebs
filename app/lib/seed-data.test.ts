import {and, count, countDistinct, eq, isNotNull} from 'drizzle-orm';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {afterAll, beforeAll, expect, test} from 'vitest';
import {listBoards} from '../db/boards.ts';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, images, pricePoints, projects} from '../db/schema.ts';
import {publicImageFiles, publicPaths} from './public-paths.ts';
import {seedDatabase} from './seed-data.ts';

let db: Db;
let dir: string;
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-seed-'));
  db = openMigratedDb(':memory:');
  await seedDatabase(db, resolve('seed'), dir);
}, 60_000);
afterAll(() => rmSync(dir, {recursive: true, force: true}));

const totals = () => ({
  boards: db.select({n: count()}).from(boards).get()!.n,
  priced: db.select({n: count()}).from(boards).where(and(isNotNull(boards.retailMin), isNotNull(boards.marketMin))).get()!.n,
  rare: db.select({n: count()}).from(boards).where(eq(boards.isRare, true)).get()!.n,
  projects: db.select({n: count()}).from(projects).get()!.n,
  boardsWithPhoto: db.select({n: countDistinct(images.boardId)}).from(images).get()!.n,
  images: db.select({n: count()}).from(images).get()!.n,
  pricePoints: db.select({n: count()}).from(pricePoints).get()!.n,
});
const EXPECTED = {boards: 196, priced: 158, rare: 22, projects: 20, boardsWithPhoto: 68, images: 235, pricePoints: 158};

test('nạp đủ phím, giá, IC/GB và ảnh', () => {
  expect(totals()).toEqual(EXPECTED);
  expect(listBoards(db).filter(b => b.cover)).toHaveLength(68);
  expect(new Set(readdirSync(dir))).toEqual(new Set(publicImageFiles(db)));
});

test('nạp lại không tạo bản trùng và không đè chỗ admin đã sửa', async () => {
  const photo = db.select().from(images).where(isNotNull(images.boardId)).get()!;
  db.update(boards).set({name: 'Tên admin sửa'}).where(eq(boards.slug, '60-unikorn')).run();
  db.delete(images).where(eq(images.id, photo.id)).run();
  expect(await seedDatabase(db, resolve('seed'), dir)).toEqual({boards: 0, projects: 0, images: 0});
  expect(totals()).toEqual({...EXPECTED, images: 234});
  expect(db.select().from(boards).where(eq(boards.slug, '60-unikorn')).get()?.name).toBe('Tên admin sửa');
}, 60_000);

test('phím bị ẩn không có trang và ảnh ở bản tĩnh', () => {
  const id = db.select().from(boards).where(eq(boards.slug, '65-tiga')).get()!.id;
  const files = db.select().from(images).where(eq(images.boardId, id)).all().map(i => i.largeFile);
  expect(files.length).toBeGreaterThan(0);
  expect(publicPaths(db)).toContain('/phim/65-tiga');
  db.update(boards).set({isHidden: true}).where(eq(boards.id, id)).run();
  expect(publicPaths(db)).not.toContain('/phim/65-tiga');
  expect(publicImageFiles(db).filter(f => files.includes(f))).toEqual([]);
});
