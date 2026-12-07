import {eq, isNotNull, or} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {articles, boards, images} from '../db/schema.ts';

/**
 * Mọi đường dẫn được xuất ra bản tĩnh. Thêm trang công khai thì thêm một dòng ở đây.
 * Đường dẫn có đuôi (`/api/boards.json`, `/sitemap.xml`) được ghi nguyên; còn lại là trang, gồm HTML và dữ liệu chuyển trang.
 */
const SOURCES: ((db: Db) => string[])[] = [
  () => ['/'],
  db => db.select({slug: boards.slug}).from(boards).where(eq(boards.isHidden, false)).all().map(b => `/phim/${b.slug}`),
];

export const publicPaths = (db: Db) => SOURCES.flatMap(source => source(db));

/** Ảnh của phím đang ẩn và bài nháp không ra bản tĩnh. */
export const publicImageFiles = (db: Db) => {
  const rows = db.select({large: images.largeFile, small: images.smallFile}).from(images)
    .leftJoin(boards, eq(images.boardId, boards.id))
    .leftJoin(articles, eq(images.articleId, articles.id))
    .where(or(eq(boards.isHidden, false), eq(articles.status, 'published'), isNotNull(images.projectId)))
    .all();
  return [...new Set(rows.flatMap(r => [r.large, r.small]))];
};
