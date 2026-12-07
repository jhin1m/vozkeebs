import Database from 'better-sqlite3';
import {readMigrationFiles} from 'drizzle-orm/migrator';
import {copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pendingFiles, type ReviewKind} from './proposals.ts';

export const DB_NAME = 'vozkeebs.sqlite';
/** Cùng với database là đủ để dựng lại web: trang tĩnh xuất lại được, outbox là của crawler. */
const IMAGE_DIRS = ['images', 'article-images', 'pending-images'] as const;
const BEFORE_MIGRATION = 'before-migration';
const BEFORE_RESTORE = 'before-restore';
const KEEP = 14;
/** Tên bắt đầu bằng dấu chấm là bản đang ghi dở. */
const BACKUP_NAME = /^\d{8}T\d{9}Z(\.sqlite)?$/;

const stamp = () => new Date().toISOString().replace(/[-:.]/g, '');
const listBackups = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter(name => BACKUP_NAME.test(name)).sort() : []);
const prune = (dir: string, keep: number) => {
  for (const name of listBackups(dir).slice(0, -keep)) rmSync(join(dir, name), {recursive: true, force: true});
  // Bản ghi dở của lần bị ngắt. Chờ một ngày để không xoá nhầm bản đang ghi.
  for (const name of readdirSync(dir).filter(n => n.startsWith('.') && BACKUP_NAME.test(n.slice(1)))) {
    if (statSync(join(dir, name)).mtimeMs < Date.now() - 86_400_000) rmSync(join(dir, name), {recursive: true, force: true});
  }
};

/** Đọc hết file để chắc là dùng được. Trả về số phím và số mốc giá để người chạy lệnh đối chiếu. */
const inspect = (file: string) => {
  const sqlite = new Database(file, {readonly: true, fileMustExist: true});
  try {
    const problems = sqlite.pragma('integrity_check', {simple: true});
    if (problems !== 'ok') throw new Error(`${file} bị hỏng: ${String(problems)}`);
    if ((sqlite.pragma('foreign_key_check') as unknown[]).length) throw new Error(`${file} có khoá ngoại hỏng`);
    const count = (table: string) => sqlite.prepare(`select count(*) from ${table}`).pluck().get() as number;
    return {boards: count('boards'), pricePoints: count('price_points')};
  } finally {
    sqlite.close();
  }
};

/** VACUUM INTO đọc trong một transaction, nên app đang ghi thì bản chụp vẫn nhất quán. Kết quả là một file, không kèm -wal. */
const snapshot = (from: string, to: string) => {
  const sqlite = new Database(from, {fileMustExist: true});
  try {
    sqlite.pragma('busy_timeout = 5000');
    sqlite.prepare('vacuum into ?').run(to);
  } finally {
    sqlite.close();
  }
  return inspect(to);
};

/** Ảnh không đổi thì trỏ chung file với bản sao lưu trước, nên 14 bản không nặng gấp 14 lần. Ổ không có hard link thì chép. */
const linkSame = (old: string, original: string, target: string) => {
  if (!existsSync(old) || !readFileSync(old).equals(readFileSync(original))) return false;
  try {
    linkSync(old, target);
    return true;
  } catch {
    return false;
  }
};

