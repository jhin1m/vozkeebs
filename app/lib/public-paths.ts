import {and, eq, or} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {listProjects} from '../db/projects.ts';
import {articles, boards, images, projects} from '../db/schema.ts';
import {articlePath, boardJsonPath, boardPath, BOARDS_JSON, MIXER_PATH, NOT_FOUND_PATH, projectPath} from './links.ts';

const boardSlugs = (db: Db) => db.select({slug: boards.slug}).from(boards).where(eq(boards.isHidden, false)).all().map(b => b.slug);

/** Trang cho người xem, cũng là nội dung sitemap. Thêm trang công khai thì thêm một dòng ở đây. */
const PAGES: ((db: Db) => string[])[] = [
  () => ['/', '/bang-gia', '/ic-gb', '/bai-viet', MIXER_PATH],
  db => boardSlugs(db).map(boardPath),
  db => listProjects(db).map(p => projectPath(p.topicId)),
  db => db.select({slug: articles.slug}).from(articles).where(eq(articles.status, 'published')).all().map(a => articlePath(a.slug)),
];
export const publicPagePaths = (db: Db) => PAGES.flatMap(source => source(db));

/** Mọi đường dẫn được xuất ra bản tĩnh. Có đuôi thì ghi nguyên; còn lại là trang, gồm HTML và dữ liệu chuyển trang. */
export const publicPaths = (db: Db) => [...publicPagePaths(db), BOARDS_JSON, ...boardSlugs(db).map(boardJsonPath), '/sitemap.xml', '/robots.txt', NOT_FOUND_PATH];

/** Ảnh của phím và IC/GB đang hiện, nằm ở `imagesDir`. */
export const publicImageFiles = (db: Db) => {
  const rows = db.select({large: images.largeFile, small: images.smallFile}).from(images)
    .leftJoin(boards, eq(images.boardId, boards.id))
    .leftJoin(projects, eq(images.projectId, projects.id))
    .where(or(eq(boards.isHidden, false), eq(projects.isHidden, false)))
    .all();
  return [...new Set(rows.flatMap(r => [r.large, r.small]))];
};

/** Ảnh của bài đã đăng, nằm ở `articleImagesDir`. Ảnh của bài nháp không bao giờ ra ngoài. */
export const publicArticleImageFiles = (db: Db) => {
  const rows = db.select({large: images.largeFile, small: images.smallFile}).from(images)
    .innerJoin(articles, and(eq(images.articleId, articles.id), eq(articles.status, 'published')))
    .all();
  return [...new Set(rows.flatMap(r => [r.large, r.small]))];
};
