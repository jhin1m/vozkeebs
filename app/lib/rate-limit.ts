import {lte, sql} from 'drizzle-orm';
import {createHmac} from 'node:crypto';
import type {Db} from '../db/client.ts';
import {submissionCounts} from '../db/schema.ts';
import {vietnamToday} from './project-state.ts';

type Env = Record<string, string | undefined>;

export const DAILY_LIMIT = 10;
const KEEP_DAYS = 7;
const DAY = 86_400_000;

/** Không có khoá thì băm IP cũng như không: chỉ có bốn tỷ địa chỉ IPv4 để thử. Production thiếu khoá thì trả về `null`: form phải đóng. */
export const ipHashKey = (env: Env = process.env): string | null => {
  const key = env.IP_HASH_KEY?.trim();
  if (key && key.length >= 32) return key;
  return env.NODE_ENV === 'production' ? null : 'chi-dung-tren-may-dev';
};

/** Tính thêm một lần gửi. Trả về `false` khi hôm nay đã đủ. Kiểm tra và cộng nằm trong một câu lệnh, nên gửi cùng lúc không lọt. */
export const countSubmission = (db: Db, network: string, key: string): boolean => {
  const day = vietnamToday();
  // Băm kèm ngày, để không nối được các ngày của cùng một người với nhau.
  const networkHash = createHmac('sha256', key).update(`${day} ${network}`).digest('hex');
  return !!db.insert(submissionCounts).values({day, networkHash, count: 1})
    .onConflictDoUpdate({
      target: [submissionCounts.day, submissionCounts.networkHash],
      set: {count: sql`${submissionCounts.count} + 1`}, setWhere: sql`${submissionCounts.count} < ${DAILY_LIMIT}`,
    }).returning().get();
};

export const forgetOldCounts = (db: Db, now = Date.now()) =>
  db.delete(submissionCounts).where(lte(submissionCounts.day, vietnamToday(new Date(now - KEEP_DAYS * DAY)))).run().changes;
