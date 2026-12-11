import {count, desc, eq} from 'drizzle-orm';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {Db} from '../db/client.ts';
import {boards, pricePoints, projects, reviewItems} from '../db/schema.ts';
import {type FieldName, fieldOf, inFieldOrder, isEmptyValue, valueText, type Values} from './fields.ts';
import {topicUrl} from './geekhack.ts';
import {linksIn} from './markdown.ts';
import {pendingImagesDir} from './paths.ts';
import {rangeText, toRange} from './price.ts';
import {type ColorRowProposal, parseProposal, type PendingPhoto, type ReviewKind} from './proposals.ts';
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
  /** Một câu: đề xuất từ đâu tới và đăng thì web đổi gì. */
  purpose: string;
  /** Nơi đọc bản gốc, mở ra để đối chiếu. */
  original: {label: string; href: string} | null;
  target: {label: string; href: string} | null;
  facts: Fact[];
  /** `current` là `null` khi không có gì để so: mục mới, ô đang trống, hoặc ảnh gửi thêm. */
  fields: {name: FieldName; label: string; value: unknown; current: string | null; evidence: string | null}[];
  photos: PendingPhoto[];
  /** `cover`: chọn một ảnh bìa. `many`: chọn các ảnh được nhận. */
  photoMode: 'cover' | 'many' | null;
  /** Bảng màu crawler đọc được, để admin chọn nhóm và đối chiếu mã. Chỉ đề xuất màu keycap có. */
  colorRows: ColorRowProposal[] | null;
  /** `null` khi đề xuất hỏng, chỉ từ chối được. */
  approveLabel: string | null;
  rejectLabel: string;
  /** Câu báo sau khi bấm từng nút. */
  done: {approve: string; reject: string};
}

export const countPending = (db: Db) => db.select({n: count()}).from(reviewItems).where(eq(reviewItems.status, 'pending')).get()!.n;

const number = new Intl.NumberFormat('vi-VN');

