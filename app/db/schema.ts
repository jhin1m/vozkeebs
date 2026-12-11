import {sql} from 'drizzle-orm';
import {type AnySQLiteColumn, check, index, integer, primaryKey, sqliteTable, text, uniqueIndex} from 'drizzle-orm/sqlite-core';
import {LAYOUTS} from '../lib/layouts.ts';
import {PROJECT_CATEGORIES, PROJECT_KINDS, PROJECT_STAGES} from '../lib/project-state.ts';
import type {Colorway} from '../lib/keycap-colors.ts';
import type {BoardVideo} from '../lib/videos.ts';

// Ngày lịch (GB, mốc giá) lưu `YYYY-MM-DD`; thời điểm (createdAt, reviewedAt) lưu ISO 8601 UTC. Tiền là USD, số nguyên.

const now = () => new Date().toISOString();
const createdAt = () => text('created_at').notNull().$defaultFn(now);
const updatedAt = () => text('updated_at').notNull().$defaultFn(now).$onUpdateFn(now);

export const boards = sqliteTable('boards', {
  id: integer().primaryKey(),
  slug: text().notNull().unique(),
  name: text().notNull(),
  maker: text().notNull(),
  layout: text({enum: LAYOUTS}).notNull(),
  mounting: text(),
  /** Chữ tự do, vì một phím hay có nhiều đợt: "2019 (R1) / 2021 (R2.1)". */
  shipYears: text('ship_years'),
  notes: text({mode: 'json'}).$type<string[]>().notNull().default([]),
  /** Bài giới thiệu ngắn, viết bằng Markdown. */
  intro: text().notNull().default(''),
  // Thông số là chữ tự do, vì mỗi đợt một khác: "7° (R1), 6.5° (R2)".
  typingAngle: text('typing_angle'),
  caseMaterial: text('case_material'),
  weight: text(),
  pcb: text(),
  plate: text(),
  videos: text({mode: 'json'}).$type<BoardVideo[]>().notNull().default([]),
  isRare: integer('is_rare', {mode: 'boolean'}).notNull().default(false),
  retailMin: integer('retail_min'),
  retailMax: integer('retail_max'),
  /** Giá chợ hiện tại. Đổi giá thì thêm một dòng `price_points` trong cùng transaction. */
  marketMin: integer('market_min'),
  marketMax: integer('market_max'),
  /** Topic gốc trên geekhack. Hai phím có thể chung một topic. */
  topicId: integer('topic_id'),
  isHidden: integer('is_hidden', {mode: 'boolean'}).notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  check('boards_retail_range', sql`(${t.retailMin} is null and ${t.retailMax} is null) or (${t.retailMin} is not null and ${t.retailMax} is not null and ${t.retailMin} <= ${t.retailMax})`),
  check('boards_market_range', sql`(${t.marketMin} is null and ${t.marketMax} is null) or (${t.marketMin} is not null and ${t.marketMax} is not null and ${t.marketMin} <= ${t.marketMax})`),
]);

export const PRICE_SOURCES = ['sheet', 'submission', 'admin'] as const;

/** Chỉ thêm dòng mới, không sửa dòng cũ. */
export const pricePoints = sqliteTable('price_points', {
  id: integer().primaryKey(),
  boardId: integer('board_id').notNull().references(() => boards.id, {onDelete: 'cascade'}),
  marketMin: integer('market_min').notNull(),
  marketMax: integer('market_max').notNull(),
  source: text({enum: PRICE_SOURCES}).notNull(),
  evidenceUrl: text('evidence_url'),
  observedOn: text('observed_on').notNull(),
  /** Số người gửi báo trước khi quy đổi, khi họ báo bằng VND. */
  originalAmount: integer('original_amount'),
  originalCurrency: text('original_currency', {enum: ['USD', 'VND']}),
  /** Số VND cho 1 USD đã dùng để quy đổi. */
  exchangeRate: integer('exchange_rate'),
  createdAt: createdAt(),
}, t => [
  index('price_points_board').on(t.boardId, t.observedOn),
  check('price_points_range', sql`${t.marketMin} <= ${t.marketMax}`),
]);

