import {and, eq, inArray, ne} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import type {Db} from '../db/client.ts';
import {reviewItems} from '../db/schema.ts';

type NewReviewItem = Pick<typeof reviewItems.$inferInsert, 'kind' | 'boardId' | 'projectId' | 'proposal' | 'flags'> & {
  subject: string;
  /** Thứ dùng để nhận ra đề xuất cũ; mặc định là chính `proposal`. */
  identity?: unknown;
};

/**
 * Đưa một đề xuất do máy tạo vào hàng chờ. Đề xuất y hệt đang chờ hoặc đã bị bỏ qua thì không hỏi lại;
 * đề xuất mới cho cùng mục thay thế đề xuất cũ chưa duyệt.
 */
export const enqueueReview = (db: Db, {identity, ...item}: NewReviewItem): 'added' | 'duplicate' =>
  db.transaction(tx => {
    const fingerprint = createHash('sha256').update(JSON.stringify(identity ?? item.proposal)).digest('hex');
    const sameSubject = eq(reviewItems.subject, item.subject);
    tx.update(reviewItems).set({status: 'superseded'})
      .where(and(sameSubject, eq(reviewItems.status, 'pending'), ne(reviewItems.fingerprint, fingerprint))).run();
    const known = tx.select({id: reviewItems.id}).from(reviewItems)
      .where(and(sameSubject, eq(reviewItems.fingerprint, fingerprint), inArray(reviewItems.status, ['pending', 'rejected'])))
      .get();
    if (known) return 'duplicate';
    tx.insert(reviewItems).values({...item, fingerprint}).run();
    return 'added';
  }, {behavior: 'immediate'});
