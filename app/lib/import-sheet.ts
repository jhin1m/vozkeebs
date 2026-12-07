import {and, eq} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {boards, reviewItems} from '../db/schema.ts';
import {enqueueReview} from './review.ts';
import {diffSheet, type SheetBoard} from './sheet.ts';

const subjectOf = (slug: string) => `sheet:${slug}`;

/** So sheet với SQLite rồi đưa khác biệt vào hàng chờ. Không sửa bảng `boards`. */
export const queueSheetChanges = (db: Db, sheet: SheetBoard[]) => {
  const current = db.select().from(boards).all();
  const bySlug = new Map(current.map(b => [b.slug, b]));
  const changes = diffSheet(sheet, current);
  const stillDifferent = new Set<string>();
  const result = {new: 0, update: 0, missing: 0, duplicate: 0, outdated: 0};

  for (const proposal of changes) {
    const slug = proposal.change === 'new' ? proposal.board.slug : proposal.slug;
    const board = bySlug.get(slug);
    stillDifferent.add(subjectOf(slug));
    // Kèm giá trị đang có, để sau khi admin sửa phím thì khác biệt mới được hỏi lại.
    const from = proposal.change === 'update' && board
      ? Object.fromEntries(Object.keys(proposal.fields).map(key => [key, board[key as keyof SheetBoard]]))
      : null;
    const outcome = enqueueReview(db, {kind: 'sheet', subject: subjectOf(slug), boardId: board?.id, proposal, identity: {proposal, from}});
    result[outcome === 'added' ? proposal.change : 'duplicate']++;
  }

  const pending = db.select({id: reviewItems.id, subject: reviewItems.subject}).from(reviewItems)
    .where(and(eq(reviewItems.kind, 'sheet'), eq(reviewItems.status, 'pending'))).all();
  for (const item of pending) {
    if (item.subject && stillDifferent.has(item.subject)) continue;
    db.update(reviewItems).set({status: 'superseded'}).where(eq(reviewItems.id, item.id)).run();
    result.outdated++;
  }
  return result;
};