/** Những gì màn hình hàng chờ cần để hiện một đề xuất cạnh giá trị đang có. */
export const describeItem = (db: Db, item: ReviewRow, pendingDir = pendingImagesDir): ReviewView => {
  const parsed = parseProposal(item);
  const board = item.boardId === null ? undefined : db.select().from(boards).where(eq(boards.id, item.boardId)).get();
  const base = {id: item.id, kind: item.kind, createdAt: item.createdAt, flags: item.flags};
  if (!parsed) {
    return {
      ...base, title: 'Đề xuất bị hỏng', isNew: false, target: null, original: null, purpose: 'Không đọc được nội dung nên không đăng được.', facts: [{label: 'Dữ liệu', text: JSON.stringify(item.proposal).slice(0, 500)}],
      fields: [], photos: [], photoMode: null, colorRows: null, approveLabel: null, rejectLabel: 'Từ chối', done: {approve: '', reject: 'Đã từ chối đề xuất bị hỏng.'},
    };
  }

  const facts: Fact[] = [];
  let current: Values | undefined = board;
  let title = board?.name ?? 'Phím không còn trên web';
  let target = board ? {label: 'Mở trang sửa phím', href: `/admin/phim/${board.id}`} : null;
  let isNew = false;
  let evidence: Partial<Record<string, string>> = {};
  let photoMode: ReviewView['photoMode'] = null;
  let [approveLabel, rejectLabel] = ['Đăng lên web', 'Từ chối'];
  let purpose = '';
  let original: ReviewView['original'] = null;

  if (parsed.kind === 'sheet') {
    purpose = {new: 'Bảng giá có phím mới. Đăng để thêm phím này vào web.', update: 'Bảng giá vừa đổi. Đăng để sửa phím này theo bảng giá.', missing: 'Phím này không còn trong bảng giá mới. Ẩn khỏi web hay giữ lại?'}[parsed.proposal.change];
    if (parsed.proposal.change === 'new') {
      isNew = true;
      title = parsed.proposal.board.name;
    } else if (parsed.proposal.change === 'missing') {
      [approveLabel, rejectLabel] = ['Ẩn phím', 'Giữ trên web'];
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
    original = {label: 'Mở bài gốc trên geekhack', href: topicUrl(proposal.topicId)};
    purpose = isNew ? 'Máy đọc từ geekhack. Đăng để thêm mục này vào trang IC / GB.' : 'Bài gốc trên geekhack vừa đổi. Đăng để sửa mục đang có trên web.';
    if (proposal.price) facts.push({label: 'Giá trong bài', text: proposal.price});
    // AI ghép tên với link, nên admin cần thấy link thật sự dẫn tới đâu.
    for (const {name, url} of proposal.vendors) facts.push({label: 'Vendor', ...(url ? {text: `${name} (${new URL(url).host})`, href: url} : {text: name})});
  }
  if (parsed.kind === 'colorway') {
    const {topicId} = parsed.proposal;
    const project = db.select().from(projects).where(eq(projects.topicId, topicId)).get();
    current = project;
    title = project?.name ?? `Topic ${topicId}`;
    target = project ? {label: 'Mở trang sửa IC / GB', href: `/admin/ic-gb/${project.id}`} : null;
    original = {label: 'Mở bài gốc trên geekhack', href: topicUrl(topicId)};
    purpose = 'Máy đọc bảng màu trong bài geekhack. Duyệt để trang bộ keycap hiện mục Thử trên layout.';
    [approveLabel, rejectLabel] = ['Duyệt màu', 'Bỏ đề xuất'];
    if (!project) facts.push({label: 'Lưu ý', text: 'Topic này chưa có trên web. Đăng mục IC / GB trước rồi duyệt màu.'});
  }
  if (parsed.kind === 'profile') {
    const {sources, fields} = parsed.proposal;
    purpose = 'Bài viết sẵn cho phím này. Đăng để thêm vào trang riêng của phím.';
    const link = (label: string, href: string) => facts.push({label, text: href, href});
    for (const [name, href] of inFieldOrder(sources)) link(`Nguồn: ${fieldOf(name)!.label}`, String(href));
    for (const href of linksIn(fields.intro ?? '')) link('Nguồn trong bài', href);
    for (const video of fields.videos ?? []) facts.push({label: 'Video', text: `${video.title} (${video.channel})`, href: videoUrl(video.id)});
  }
  const newBoard = (parsed.kind === 'photo' || parsed.kind === 'price') && item.boardId === null ? parsed.proposal.boardName : null;
  if (newBoard !== null) {
    isNew = true;
    title = newBoard;
  }
  if (parsed.kind === 'photo') {
    photoMode = 'many';
    purpose = newBoard === null
      ? 'Người xem gửi ảnh. Đăng để thêm các ảnh được chọn vào phím này.'
      : 'Người xem gửi ảnh cho một phím chưa có trên web. Điền thông tin phím rồi đăng: web tạo phím mới với các ảnh được chọn.';
  }
  if (parsed.kind === 'price') {
    purpose = newBoard === null
      ? 'Người xem báo giá. Đăng để thêm vào lịch sử giá của phím này.'
      : 'Người xem báo giá cho một phím chưa có trên web. Điền thông tin phím rồi đăng: web tạo phím mới với giá này.';
    const {originalAmount, originalCurrency, exchangeRate, evidenceUrl} = parsed.proposal;
    const latest = board && db.select({observedOn: pricePoints.observedOn}).from(pricePoints).where(eq(pricePoints.boardId, board.id)).orderBy(desc(pricePoints.observedOn)).limit(1).get();
    if (board) {
      current = {...board, ...(latest ?? {})};
      facts.push({label: 'Retail', text: rangeText(toRange(board.retailMin, board.retailMax))});
    }
    if (originalAmount !== null) facts.push({label: 'Người gửi báo', text: `${number.format(originalAmount)} ${originalCurrency ?? ''}`.trim() + (exchangeRate ? `, quy đổi theo tỷ giá ${number.format(exchangeRate)}` : '')});
    if (evidenceUrl) facts.push({label: 'Bằng chứng', text: evidenceUrl, href: evidenceUrl});
    if (latest && latest.observedOn > parsed.proposal.observedOn) facts.push({label: 'Lưu ý', text: 'Cũ hơn giá đang có, nên đăng thì chỉ thêm vào lịch sử giá.'});
  }

  const photos = 'photos' in parsed.proposal ? parsed.proposal.photos.filter(p => existsSync(join(pendingDir, p.smallFile)) && existsSync(join(pendingDir, p.largeFile))) : [];
  const isRemoval = parsed.kind === 'sheet' && parsed.proposal.change === 'missing';
  return {
    ...base, title, purpose, original, target, isNew, facts, approveLabel, rejectLabel, photos,
    photoMode: photos.length ? photoMode : null,
    colorRows: parsed.kind === 'colorway' ? parsed.proposal.rows : null,
    done: {
      approve: `${isRemoval ? 'Đã ẩn khỏi web' : parsed.kind === 'colorway' ? 'Đã lưu màu keycap' : 'Đã đăng'}: ${title}.`,
      reject: isRemoval ? `Giữ trên web: ${title}.` : `Đã từ chối: ${title}. ${parsed.kind === 'photo' ? 'Ảnh gửi kèm đã bị xoá.' : 'Muốn lấy lại thì vào Nhật ký.'}`,
    },
    fields: inFieldOrder(proposedValues(parsed)).map(([name, value]) => ({
      name, value, evidence: evidence[name] ?? null,
      label: parsed.kind === 'photo' && name === 'author' ? 'Credit ảnh' : fieldOf(name)!.label,
      current: isNew || parsed.kind === 'photo' || isEmptyValue(name, current?.[name]) ? null : valueText(name, current?.[name]),
    })),
  };
};
