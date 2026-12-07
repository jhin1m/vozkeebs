import {z} from 'zod';
import type {Db} from '../db/client.ts';
import {settings} from '../db/schema.ts';
import {writeAudit} from './audit.ts';
import type {Values} from './fields.ts';
import {check} from './records.ts';

const ID = 1;
/** Khoảng rộng hơn tỷ giá thật nhiều, chỉ để chặn gõ thiếu hoặc thừa số 0. */
const rateSchema = z.object({vndPerUsd: z.int({error: 'Nhập số nguyên, ví dụ 26.000'}).min(10_000, 'Tỷ giá phải từ 10.000').max(100_000, 'Tỷ giá tối đa 100.000')});

export const readExchangeRate = (db: Db) => {
  const row = db.select().from(settings).get();
  return row?.vndPerUsd ? {vndPerUsd: row.vndPerUsd, updatedAt: row.updatedAt} : null;
};

/** Trả về `false` khi không đổi. */
export const saveExchangeRate = (db: Db, values: Values, actor: string) => {
  const {vndPerUsd} = check(rateSchema, values);
  return db.transaction(tx => {
    const before = tx.select().from(settings).get()?.vndPerUsd ?? null;
    if (before === vndPerUsd) return false;
    tx.insert(settings).values({id: ID, vndPerUsd}).onConflictDoUpdate({target: settings.id, set: {vndPerUsd, updatedAt: new Date().toISOString()}}).run();
    writeAudit(tx, {actor, action: 'edit', entityType: 'settings', entityId: ID, before: {vndPerUsd: before}, after: {vndPerUsd}});
    return true;
  }, {behavior: 'immediate'});
};
