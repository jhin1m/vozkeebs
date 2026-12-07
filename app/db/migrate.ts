import {migrate} from 'drizzle-orm/better-sqlite3/migrator';
import {mkdirSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {type Db, openDb} from './client.ts';

export const openMigratedDb = (file: string): Db => {
  if (file !== ':memory:') mkdirSync(dirname(file), {recursive: true});
  const db = openDb(file);
  // SQLite đổi bảng bằng cách tạo bảng mới rồi xoá bảng cũ; để khoá ngoại bật thì bước xoá kéo theo dòng con.
  db.$client.pragma('foreign_keys = OFF');
  migrate(db, {migrationsFolder: resolve('migrations')});
  const broken = db.$client.pragma('foreign_key_check') as unknown[];
  if (broken.length) throw new Error(`Migration để lại ${broken.length} khoá ngoại hỏng`);
  db.$client.pragma('foreign_keys = ON');
  return db;
};
