import {and, eq, lt} from 'drizzle-orm';
import {readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {type Db, getDb} from '../db/client.ts';
import {reviewItems} from '../db/schema.ts';
import {pendingImagesDir} from './paths.ts';
import {pendingFiles} from './proposals.ts';
import {forgetOldCounts} from './rate-limit.ts';
import {removeUnheldFiles} from './review.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PENDING_DAYS = 60;

/** File ảnh đã ghi xong, hoặc đang ghi dở thì app tắt. */
const IMAGE_FILE = /^(\.[0-9a-f]{20}-(lg|sm)\.webp\..+|[0-9a-f]{20}-(lg|sm)\.webp)$/;

/** File được ghi trước khi có mục trong hàng chờ, nên chỉ tính là bị bỏ rơi khi đã nằm quá một ngày. */
const idleFiles = (dir: string, now: number) => {
  const names = statSync(dir, {throwIfNoEntry: false}) ? readdirSync(dir).filter(name => IMAGE_FILE.test(name)) : [];
  return names.filter(name => (statSync(join(dir, name), {throwIfNoEntry: false})?.mtimeMs ?? now) < now - DAY);
};

/**
 * Xoá ảnh gửi quá 60 ngày chưa duyệt, ảnh không còn đề xuất đang chờ nào giữ, và số lần gửi cũ.
 * Chạy đồng bộ từ đầu tới cuối, nên không xen vào giữa lúc form tạo mục.
 */
export const cleanUp = (db: Db, dir = pendingImagesDir, now = Date.now()) => {
  const expired = db.delete(reviewItems)
    .where(and(eq(reviewItems.kind, 'photo'), eq(reviewItems.status, 'pending'), lt(reviewItems.createdAt, new Date(now - PENDING_DAYS * DAY).toISOString())))
    .returning().all();
  const files = removeUnheldFiles(db, [...new Set([...expired.flatMap(pendingFiles), ...idleFiles(dir, now)])], dir);
  return {expired: expired.length, files, counts: forgetOldCounts(db, now)};
};

/** Dọn ngay khi app chạy, rồi mỗi giờ một lần. */
export const startCleanUp = () => {
  const run = () => {
    try {
      const {expired, files} = cleanUp(getDb());
      if (expired || files) console.log(`Đã xoá ${expired} lượt gửi ảnh quá hạn và ${files} file ảnh không còn ai dùng.`);
    } catch (error) {
      console.error('Không dọn được ảnh chờ duyệt:', error);
    }
  };
  run();
  setInterval(run, HOUR);
};
