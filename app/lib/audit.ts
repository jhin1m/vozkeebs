import {and, count, desc, eq} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {auditLog} from '../db/schema.ts';
import type {Values} from './fields.ts';

export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export const AUDIT_ACTIONS = {
  edit: 'Sửa thông tin',
  price: 'Thêm mốc giá',
  photos: 'Sửa ảnh',
  approve: 'Đăng đề xuất',
  reject: 'Từ chối đề xuất',
  restore: 'Khôi phục',
  create: 'Tạo bài viết',
  publish: 'Đăng bài viết',
  unpublish: 'Gỡ bài viết',
} as const;
export type AuditAction = keyof typeof AUDIT_ACTIONS;
export type EntityType = 'board' | 'project' | 'article' | 'review' | 'settings';

interface AuditEntry {
  actor: string;
  action: AuditAction;
  entityType: EntityType;
  entityId: number;
  before: Values | null;
  after: Values | null;
}

/** Nhận `tx` chứ không nhận `db`, để nhật ký luôn nằm cùng transaction với dữ liệu. */
export const writeAudit = (tx: Tx, entry: AuditEntry) => { tx.insert(auditLog).values(entry).run(); };

export const listAudit = (db: Db, {entity, limit, offset}: {entity?: {type: EntityType; id: number}; limit: number; offset: number}) => {
  const where = entity && and(eq(auditLog.entityType, entity.type), eq(auditLog.entityId, entity.id));
  return {
    total: db.select({n: count()}).from(auditLog).where(where).get()!.n,
    entries: db.select().from(auditLog).where(where).orderBy(desc(auditLog.id)).limit(limit).offset(offset).all(),
  };
};
