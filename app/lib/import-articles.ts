import {and, eq} from 'drizzle-orm';
import {readdirSync, readFileSync} from 'node:fs';
import {basename, join} from 'node:path';
import type {Db} from '../db/client.ts';
import {articles, auditLog} from '../db/schema.ts';
import {addDraft} from './article-edit.ts';
import {UserError} from './user-error.ts';

const ACTOR = 'content/';

/** File có phần đầu `title`, `summary`, `author` giữa hai dòng `---`; tên file là đường dẫn của bài. */
export const readArticleFile = (file: string, source: string) => {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.replace(/\r\n/g, '\n'));
  if (!match) throw new Error(`${file}: thiếu phần đầu giữa hai dòng ---`);
  const head = Object.fromEntries(match[1]!.split('\n').map(line => {
    const at = line.indexOf(':');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  return {...head, slug: basename(file, '.md'), body: match[2]!.trim()};
};

/**
 * Nạp bài viết sẵn thành bản nháp. Bài đã nạp một lần thì bỏ qua mãi mãi, kể cả khi admin đã đổi đường dẫn,
 * vì từ lúc đó bản trong database mới là bản gốc.
 */
export const importArticles = (db: Db, dir: string) => {
  const imported = new Set(db.select({after: auditLog.after}).from(auditLog)
    .where(and(eq(auditLog.entityType, 'article'), eq(auditLog.action, 'create'), eq(auditLog.actor, ACTOR))).all().map(e => e.after?.slug));
  const result = {added: [] as string[], skipped: [] as string[]};
  for (const file of readdirSync(dir).filter(name => name.endsWith('.md')).sort()) {
    const article = readArticleFile(file, readFileSync(join(dir, file), 'utf8'));
    const isKnown = imported.has(article.slug) || db.select({id: articles.id}).from(articles).where(eq(articles.slug, article.slug)).get();
    if (isKnown) {
      result.skipped.push(article.slug);
      continue;
    }
    try {
      addDraft(db, article, ACTOR);
    } catch (error) {
      if (error instanceof UserError) throw new Error(`${file}: ${Object.entries(error.fields).map(([name, text]) => `${name}: ${text}`).join('; ') || error.message}`);
      throw error;
    }
    result.added.push(article.slug);
  }
  return result;
};
