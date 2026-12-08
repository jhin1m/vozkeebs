import {and, asc, count, desc, eq} from 'drizzle-orm';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {Db} from '../db/client.ts';
import {boards, pricePoints, projects, reviewItems} from '../db/schema.ts';
import {type FieldName, fieldOf, inFieldOrder, valueText, type Values} from './fields.ts';
import {topicUrl} from './geekhack.ts';
import {linksIn} from './markdown.ts';
import {pendingImagesDir} from './paths.ts';
import {rangeText, toRange} from './price.ts';
import {parseProposal, type PendingPhoto, type ReviewKind} from './proposals.ts';
import {proposedValues} from './review.ts';
import {videoUrl} from './videos.ts';

type ReviewRow = typeof reviewItems.$inferSelect;
interface Fact { label: string; text: string; href?: string }
export interface ReviewView {
  id: number;
  kind: ReviewKind;
  title: string;
  createdAt: string;
  flags: string[];
  isNew: boolean;
  target: {label: string; href: string} | null;
  facts: Fact[];
  /** `current` là `null` khi không có gì để so: mục mới, hoặc ảnh gửi thêm. */
  fields: {name: FieldName; label: string; value: unknown; current: string | null; evidence: string | null}[];
  photos: PendingPhoto[];
  /** `cover`: chọn một ảnh bìa. `many`: chọn các ảnh được nhận. */
  photoMode: 'cover' | 'many' | null;
  /** `null` khi đề xuất hỏng, chỉ bỏ qua được. */
  approveLabel: string | null;
  rejectLabel: string;
}

export const REVIEW_PAGE_SIZE = 20;

export const countPending = (db: Db) => {
  const rows = db.select({kind: reviewItems.kind, n: count()}).from(reviewItems).where(eq(reviewItems.status, 'pending')).groupBy(reviewItems.kind).all();
  return Object.fromEntries(rows.map(r => [r.kind, r.n])) as Partial<Record<ReviewKind, number>>;
};

export const listPending = (db: Db, kind: ReviewKind | null, page: number) =>
  db.select().from(reviewItems).where(and(eq(reviewItems.status, 'pending'), kind ? eq(reviewItems.kind, kind) : undefined))
    .orderBy(asc(reviewItems.createdAt), asc(reviewItems.id)).limit(REVIEW_PAGE_SIZE).offset((page - 1) * REVIEW_PAGE_SIZE).all();

const number = new Intl.NumberFormat('vi-VN');

/** Những gì màn hình hàng chờ cần để hiện một đề xuất cạnh giá trị đang có. */
export const describeItem = (db: Db, item: ReviewRow, pendingDir = pendingImagesDir): ReviewView => {
  const parsed = parseProposal(item);
  const board = item.boardId === null ? undefined : db.select().from(boards).where(eq(boards.id, item.boardId)).get();
  const base = {id: item.id, kind: item.kind, createdAt: item.createdAt, flags: item.flags};
  if (!parsed) {
    return {
      ...base, title: 'Đề xuất bị hỏng', isNew: false, target: null, facts: [{label: 'Dữ liệu', text: JSON.stringify(item.proposal).slice(0, 500)}],
      fields: [], photos: [], photoMode: null, approveLabel: null, rejectLabel: 'Bỏ qua',
    };
  }

  const facts: Fact[] = [];
  let current: Values | undefined = board;
  let title = board?.name ?? 'Phím không còn trên web';
  let target = board ? {label: 'Mở trang sửa phím', href: `/admin/phim/${board.id}`} : null;
  let isNew = false;
  let evidence: Partial<Record<string, string>> = {};
  let photoMode: ReviewView['photoMode'] = null;
  let [approveLabel, rejectLabel] = ['Nhận', 'Bỏ qua'];

  if (parsed.kind === 'sheet') {
    if (parsed.proposal.change === 'new') {
      isNew = true;
      title = parsed.proposal.board.name;
    } else if (parsed.proposal.change === 'missing') {
      [approveLabel, rejectLabel] = ['Ẩn phím', 'Giữ trên web'];
      facts.push({label: 'Lý do', text: 'Phím này không còn trong sheet mới.'});
    }
  }
  if (parsed.kind === 'crawl') {
    const {proposal} = parsed;
    const project = db.select().from(projects).where(eq(projects.topicId, proposal.topicId)).get();
    isNew = proposal.change === 'new';
    current = project;
    title = project?.name ?? proposal.fields.name ?? `Topic ${proposal.topicId}`;
    target = project ? {label: 'Mở trang sửa IC / GB', href: `/admin/ic-gb/${project.id}`} : null;
    evidence = proposal.evidence;
    photoMode = 'cover';
    facts.push({label: 'Topic gốc', text: `geekhack ${proposal.topicId}`, href: topicUrl(proposal.topicId)});
    if (proposal.price) facts.push({label: 'Giá trong bài', text: proposal.price});
    // AI ghép tên với link, nên admin cần thấy link thật sự dẫn tới đâu.
    for (const {name, url} of proposal.vendors) facts.push({label: 'Vendor', ...(url ? {text: `${name} (${new URL(url).host})`, href: url} : {text: name})});
  }
  if (parsed.kind === 'profile') {
    const {sources, fields} = parsed.proposal;
    const link = (label: string, href: string) => facts.push({label, text: href, href});
    for (const [name, href] of inFieldOrder(sources)) link(`Nguồn: ${fieldOf(name)!.label}`, String(href));
    for (const href of linksIn(fields.intro ?? '')) link('Nguồn trong bài', href);
    for (const video of fields.videos ?? []) facts.push({label: 'Video', text: `${video.title} (${video.channel})`, href: videoUrl(video.id)});
  }
  if (parsed.kind === 'photo') photoMode = 'many';
  if (parsed.kind === 'price' && board) {
    const latest = db.select({observedOn: pricePoints.observedOn}).from(pricePoints).where(eq(pricePoints.boardId, board.id)).orderBy(desc(pricePoints.observedOn)).limit(1).get();
    const {originalAmount, originalCurrency, exchangeRate, evidenceUrl} = parsed.proposal;
    current = {...board, ...(latest ?? {})};
    facts.push({label: 'Retail', text: rangeText(toRange(board.retailMin, board.retailMax))});
    if (originalAmount !== null) facts.push({label: 'Người gửi báo', text: `${number.format(originalAmount)} ${originalCurrency ?? ''}`.trim() + (exchangeRate ? `, quy đổi theo tỷ giá ${number.format(exchangeRate)}` : '')});
    if (evidenceUrl) facts.push({label: 'Bằng chứng', text: evidenceUrl, href: evidenceUrl});
    if (latest && latest.observedOn > parsed.proposal.observedOn) facts.push({label: 'Lưu ý', text: 'Cũ hơn giá đang có, nên nhận thì chỉ thêm vào lịch sử giá.'});
  }

  const photos = 'photos' in parsed.proposal ? parsed.proposal.photos.filter(p => existsSync(join(pendingDir, p.smallFile)) && existsSync(join(pendingDir, p.largeFile))) : [];
  return {
    ...base, title, target, isNew, facts, approveLabel, rejectLabel, photos,
    photoMode: photos.length ? photoMode : null,
    fields: inFieldOrder(proposedValues(parsed)).map(([name, value]) => ({
      name, value, evidence: evidence[name] ?? null,
      label: parsed.kind === 'photo' ? 'Ảnh của ai' : fieldOf(name)!.label,
      current: isNew || parsed.kind === 'photo' ? null : valueText(name, current?.[name]),
    })),
  };
};
