import {and, desc, eq} from 'drizzle-orm';
import {readdirSync, readFileSync} from 'node:fs';
import {basename, join} from 'node:path';
import type {Db} from '../db/client.ts';
import {boards, reviewItems} from '../db/schema.ts';
import {SPEC_FIELDS, type Values} from './fields.ts';
import {type ProfileProposal, profileProposalSchema} from './proposals.ts';
import {enqueueReview} from './review.ts';
import {readVideo} from './videos.ts';

/** Phần đầu giữa hai dòng `---` có các dòng `thông số: giá trị | link nguồn` và `video: link | tiêu đề | kênh`; phần sau là bài giới thiệu. */
export const readProfileFile = (file: string, source: string): {slug: string; proposal: ProfileProposal} => {
  const match = /^---\n([\s\S]*?)\n?---\n([\s\S]*)$/.exec(source.replace(/\r\n/g, '\n'));
  if (!match) throw new Error(`${file}: thiếu phần đầu giữa hai dòng ---`);
  const fields: Values = {};
  const sources: Values = {};
  const videos = [];
  for (const line of match[1]!.split('\n').filter(Boolean)) {
    const at = line.indexOf(':');
    const name = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (name === 'video') {
      videos.push(readVideo(value));
      continue;
    }
    if (!SPEC_FIELDS.some(spec => spec === name) || name in fields) throw new Error(`${file}: dòng "${line}" lạ hoặc bị lặp`);
    const bar = value.lastIndexOf('|');
    if (bar === -1) throw new Error(`${file}: ${name} thiếu link nguồn`);
    fields[name] = value.slice(0, bar).trim();
    sources[name] = value.slice(bar + 1).trim();
  }
  if (videos.length) fields.videos = videos;
  const intro = match[2]!.trim();
  if (intro) fields.intro = intro;
  const result = profileProposalSchema.safeParse({fields, sources});
  if (!result.success) throw new Error(`${file}: ${result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  return {slug: basename(file, '.md'), proposal: result.data};
};

/**
 * Đưa bài giới thiệu, thông số và video viết sẵn vào hàng chờ. Không sửa bảng `boards`.
 * File đã được nhận thì không hỏi lại, vì sau đó admin có thể đã sửa trên web; file đổi nội dung thì thành đề xuất mới.
 */
export const queueProfiles = (db: Db, dir: string) => {
  const ids = new Map(db.select({slug: boards.slug, id: boards.id}).from(boards).all().map(b => [b.slug, b.id]));
  // Đọc hết trước khi ghi, để một file hỏng không làm hàng chờ dở dang.
  const profiles = readdirSync(dir).filter(name => name.endsWith('.md')).sort().map(file => {
    const {slug, proposal} = readProfileFile(file, readFileSync(join(dir, file), 'utf8'));
    const boardId = ids.get(slug);
    if (boardId === undefined) throw new Error(`${file}: không có phím nào có đường dẫn này`);
    return {slug, boardId, proposal};
  });
  const result = {added: [] as string[], skipped: [] as string[]};
  for (const {slug, boardId, proposal} of profiles) {
    const subject = `profile:${slug}`;
    const withStatus = (status: 'approved' | 'pending') => and(eq(reviewItems.subject, subject), eq(reviewItems.status, status));
    const approved = db.select({proposal: reviewItems.proposal}).from(reviewItems).where(withStatus('approved')).orderBy(desc(reviewItems.reviewedAt), desc(reviewItems.id)).limit(1).get();
    if (approved && JSON.stringify(approved.proposal) === JSON.stringify(proposal)) {
      // File quay về bản đã nhận, nên bản đang chờ là bản đã rút.
      db.update(reviewItems).set({status: 'superseded'}).where(withStatus('pending')).run();
      result.skipped.push(slug);
      continue;
    }
    result[enqueueReview(db, {kind: 'profile', subject, boardId, proposal}) === 'added' ? 'added' : 'skipped'].push(slug);
  }
  return result;
};
