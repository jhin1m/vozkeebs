import {and, eq} from 'drizzle-orm';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {Db} from '../db/client.ts';
import {auditLog, reviewItems} from '../db/schema.ts';
import {type Tx, writeAudit} from './audit.ts';
import {applyPatch, commit, type Editable, type ImageRef, readEntity} from './edit.ts';
import type {Values} from './fields.ts';
import {articleImagesDir, imagesDir} from './paths.ts';
import {UserError} from './user-error.ts';

type AuditRow = typeof auditLog.$inferSelect;

const RESTORABLE: readonly string[] = ['board', 'project', 'article'] satisfies Editable[];

const has = (list: ImageRef[], image: ImageRef) => list.some(other => other.largeFile === image.largeFile);

/** Chỉ đảo đúng phần mà lần sửa đó đã làm: ảnh thêm hoặc xoá ở những lần khác vẫn giữ nguyên. */
export const undoImageChange = (before: ImageRef[], after: ImageRef[], current: ImageRef[]): ImageRef[] => [
  ...before.filter(image => has(current, image) || !has(after, image)),
  ...current.filter(image => !has(before, image) && !has(after, image)),
];

export const canRestore = ({entityType, action, before}: Pick<AuditRow, 'entityType' | 'action' | 'before'>) =>
  before !== null && (RESTORABLE.includes(entityType) || (entityType === 'review' && action === 'reject'));

const requeue = (tx: Tx, entry: AuditRow, actor: string) => {
  const item = tx.select().from(reviewItems).where(eq(reviewItems.id, entry.entityId)).get();
  if (item?.status !== 'rejected') throw new UserError('Đề xuất này không còn ở trạng thái từ chối.', {status: 409});
  if (item.subject && tx.select({id: reviewItems.id}).from(reviewItems).where(and(eq(reviewItems.subject, item.subject), eq(reviewItems.status, 'pending'))).get()) {
    throw new UserError('Hàng chờ đã có đề xuất mới hơn cho mục này.', {status: 409});
  }
  tx.update(reviewItems).set({status: 'pending', reviewedBy: null, reviewedAt: null}).where(eq(reviewItems.id, item.id)).run();
  writeAudit(tx, {actor, action: 'restore', entityType: 'review', entityId: item.id, before: null, after: entry.before});
};

/**
 * Trả các trường trong một dòng nhật ký về giá trị trước đó. Giá chợ quay về bằng cách thêm một mốc giá mới mang giá trị cũ,
 * ngày hôm nay, vì mốc đã ghi không được sửa. Nếu trước đó chưa có giá thì chỉ xoá giá hiện tại.
 */
export const restoreEntry = (db: Db, entryId: number, actor: string, filesDir?: string) =>
  commit(db, tx => {
    const entry = tx.select().from(auditLog).where(eq(auditLog.id, entryId)).get();
    if (!entry || !canRestore(entry)) throw new UserError('Dòng nhật ký này không khôi phục được.', {status: 404});
    if (entry.entityType === 'review') {
      requeue(tx, entry, actor);
      return false;
    }
    const type = entry.entityType as Editable;
    const patch: Values & {images?: ImageRef[]} = {...entry.before};
    if (patch.images) {
      patch.images = undoImageChange(patch.images, (entry.after?.images ?? []) as ImageRef[], readEntity(tx, type, entry.entityId).images);
      const dir = filesDir ?? (type === 'article' ? articleImagesDir : imagesDir);
      if (patch.images.some(image => !existsSync(join(dir, image.largeFile)) || !existsSync(join(dir, image.smallFile)))) {
        throw new UserError('File ảnh không còn trên máy nên không khôi phục được.', {status: 409});
      }
    }
    try {
      if (applyPatch(tx, type, entry.entityId, patch, {actor, action: 'restore'})) return true;
    } catch (error) {
      if (error instanceof UserError) throw new UserError(`Không khôi phục được: ${Object.values(error.fields).join('. ') || error.message}`, {status: 409});
      throw error;
    }
    throw new UserError('Mục này đang có đúng giá trị đó rồi.', {status: 409});
  });
