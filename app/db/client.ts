import Database from 'better-sqlite3';
import {drizzle} from 'drizzle-orm/better-sqlite3';
import {existsSync} from 'node:fs';
import {dbFile} from '../lib/paths.ts';
import * as schema from './schema.ts';

export const openDb = (file: string) => {
  const sqlite = new Database(file);
  // Crawler, script và app có thể mở cùng file; WAL cho đọc trong lúc có người ghi.
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('busy_timeout = 5000');
  sqlite.pragma('foreign_keys = ON');
  return drizzle(sqlite, {schema});
};
export type Db = ReturnType<typeof openDb>;

let shared: Db | undefined;
export const getDb = (): Db => {
  if (shared) return shared;
  if (!existsSync(dbFile)) throw new Error(`Chưa có database ở ${dbFile}. Chạy: npm run db:migrate && npm run seed`);
  return (shared = openDb(dbFile));
};