export const projects = sqliteTable('projects', {
  id: integer().primaryKey(),
  topicId: integer('topic_id').notNull().unique(),
  kind: text({enum: PROJECT_KINDS}).notNull(),
  category: text({enum: PROJECT_CATEGORIES}).notNull(),
  name: text().notNull(),
  author: text(),
  opensOn: text('opens_on'),
  closesOn: text('closes_on'),
  stage: text({enum: PROJECT_STAGES}).notNull().default('auto'),
  summary: text().notNull().default(''),
  /** Màu của bộ keycap theo ba nhóm phím, để thử trên layout. `null`: chưa có màu hoặc không phải keycap. */
  colorway: text({mode: 'json'}).$type<Colorway>(),
  isHidden: integer('is_hidden', {mode: 'boolean'}).notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const articles = sqliteTable('articles', {
  id: integer().primaryKey(),
  slug: text().notNull().unique(),
  title: text().notNull(),
  summary: text().notNull().default(''),
  body: text().notNull().default(''),
  coverImageId: integer('cover_image_id').references((): AnySQLiteColumn => images.id, {onDelete: 'set null'}),
  author: text().notNull(),
  status: text({enum: ['draft', 'published']}).notNull().default('draft'),
  publishedAt: text('published_at'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Ảnh đã duyệt. Tên file tính từ nội dung, nên hai dòng có thể dùng chung file: còn dòng nào trỏ tới thì chưa được xoá file. */
export const images = sqliteTable('images', {
  id: integer().primaryKey(),
  boardId: integer('board_id').references(() => boards.id, {onDelete: 'cascade'}),
  projectId: integer('project_id').references(() => projects.id, {onDelete: 'cascade'}),
  articleId: integer('article_id').references((): AnySQLiteColumn => articles.id, {onDelete: 'cascade'}),
  largeFile: text('large_file').notNull(),
  smallFile: text('small_file').notNull(),
  /** Kích thước bản lớn; bản nhỏ giữ nguyên tỷ lệ. */
  width: integer().notNull(),
  height: integer().notNull(),
  author: text(),
  sourceUrl: text('source_url'),
  /** Phím và IC/GB lấy ảnh có vị trí nhỏ nhất làm ảnh bìa. */
  position: integer().notNull().default(0),
  createdAt: createdAt(),
}, t => [
  check('images_one_owner', sql`(${t.boardId} is not null) + (${t.projectId} is not null) + (${t.articleId} is not null) = 1`),
  uniqueIndex('images_board_file').on(t.boardId, t.largeFile),
  uniqueIndex('images_project_file').on(t.projectId, t.largeFile),
  uniqueIndex('images_article_file').on(t.articleId, t.largeFile),
]);

/** `profile`: bài giới thiệu, thông số và video của một phím, nạp từ `content/phim`. */
export const REVIEW_KINDS = ['crawl', 'photo', 'price', 'sheet', 'profile', 'colorway'] as const;
/** `superseded`: có đề xuất mới hơn cho cùng mục trước khi ai kịp duyệt. */
export const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'superseded'] as const;

export const reviewItems = sqliteTable('review_items', {
  id: integer().primaryKey(),
  kind: text({enum: REVIEW_KINDS}).notNull(),
  status: text({enum: REVIEW_STATUSES}).notNull().default('pending'),
  /** Mục đang có mà đề xuất này muốn đổi; để trống khi đề xuất tạo mục mới. */
  boardId: integer('board_id').references(() => boards.id, {onDelete: 'cascade'}),
  projectId: integer('project_id').references(() => projects.id, {onDelete: 'cascade'}),
  proposal: text({mode: 'json'}).$type<unknown>().notNull(),
  /** Điều admin cần để ý, ví dụ ngày lệch nhau hoặc giá lệch xa. */
  flags: text({mode: 'json'}).$type<string[]>().notNull().default([]),
  /** Chuỗi nhận ra cùng một đối tượng qua các lần nhập, ví dụ `sheet:60-unikorn`. */
  subject: text(),
  /** Mã băm của đề xuất, để nhập lại cùng dữ liệu không tạo mục trùng. */
  fingerprint: text(),
  reviewedBy: text('reviewed_by'),
  reviewedAt: text('reviewed_at'),
  createdAt: createdAt(),
}, t => [
  index('review_items_queue').on(t.status, t.kind, t.createdAt),
  index('review_items_subject').on(t.subject, t.fingerprint),
  uniqueIndex('review_items_one_pending').on(t.subject).where(sql`${t.status} = 'pending'`),
]);

export const auditLog = sqliteTable('audit_log', {
  id: integer().primaryKey(),
  actor: text().notNull(),
  action: text().notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id').notNull(),
  /** Chỉ những trường bị đổi, giá trị trước và sau. Có `before` là khôi phục được; mục mới tạo có `before` là đang ẩn. */
  before: text({mode: 'json'}).$type<Record<string, unknown>>(),
  after: text({mode: 'json'}).$type<Record<string, unknown>>(),
  createdAt: createdAt(),
}, t => [index('audit_log_entity').on(t.entityType, t.entityId)]);

/** Một dòng duy nhất, có từ lần đầu admin lưu. */
export const settings = sqliteTable('settings', {
  id: integer().primaryKey(),
  /** Số VND cho 1 USD. Chưa có thì form không nhận báo giá bằng VND. */
  vndPerUsd: integer('vnd_per_usd'),
  updatedAt: updatedAt(),
}, t => [check('settings_one_row', sql`${t.id} = 1`)]);

/** Đếm số lần gửi form theo địa chỉ mạng và ngày. Địa chỉ chỉ lưu dạng băm có khoá, xoá sau 7 ngày. */
export const submissionCounts = sqliteTable('submission_counts', {
  day: text().notNull(),
  networkHash: text('network_hash').notNull(),
  count: integer().notNull(),
}, t => [primaryKey({columns: [t.day, t.networkHash]})]);
