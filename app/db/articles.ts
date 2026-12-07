import {and, asc, desc, eq, isNotNull} from 'drizzle-orm';
import type {BoardSummary} from '../lib/board-summary.ts';
import {type ArticleBlock, boardSlugsIn, parseArticle, type ParsedArticle} from '../lib/markdown.ts';
import {listBoards, listBoardSummaries} from './boards.ts';
import type {Db} from './client.ts';
import {articles, images} from './schema.ts';

export interface ArticlePhoto { largeFile: string; smallFile: string; width: number; height: number; author: string | null; sourceUrl: string | null }
export type ArticleViewBlock =
  | Extract<ArticleBlock, {type: 'html'}>
  | {type: 'board'; board: BoardSummary}
  | {type: 'photo'; photo: ArticlePhoto; alt: string; caption: string};

const toPhoto = ({largeFile, smallFile, width, height, author, sourceUrl}: ArticlePhoto): ArticlePhoto => ({largeFile, smallFile, width, height, author, sourceUrl});

/**
 * Ghép bài đã đọc với phím và ảnh đang có, nên giá trong thẻ là giá lúc dựng trang.
 * Phím đang ẩn và ảnh không còn trong bài thì bỏ hẳn khối đó: không lộ dữ liệu và trang vẫn đọc được.
 */
export const toView = (db: Db, {blocks, toc}: Pick<ParsedArticle, 'blocks' | 'toc'>, photos: ArticlePhoto[]) => {
  const boards = new Map(boardSlugsIn({blocks}).length ? listBoardSummaries(db).map(b => [b.slug, b]) : []);
  const files = new Map(photos.map(p => [p.largeFile, p]));
  return {
    toc,
    blocks: blocks.flatMap((block): ArticleViewBlock[] => {
      if (block.type === 'html') return [block];
      if (block.type === 'board') {
        const board = boards.get(block.slug);
        return board ? [{type: 'board', board}] : [];
      }
      const photo = files.get(block.file);
      return photo ? [{type: 'photo', photo: toPhoto(photo), alt: block.alt, caption: block.caption}] : [];
    }),
  };
};

const isPublished = eq(articles.status, 'published');

const publishedArticles = (db: Db) => db.select().from(articles).where(isPublished).orderBy(desc(articles.publishedAt), desc(articles.id)).all();

/** Ảnh đại diện ở danh sách và khi dán link: ảnh đầu tiên của bài, không có thì ảnh của phím đầu tiên có thẻ trong bài. */
const coverFinder = (db: Db) => {
  const boards = new Map(listBoards(db).map(b => [b.slug, b.cover]));
  return (own: ArticlePhoto | undefined, parsed: ParsedArticle) => own ?? boardSlugsIn(parsed).map(slug => boards.get(slug)).find(cover => cover) ?? null;
};

/** Bài đã đăng, mới nhất lên đầu. */
export const listArticles = (db: Db) => {
  const photos = new Map<number, typeof images.$inferSelect>();
  for (const image of db.select().from(images).where(isNotNull(images.articleId)).orderBy(asc(images.position), asc(images.id)).all()) {
    if (!photos.has(image.articleId!)) photos.set(image.articleId!, image);
  }
  const findCover = coverFinder(db);
  return publishedArticles(db).map(({id, slug, title, summary, author, publishedAt, body}) =>
    ({slug, title, summary, author, publishedAt: publishedAt!, cover: findCover(photos.get(id), parseArticle(body))}));
};

export const findArticle = (db: Db, slug: string) => {
  const article = db.select().from(articles).where(and(eq(articles.slug, slug), isPublished)).get();
  if (!article) return null;
  const photos = db.select().from(images).where(eq(images.articleId, article.id)).orderBy(asc(images.position), asc(images.id)).all().map(toPhoto);
  const {title, summary, author, publishedAt, body} = article;
  const parsed = parseArticle(body);
  return {slug, title, summary, author, publishedAt: publishedAt!, photos, cover: coverFinder(db)(photos[0], parsed), ...toView(db, parsed, photos)};
};

/** Bài đã đăng có thẻ của phím này. */
export const articlesAbout = (db: Db, boardSlug: string) =>
  publishedArticles(db).filter(a => a.body.includes('[[') && boardSlugsIn(parseArticle(a.body)).includes(boardSlug)).map(({slug, title}) => ({slug, title}));
