import {eq, or} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {listProjects} from '../db/projects.ts';
import {articles, boards, images, projects} from '../db/schema.ts';
import {boardPath, BOARDS_JSON, NOT_FOUND_PATH, projectPath} from './links.ts';

/** Trang cho người xem, cũng là nội dung sitemap. Thêm trang công khai thì thêm một dòng ở đây. */
const PAGES: ((db: Db) => string[])[] = [
  () => ['/', '/bang-gia', '/ic-gb'],
  db => db.select({slug: boards.slug}).from(boards).where(eq(boards.isHidden, false)).all().map(b => boardPath(b.slug)),
  db => listProjects(db).map(p => projectPath(p.topicId)),
];
export const publicPagePaths = (db: Db) => PAGES.flatMap(source => source(db));

/** Mọi đường dẫn được xuất ra bản tĩnh. Có đuôi thì ghi nguyên; còn lại là trang, gồm HTML và dữ liệu chuyển trang. */
export const publicPaths = (db: Db) => [...publicPagePaths(db), BOARDS_JSON, '/sitemap.xml', '/robots.txt', NOT_FOUND_PATH];

/** Ảnh của phím, IC/GB đang ẩn và bài nháp không ra bản tĩnh. */
export const publicImageFiles = (db: Db) => {
  const rows = db.select({large: images.largeFile, small: images.smallFile}).from(images)
    .leftJoin(boards, eq(images.boardId, boards.id))
    .leftJoin(articles, eq(images.articleId, articles.id))
    .leftJoin(projects, eq(images.projectId, projects.id))
    .where(or(eq(boards.isHidden, false), eq(articles.status, 'published'), eq(projects.isHidden, false)))
    .all();
  return [...new Set(rows.flatMap(r => [r.large, r.small]))];
};
