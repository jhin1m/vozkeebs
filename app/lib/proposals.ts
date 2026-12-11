import {z} from 'zod';
import type {REVIEW_KINDS} from '../db/schema.ts';
import {calendarDate, profileSchema, projectSchema, sheetBoardSchema, topicNumber, webUrl} from './records.ts';
import {MAX_PHOTOS} from './upload-limits.ts';

// Hình dạng của `review_items.proposal` theo từng loại. Nơi tạo đề xuất và nơi duyệt cùng dùng các schema này.

/** Ảnh đã nằm trong thư mục chờ duyệt, đặt tên bằng `storeImage`. */
export const pendingPhotoSchema = z.strictObject({
  largeFile: z.string().regex(/^[0-9a-f]{20}-lg\.webp$/),
  smallFile: z.string().regex(/^[0-9a-f]{20}-sm\.webp$/),
  width: z.int().positive(),
  height: z.int().positive(),
});
export type PendingPhoto = z.infer<typeof pendingPhotoSchema>;

const sheetBoard = sheetBoardSchema.extend({slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Chỉ dùng chữ thường không dấu, số và dấu gạch')});
/** Những gì admin điền để tạo phím từ ảnh hoặc giá người xem gửi cho một phím chưa có trên web. Phần còn lại sửa sau ở trang phím. */
export const newBoardSchema = sheetBoard.pick({slug: true, name: true, maker: true, layout: true});
/** Tên phím người gửi tự gõ vì không có trong danh sách; khi đó `review_items.board_id` là `null`. */
const boardName = z.string().trim().min(1).max(80).nullable().default(null);
export const sheetProposalSchema = z.discriminatedUnion('change', [
  z.strictObject({change: z.literal('new'), board: sheetBoard}),
  z.strictObject({change: z.literal('update'), slug: z.string(), fields: sheetBoard.omit({slug: true}).partial()}),
  z.strictObject({change: z.literal('missing'), slug: z.string()}),
]);

/** Màu keycap đi riêng qua đề xuất `colorway`, vì admin phải chọn nhóm và kiểm từng mã. */
export const crawledFields = projectSchema.omit({stage: true, isHidden: true, colorway: true});
const crawlContext = {
  topicId: topicNumber,
  /** Ảnh để admin chọn một tấm làm bìa, theo thứ tự trong bài. */
  photos: z.array(pendingPhotoSchema).max(MAX_PHOTOS).default([]),
  /** Câu gốc trong topic chứng minh cho từng trường, hiện cạnh ô để admin đối chiếu. */
  evidence: z.partialRecord(crawledFields.keyof(), z.string().max(1000)).default({}),
  /** Thông tin chưa có cột riêng, chỉ để admin đọc lúc duyệt. */
  price: z.string().max(500).nullable().default(null),
  vendors: z.array(z.strictObject({name: z.string().max(120), url: webUrl.nullable()})).max(30).default([]),
};
/**
 * Đề xuất của crawler. `new`: topic chưa có trên web; trường nào không đọc được thì để `null`, admin điền lúc duyệt.
 * `update`: topic đã có; `fields` chỉ chứa trường muốn đổi, `null` nghĩa là đề nghị xoá giá trị.
 */
export const crawlProposalSchema = z.discriminatedUnion('change', [
  z.strictObject({
    change: z.literal('new'),
    ...crawlContext,
    fields: crawledFields.extend({kind: crawledFields.shape.kind.nullable(), category: crawledFields.shape.category.nullable()}),
  }),
  z.strictObject({change: z.literal('update'), ...crawlContext, fields: crawledFields.partial()}),
]);
export type CrawlProposal = z.input<typeof crawlProposalSchema>;

/** Ảnh người ngoài gửi cho một phím; `review_items.board_id` cho biết phím nào, hoặc `boardName` khi phím chưa có. */
export const photoProposalSchema = z.strictObject({
  photos: z.array(pendingPhotoSchema).min(1).max(MAX_PHOTOS),
  author: z.string().trim().min(1).max(80).nullable(),
  boardName,
});
export type PhotoProposal = z.input<typeof photoProposalSchema>;

/**
 * Báo giá cho một phím; `review_items.board_id` cho biết phím nào, hoặc `boardName` khi phím chưa có.
 * Giá đã quy ra USD, số gốc giữ lại khi người gửi báo bằng VND.
 */
export const priceProposalSchema = z.strictObject({
  boardName,
  marketMin: z.int().min(0),
  marketMax: z.int().min(0),
  observedOn: calendarDate,
  evidenceUrl: webUrl.nullable(),
  originalAmount: z.int().positive().nullable().default(null),
  originalCurrency: z.enum(['USD', 'VND']).nullable().default(null),
  /** Số VND cho 1 USD lúc quy đổi. */
  exchangeRate: z.int().positive().nullable().default(null),
});
export type PriceProposal = z.input<typeof priceProposalSchema>;

/** Bài giới thiệu, thông số và video viết sẵn cho một phím; `review_items.board_id` cho biết phím nào. */
export const profileProposalSchema = z.strictObject({
  fields: profileSchema.partial(),
  /** Trang nói tới từng thông số, để admin đối chiếu. Nguồn của bài giới thiệu nằm ngay trong bài. */
  sources: z.partialRecord(profileSchema.keyof(), webUrl).default({}),
});
export type ProfileProposal = z.input<typeof profileProposalSchema>;

const colorCode = z.string().trim().min(1).max(80).nullable();
/** Một dòng bảng màu trong bài GB keycap, chép nguyên văn: mã có thể là GMK, RAL, Pantone hay chữ thường như "white". */
export const colorRowSchema = z.strictObject({
  group: z.string().trim().min(1).max(80),
  base: colorCode,
  legend: colorCode,
  /** Câu gốc chứa các mã, để admin đối chiếu. */
  quote: z.string().max(400),
});
export type ColorRowProposal = z.output<typeof colorRowSchema>;
export const MAX_COLOR_ROWS = 12;
/** Bảng màu crawler đọc được trong bài GB keycap. Duyệt xong thì ghi `projects.colorway` của topic đó. */
export const colorwayProposalSchema = z.strictObject({topicId: topicNumber, rows: z.array(colorRowSchema).min(1).max(MAX_COLOR_ROWS)});
export type ColorwayProposal = z.input<typeof colorwayProposalSchema>;

export type ReviewKind = (typeof REVIEW_KINDS)[number];
const tagged = <K extends ReviewKind, T extends z.ZodType>(kind: K, proposal: T) => z.object({kind: z.literal(kind), proposal});
const anyProposal = z.discriminatedUnion('kind', [
  tagged('sheet', sheetProposalSchema), tagged('crawl', crawlProposalSchema), tagged('photo', photoProposalSchema), tagged('price', priceProposalSchema),
  tagged('profile', profileProposalSchema), tagged('colorway', colorwayProposalSchema),
]);
export type ParsedProposal = z.output<typeof anyProposal>;

/** `null` khi đề xuất không đúng schema: mục đó chỉ còn cách bỏ qua. */
export const parseProposal = (item: {kind: ReviewKind; proposal: unknown}): ParsedProposal | null => anyProposal.safeParse(item).data ?? null;

/** Ảnh chờ duyệt mà một đề xuất đang giữ. */
export const pendingFiles = (item: {kind: ReviewKind; proposal: unknown}): string[] => {
  const parsed = parseProposal(item);
  return parsed?.kind === 'crawl' || parsed?.kind === 'photo' ? parsed.proposal.photos.flatMap(p => [p.largeFile, p.smallFile]) : [];
};
