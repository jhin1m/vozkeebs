import {toView} from '../db/articles.ts';
import type {Db} from '../db/client.ts';
import {reviewBody} from './article-rules.ts';
import {imagesOf} from './edit.ts';
import {parseArticle} from './markdown.ts';

/** Dựng nội dung đang viết bằng đúng các hàm của trang đọc, kèm những chỗ cần sửa. Không ghi gì. */
export const previewArticle = (db: Db, id: number, body: string) => {
  const parsed = parseArticle(body);
  const photos = imagesOf(db, 'article', id);
  return {...toView(db, parsed, photos), ...reviewBody(db, parsed, photos)};
};
export type ArticlePreview = ReturnType<typeof previewArticle>;
