import {eq} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {articles} from '../db/schema.ts';
import {articleSchema, type ArticleText, checkArticle, textVersion} from './article-rules.ts';
import {type Tx, writeAudit} from './audit.ts';
import {applyPatch, commit, readEntity} from './edit.ts';
import type {Values} from './fields.ts';
import {check} from './records.ts';
import {toSlug} from './slug.ts';
import {UserError} from './user-error.ts';

const insertDraft = (tx: Tx, values: ArticleText, actor: string) => {
  // Kiểm tra như một lần sửa từ bài trống, để bài nạp từ file cũng theo đúng các điều kiện khi lưu.
  checkArticle(tx, 0, {}, {...values, status: 'draft', images: []});
  const {id} = tx.insert(articles).values({...values, status: 'draft'}).returning({id: articles.id}).get();
  writeAudit(tx, {actor, action: 'create', entityType: 'article', entityId: id, before: null, after: {title: values.title, slug: values.slug, status: 'draft'}});
  return id;
};

/** Tạo bài nháp chỉ có tiêu đề. Đường dẫn lấy từ tiêu đề, trùng thì thêm số. */
export const createArticle = (db: Db, title: string, actor: string) => {
  const base = toSlug(title) || 'bai-viet';
  const values = check(articleSchema, {title, slug: base, summary: '', author: 'vozkeebs', body: ''});
  return commit(db, tx => {
    const isTaken = (slug: string) => !!tx.select({id: articles.id}).from(articles).where(eq(articles.slug, slug)).get();
    for (let n = 2; isTaken(values.slug); n++) values.slug = `${base.slice(0, 75)}-${n}`;
    return insertDraft(tx, values, actor);
  });
};

export const addDraft = (db: Db, values: Values, actor: string) => {
  const article = check(articleSchema, values);
  return commit(db, tx => insertDraft(tx, article, actor));
};

/** Lưu phần chữ, kèm đăng bài khi `isPublishing`. `version` là bản admin đang nhìn lúc bắt đầu sửa. */
export const saveArticle = (db: Db, id: number, values: Values, {version, actor, isPublishing = false}: {version: string; actor: string; isPublishing?: boolean}) => {
  const patch = check(articleSchema, values);
  return commit(db, tx => {
    const current = readEntity(tx, 'article', id);
    if (textVersion(current) !== version) {
      throw new UserError('Chưa lưu: có người vừa sửa bài này. Chép phần bạn viết ra chỗ khác rồi tải lại trang.', {status: 409});
    }
    const publishing = isPublishing && current.status !== 'published' ? {status: 'published', publishedAt: current.publishedAt ?? new Date().toISOString()} : {};
    return applyPatch(tx, 'article', id, {...patch, ...publishing}, {actor, action: 'status' in publishing ? 'publish' : 'edit'});
  });
};

/** Chỉ đổi trạng thái, để gỡ gấp được dù phần chữ đang sửa dở. */
export const unpublishArticle = (db: Db, id: number, actor: string) =>
  commit(db, tx => applyPatch(tx, 'article', id, {status: 'draft'}, {actor, action: 'unpublish'}));