const copyImages = (from: string, to: string, previous: string | null) => {
  for (const dir of IMAGE_DIRS) {
    mkdirSync(join(to, dir), {recursive: true});
    if (!existsSync(join(from, dir))) continue;
    for (const name of readdirSync(join(from, dir))) {
      const target = join(to, dir, name);
      const original = join(from, dir, name);
      if (name.startsWith('.') || existsSync(target)) continue;
      try {
        if (!previous || !linkSame(join(previous, dir, name), original, target)) copyFileSync(original, target);
      } catch (error) {
        // App vừa xoá ảnh này. Nếu database còn cần nó thì bước kiểm tra sau sẽ báo.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
};

/** Ảnh mà database nhắc tới nhưng không có trong thư mục. Đọc bằng SQL thẳng, vì bản cũ có thể thiếu cột mà schema hiện tại cần. */
const missingImages = (dir: string) => {
  const sqlite = new Database(join(dir, DB_NAME), {readonly: true, fileMustExist: true});
  try {
    const approved = sqlite.prepare("select iif(article_id is null, 'images', 'article-images') as dir, large_file as large, small_file as small from images").all() as {dir: string; large: string; small: string}[];
    const pending = sqlite.prepare("select kind, proposal from review_items where status = 'pending'").all() as {kind: ReviewKind; proposal: string}[];
    const needed = [
      ...approved.flatMap(row => [join(row.dir, row.large), join(row.dir, row.small)]),
      ...pending.flatMap(({kind, proposal}) => pendingFiles({kind, proposal: JSON.parse(proposal)})).map(file => join('pending-images', file)),
    ];
    return [...new Set(needed)].filter(file => !existsSync(join(dir, file)));
  } finally {
    sqlite.close();
  }
};

/**
 * Sao lưu database và ảnh vào một thư mục mới. Chỉ bản đã kiểm tra xong mới có tên chính thức,
 * và bản cũ chỉ bị xoá khi bản mới đủ ảnh, nên dữ liệu đang hỏng không đẩy mất bản tốt.
 */
export const backUp = (dataDir: string, backupDir: string, keep = KEEP) => {
  const name = stamp();
  const draft = join(backupDir, `.${name}`);
  const previous = listBackups(backupDir).at(-1);
  mkdirSync(draft, {recursive: true});
  try {
    // Chép ảnh cả trước lẫn sau khi chụp database: ảnh vừa thêm và ảnh sắp bị xoá đều có mặt.
    const copy = () => copyImages(dataDir, draft, previous ? join(backupDir, previous) : null);
    copy();
    const counts = snapshot(join(dataDir, DB_NAME), join(draft, DB_NAME));
    if (!counts.boards) throw new Error('Database không có phím nào, nên không sao lưu đè lên các bản cũ');
    copy();
    const missing = missingImages(draft);
    renameSync(draft, join(backupDir, name));
    if (!missing.length) prune(backupDir, keep);
    return {path: join(backupDir, name), ...counts, missing};
  } catch (error) {
    rmSync(draft, {recursive: true, force: true});
    throw error;
  }
};

/** Chụp database nếu sắp có migration chạy trên dữ liệu đang có. Trả về `null` khi không cần. */
export const backUpBeforeMigration = (dbFile: string, backupDir: string, keep = KEEP) => {
  if (!existsSync(dbFile) || !statSync(dbFile).size) return null;
  const sqlite = new Database(dbFile);
  let last: number | null;
  try {
    const isNew = !sqlite.prepare("select 1 from sqlite_master where name = '__drizzle_migrations'").get();
    last = isNew ? null : sqlite.prepare('select max(created_at) from __drizzle_migrations').pluck().get() as number | null;
  } finally {
    sqlite.close();
  }
  const isPending = readMigrationFiles({migrationsFolder: resolve('migrations')}).some(m => m.folderMillis > (last ?? 0));
  if (last === null || !isPending) return null;
  const dir = join(backupDir, BEFORE_MIGRATION);
  const name = `${stamp()}.sqlite`;
  const draft = join(dir, `.${name}`);
  mkdirSync(dir, {recursive: true});
  try {
    snapshot(dbFile, draft);
    renameSync(draft, join(dir, name));
  } catch (error) {
    rmSync(draft, {force: true});
    throw error;
  }
  prune(dir, keep);
  return join(dir, name);
};

/** Gộp -wal vào file chính. Không làm được khi có chương trình khác đang mở database. */
const mergeWal = (dbFile: string) => {
  const sqlite = new Database(dbFile, {timeout: 1000});
  try {
    sqlite.pragma('journal_mode = DELETE');
  } finally {
    sqlite.close();
  }
};

/** Database hỏng tới mức không mở được thì vẫn cho khôi phục: file chính, -wal và -shm được cất đi cùng nhau. */
const assertNotInUse = (dbFile: string) => {
  if (!existsSync(dbFile)) return;
  try {
    mergeWal(dbFile);
  } catch (error) {
    if (/^SQLITE_(BUSY|LOCKED)/.test(String((error as {code?: unknown}).code))) throw new Error('App hoặc lệnh khác đang mở database. Tắt nó rồi chạy lại.');
  }
};

/**
 * Khôi phục từ một thư mục sao lưu, hoặc từ một file `.sqlite` thì chỉ thay database.
 * Dữ liệu đang có được chuyển vào `before-restore/`, không bị xoá.
 */
export const restoreBackup = (source: string, dataDir: string) => {
  const isDbOnly = statSync(source).isFile();
  const name = stamp();
  const draft = join(dataDir, `.restore-${name}`);
  const aside = join(dataDir, BEFORE_RESTORE, name);
  const moved: {from: string; to: string}[] = [];
  const move = (from: string, to: string) => {
    renameSync(from, to);
    moved.push({from, to});
  };
  mkdirSync(draft, {recursive: true});
  try {
    const db = join(draft, DB_NAME);
    const sourceDb = isDbOnly ? source : join(source, DB_NAME);
    copyFileSync(sourceDb, db);
    if (existsSync(`${sourceDb}-wal`)) copyFileSync(`${sourceDb}-wal`, `${db}-wal`);
    mergeWal(db);
    const counts = inspect(db);
    const dirs = isDbOnly ? [] : IMAGE_DIRS.filter(dir => existsSync(join(source, dir)));
    if (dirs.length) copyImages(source, draft, null);
    assertNotInUse(join(dataDir, DB_NAME));
    const replaced = [DB_NAME, `${DB_NAME}-wal`, `${DB_NAME}-shm`, ...dirs].filter(part => existsSync(join(dataDir, part)));
    if (replaced.length) mkdirSync(aside, {recursive: true});
    for (const part of replaced) move(join(dataDir, part), join(aside, part));
    for (const part of [DB_NAME, ...dirs]) move(join(draft, part), join(dataDir, part));
    return {...counts, aside: replaced.length ? aside : null, missing: missingImages(dataDir)};
  } catch (error) {
    for (const {from, to} of moved.reverse()) renameSync(to, from);
    if (existsSync(aside) && !readdirSync(aside).length) rmSync(aside, {recursive: true});
    throw error;
  } finally {
    rmSync(draft, {recursive: true, force: true});
  }
};

export const describeMissing = (missing: string[]) =>
  `Thiếu ${missing.length} file ảnh mà database cần: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '...' : ''}`;
