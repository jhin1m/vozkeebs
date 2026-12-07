import Database from 'better-sqlite3';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, images, reviewItems} from '../db/schema.ts';
import {backUp, backUpBeforeMigration, DB_NAME, restoreBackup} from './backup.ts';

let root: string;
let data: string;
let backups: string;
let db: Db;
const files = (n: number) => ({largeFile: `${String(n).repeat(20)}-lg.webp`, smallFile: `${String(n).repeat(20)}-sm.webp`, width: 10, height: 10});
const put = (dir: string, n: number) => {
  mkdirSync(join(data, dir), {recursive: true});
  for (const file of [files(n).largeFile, files(n).smallFile]) writeFileSync(join(data, dir, file), `${dir} ${file}`);
};
const addBoard = (id: number) => db.insert(boards).values({id, slug: `b${id}`, name: `B${id}`, maker: 'M', layout: '60'}).run();
const boardsIn = (dir: string) => {
  const sqlite = new Database(join(dir, DB_NAME), {readonly: true});
  try { return sqlite.prepare('select id from boards order by id').pluck().all(); } finally { sqlite.close(); }
};
const saved = () => readdirSync(backups).filter(name => !name.startsWith('before'));
/** Tên bản sao lưu tính tới mili giây. */
const tick = () => new Promise(done => setTimeout(done, 3));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-backup-'));
  data = join(root, 'data');
  backups = join(root, 'backups');
  db = openMigratedDb(join(data, DB_NAME));
  addBoard(1);
  put('images', 1);
  put('pending-images', 2);
  db.insert(images).values({boardId: 1, ...files(1)}).run();
  db.insert(reviewItems).values({kind: 'photo', boardId: 1, proposal: {photos: [files(2)], author: 'An'}}).run();
});
afterEach(() => {
  db.$client.close();
  rmSync(root, {recursive: true, force: true});
});

test('sao lưu khi app đang mở database, gồm cả phần còn trong -wal, và ảnh không đổi chỉ lưu một lần', async () => {
  expect(statSync(join(data, `${DB_NAME}-wal`)).size).toBeGreaterThan(0);
  const first = backUp(data, backups);
  expect(first).toMatchObject({boards: 1, missing: []});
  expect(readdirSync(first.path).sort()).toEqual(['article-images', 'images', 'pending-images', DB_NAME]);
  await tick();
  put('images', 3);
  const second = backUp(data, backups);
  const inode = (dir: string) => statSync(join(dir, 'images', files(1).largeFile)).ino;
  expect(inode(second.path)).toBe(inode(first.path));
  expect(readdirSync(join(second.path, 'images'))).toHaveLength(4);
});

test('chỉ giữ số bản đã định, và bản thiếu ảnh hay database trống không đẩy mất bản tốt', async () => {
  for (let i = 0; i < 3; i++) { backUp(data, backups, 2); await tick(); }
  const good = saved();
  expect(good).toHaveLength(2);

  rmSync(join(data, 'images', files(1).largeFile));
  expect(backUp(data, backups, 2).missing).toEqual([join('images', files(1).largeFile)]);
  expect(saved()).toEqual(expect.arrayContaining(good));

  db.delete(boards).run();
  const before = saved();
  expect(() => backUp(data, backups, 2)).toThrow('không có phím nào');
  expect(saved()).toEqual(before);
});

test('database hỏng thì không tạo bản sao lưu và không xoá bản cũ', () => {
  const {path} = backUp(data, backups, 1);
  db.$client.pragma('journal_mode = DELETE');
  db.$client.close();
  const bytes = readFileSync(join(data, DB_NAME));
  writeFileSync(join(data, DB_NAME), bytes.fill(0x5a, 4096, bytes.length - 4096));
  expect(() => backUp(data, backups, 1)).toThrow();
  expect(readdirSync(backups).map(name => join(backups, name))).toEqual([path]);
});

test('không khôi phục khi app đang chạy; tắt app thì khôi phục được và dữ liệu cũ còn nguyên', () => {
  const {path} = backUp(data, backups);
  addBoard(2);
  put('images', 4);
  expect(() => restoreBackup(path, data)).toThrow('đang mở database');
  expect(db.select().from(boards).all()).toHaveLength(2);

  db.$client.close();
  const {aside, ...result} = restoreBackup(path, data);
  expect(result).toMatchObject({boards: 1, missing: []});
  expect(boardsIn(data)).toEqual([1]);
  expect(existsSync(join(data, 'images', files(4).largeFile))).toBe(false);
  expect(boardsIn(aside!)).toEqual([1, 2]);
  expect(existsSync(join(aside!, 'images', files(4).largeFile))).toBe(true);
  // Đổi ý: lấy lại đúng dữ liệu trước khi khôi phục.
  restoreBackup(aside!, data);
  expect(boardsIn(data)).toEqual([1, 2]);
  expect(existsSync(join(data, 'images', files(4).largeFile))).toBe(true);
});

test('app bị ngắt để lại -wal thì -wal cũ không lẫn vào database vừa khôi phục', () => {
  const {path} = backUp(data, backups);
  addBoard(2);
  // Chép lúc đang mở giống như máy mất điện: thay đổi mới chỉ nằm trong -wal.
  const crashed = join(root, 'crashed');
  cpSync(data, crashed, {recursive: true});
  const {aside} = restoreBackup(path, crashed);
  expect(readdirSync(crashed).filter(name => name.startsWith(DB_NAME))).toEqual([DB_NAME]);
  expect(boardsIn(crashed)).toEqual([1]);
  expect(boardsIn(aside!)).toEqual([1, 2]);
});

test('bản sao lưu hỏng thì không đụng tới dữ liệu đang có', () => {
  const {path} = backUp(data, backups);
  writeFileSync(join(path, DB_NAME), 'không phải database');
  db.$client.close();
  expect(() => restoreBackup(path, data)).toThrow();
  expect(boardsIn(data)).toEqual([1]);
  expect(readdirSync(data).filter(name => name.includes('restore'))).toEqual([]);
});

test('database đang hỏng vẫn khôi phục được', () => {
  const {path} = backUp(data, backups);
  db.$client.close();
  writeFileSync(join(data, DB_NAME), 'hỏng');
  const {aside} = restoreBackup(path, data);
  expect(boardsIn(data)).toEqual([1]);
  expect(readFileSync(join(aside!, DB_NAME), 'utf8')).toBe('hỏng');
});

test('chụp database trước khi chạy migration mới, khôi phục được từ riêng file đó', () => {
  const file = join(data, DB_NAME);
  expect(backUpBeforeMigration(join(root, 'chua-co.sqlite'), backups)).toBeNull();
  expect(backUpBeforeMigration(file, backups)).toBeNull();
  db.$client.exec('delete from __drizzle_migrations where created_at = (select max(created_at) from __drizzle_migrations)');
  const path = backUpBeforeMigration(file, backups)!;
  expect(existsSync(path)).toBe(true);
  addBoard(2);
  db.$client.close();
  expect(restoreBackup(path, data)).toMatchObject({boards: 1, missing: []});
  expect(existsSync(join(data, 'images', files(1).largeFile))).toBe(true);
});
