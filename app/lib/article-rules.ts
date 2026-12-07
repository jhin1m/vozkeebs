import {and, eq, inArray, ne} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import type {Db} from '../db/client.ts';
import {articles, boards} from '../db/schema.ts';
import type {Tx} from './audit.ts';
import type {Values} from './fields.ts';
import {boardSlugsIn, parseArticle, type ParsedArticle} from './markdown.ts';
import {UserError} from './user-error.ts';

const text = (max: number) => z.string({error: 'Cần điền'}).trim().min(1, 'Cần điền').max(max, `Tối đa ${max} ký tự`);

/** Phần chữ của bài, admin sửa trong trình soạn. */
export const articleSchema = z.strictObject({
  title: text(120),
  slug: text(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Chỉ dùng chữ thường không dấu, số và dấu gạch ngang'),
  summary: z.string().trim().max(300, 'Tối đa 300 ký tự'),
  author: text(80),
  body: z.string().max(40_000, 'Tối đa 40.000 ký tự'),
});
export type ArticleText = z.output<typeof articleSchema>;
export const ARTICLE_FIELDS = ['title', 'slug', 'summary', 'author', 'body'] as const satisfies (keyof ArticleText)[];

/** Đổi khi phần chữ đổi. Không dùng `updatedAt`, vì tải ảnh lên giữa lúc đang viết cũng đổi mốc đó. */
export const textVersion = (article: Values) =>
  createHash('sha256').update(JSON.stringify(ARTICLE_FIELDS.map(name => article[name]))).digest('hex').slice(0, 16);

/** Những chỗ cần sửa trước khi lưu, và phím đang ẩn mà bài nhắc tới. */
export const reviewBody = (db: Db | Tx, parsed: ParsedArticle, photos: {largeFile: string}[]) => {
  const slugs = [...new Set(boardSlugsIn(parsed))];
  const found = new Map(db.select({slug: boards.slug, name: boards.name, isHidden: boards.isHidden}).from(boards).where(inArray(boards.slug, slugs)).all().map(b => [b.slug, b]));
  const files = new Set(photos.map(p => p.largeFile));
  const problems = [
    ...parsed.problems,
    ...slugs.filter(slug => !found.has(slug)).map(slug => `Không có phím nào có đường dẫn "${slug}".`),
    ...parsed.blocks.flatMap(block => {
      if (block.type !== 'photo') return [];
      if (!files.has(block.file)) return [`Ảnh "${block.file}" không có trong phần Ảnh của bài. Tải ảnh lên đó để có tên tác giả và nguồn.`];
      return block.alt ? [] : ['Có ảnh chưa được mô tả. Viết mô tả vào giữa ![ và ].'];
    }),
  ];
  return {problems: [...new Set(problems)], hidden: [...found.values()].filter(b => b.isHidden).map(b => b.name)};
};

/** Điều kiện của một bài sau khi gộp thay đổi. Chạy cho mọi đường ghi, gồm cả xoá ảnh và khôi phục. */
export const checkArticle = (tx: Tx, id: number, current: Values, next: Values & {images: {largeFile: string}[]}) => {
  const fields: Record<string, string> = {};
  if (next.slug !== current.slug) {
    if (current.publishedAt && next.publishedAt) fields.slug = 'Bài đã từng đăng nên không đổi đường dẫn được, link cũ sẽ hỏng';
    else if (tx.select({id: articles.id}).from(articles).where(and(eq(articles.slug, String(next.slug)), ne(articles.id, id))).get()) fields.slug = 'Bài khác đang dùng đường dẫn này';
  }
  if (next.body !== current.body || next.images !== current.images) {
    const {problems} = reviewBody(tx, parseArticle(String(next.body)), next.images);
    if (problems.length) fields.body = problems.slice(0, 5).join(' ');
  }
  if (next.status === 'published') {
    if (!next.summary) fields.summary = 'Cần có tóm tắt trước khi đăng';
    if (!next.body) fields.body ??= 'Cần có nội dung trước khi đăng';
  }
  const first = Object.values(fields)[0];
  if (first) throw new UserError(`Chưa lưu. ${first}`, {fields});
};
