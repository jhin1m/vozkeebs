import {and, eq} from 'drizzle-orm';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {z} from 'zod';
import type {Db} from '../db/client.ts';
import {boards} from '../db/schema.ts';
import {hasTrustedOrigin} from './access.ts';
import {clientNetwork} from './client-address.ts';
import {readExchangeRate} from './exchange-rate.ts';
import {TURNSTILE_PARAM} from './links.ts';
import {pendingImagesDir} from './paths.ts';
import {type PriceRange, rangeText, toRange} from './price.ts';
import type {PendingPhoto, PhotoProposal, PriceProposal} from './proposals.ts';
import {countSubmission, DAILY_LIMIT, ipHashKey} from './rate-limit.ts';
import {check, pricePointSchema, webUrl} from './records.ts';
import {enqueueReview, removeUnheldFiles} from './review.ts';
import {turnstileKeys, verifyTurnstile} from './turnstile.ts';
import {filesIn, saveUpload, type SentForm} from './upload.ts';
import {MAX_PHOTOS} from './upload-limits.ts';
import {UserError} from './user-error.ts';

type Env = Record<string, string | undefined>;
type Board = typeof boards.$inferSelect;

const CHECK_FIELDS = 'Chưa gửi. Xem lại các ô báo lỗi.';

/** `null` khi production chưa đủ cấu hình: trang vẫn mở nhưng không nhận gì. */
export const submissionKeys = (env: Env = process.env) => {
  const turnstile = turnstileKeys(env);
  const ipKey = ipHashKey(env);
  const problems = [
    !turnstile && 'TURNSTILE_SITE_KEY hoặc TURNSTILE_SECRET_KEY thiếu, hoặc là key thử',
    !ipKey && 'IP_HASH_KEY thiếu hoặc ngắn hơn 32 ký tự',
    env.NODE_ENV === 'production' && !env.SITE_URL && 'thiếu SITE_URL',
  ].filter(Boolean);
  if (turnstile && ipKey && !problems.length) return {...turnstile, ipKey};
  console.error(`Form gửi ảnh và báo giá đang đóng: ${problems.join('; ')}.`);
  return null;
};

/**
 * Chặn trước khi đọc nội dung form, nên không ai bắt được app nhận hàng chục MB hay giải mã ảnh mà chưa qua Turnstile.
 * Vì vậy token nằm trong URL chứ không nằm trong form. Lần gửi bị Turnstile từ chối cũng tính vào giới hạn trong ngày.
 */
export const admitSubmission = async (db: Db, request: Request, socketAddress: string, env: Env = process.env) => {
  if (!hasTrustedOrigin(request, env)) throw new UserError('Form phải được gửi từ trang này. Tải lại trang rồi thử lại.', {status: 403});
  const keys = submissionKeys(env);
  if (!keys) throw new UserError('Web đang tạm ngừng nhận ảnh và báo giá.', {status: 503});
  const token = new URL(request.url).searchParams.get(TURNSTILE_PARAM);
  // Cloudflare ghi token dài tối đa 2048 ký tự.
  if (!token || token.length > 2048) throw new UserError('Thiếu phần kiểm tra chống spam. Tải lại trang rồi thử lại.', {status: 403});
  if (!countSubmission(db, clientNetwork(request.headers, socketAddress, env), keys.ipKey)) {
    throw new UserError(`Mạng bạn đang dùng đã gửi đủ ${DAILY_LIMIT} lần hôm nay. Mai bạn gửi tiếp nhé.`, {status: 429});
  }
  await verifyTurnstile(token, keys.secretKey);
};

/** Ký tự điều khiển và ký tự đảo chiều chữ làm tên hiện ra khác với tên thật. */
const visible = (text: string) => text.replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ');

const shortText = z.string().transform(visible).pipe(z.string().trim().max(80, 'Tối đa 80 ký tự'));
const photoForm = z.object({
  author: shortText.nullable().transform(author => author || null),
  allowed: z.literal('on', {error: 'Cần xác nhận trước khi gửi'}),
});
const newBoardName = shortText.pipe(z.string().min(1, 'Điền tên phím'));
const priceForm = z.object({
  amount: z.string({error: 'Điền số tiền'}).regex(/^[1-9]\d{0,11}$/, 'Điền số tiền, chỉ gồm chữ số').transform(Number),
  currency: z.enum(['USD', 'VND'], {error: 'Chọn USD hoặc VND'}),
  observedOn: pricePointSchema.shape.observedOn,
  // Viết lại theo chuẩn, để tên miền giả chữ Latin hiện thành xn--. Tên đăng nhập đứng trước tên miền cũng là cách giả link.
  evidenceUrl: webUrl.refine(url => !URL.parse(url)?.username && !URL.parse(url)?.password, 'Link không được kèm tên đăng nhập')
    .transform(url => new URL(url).href).pipe(webUrl).nullable(),
});

/** Ngoài khoảng giá đang có quá 1,5 lần thì nhắc admin xem kỹ. */
const FAR = 1.5;
export const priceFlags = (amount: number, {market, retail}: {market: PriceRange | null; retail: PriceRange | null}): string[] => {
  const known = market ?? retail;
  if (!known) return ['Phím chưa có giá nào để so'];
  const [min, max] = known;
  const isLow = amount * FAR < min;
  if (!isLow && amount <= max * FAR) return [];
  return [`${isLow ? 'Thấp' : 'Cao'} hơn hẳn ${market ? 'giá chợ' : 'retail'} lúc gửi (${rangeText(known)})`];
};

const toUsd = (db: Db, amount: number, currency: 'USD' | 'VND') => {
  if (currency === 'USD') return {usd: amount, original: {}};
  const rate = readExchangeRate(db);
  if (!rate) throw new UserError(CHECK_FIELDS, {fields: {currency: 'Web chưa có tỷ giá nên chưa nhận VND. Bạn gửi giá bằng USD nhé.'}});
  return {usd: Math.round(amount / rate.vndPerUsd), original: {originalAmount: amount, originalCurrency: currency, exchangeRate: rate.vndPerUsd}};
};

/** Phím đã có trên web, hoặc tên người gửi tự gõ cho phím chưa có. */
type Target = {board: Board; boardName: null} | {board: null; boardName: string};

/** Mỗi lần gửi là một mục riêng, nên đề xuất của người này không thay đề xuất của người khác cho cùng phím. */
const enqueue = (db: Db, kind: 'photo' | 'price', {board, boardName}: Target, proposal: PhotoProposal | PriceProposal, flags: string[] = []) =>
  enqueueReview(db, {
    kind, boardId: board?.id ?? null, subject: `${kind}:${board?.slug ?? 'new'}:${randomBytes(6).toString('hex')}`, proposal: {...proposal, boardName}, flags,
  });

const receivePrice = (db: Db, target: Target, form: FormData) => {
  const {amount, currency, observedOn, evidenceUrl} = check(priceForm, {
    amount: form.get('amount'), currency: form.get('currency'), observedOn: form.get('observedOn'), evidenceUrl: form.get('evidenceUrl') || null,
  }, CHECK_FIELDS);
  const {usd, original} = toUsd(db, amount, currency);
  if (usd < 1) throw new UserError(CHECK_FIELDS, {fields: {amount: 'Số tiền quá nhỏ. Ghi đủ số 0, ví dụ 12.000.000'}});
  if (usd > 1_000_000) throw new UserError(CHECK_FIELDS, {fields: {amount: 'Số tiền quá lớn'}});
  const {board} = target;
  const known = {market: board && toRange(board.marketMin, board.marketMax), retail: board && toRange(board.retailMin, board.retailMax)};
  enqueue(db, 'price', target, {marketMin: usd, marketMax: usd, observedOn, evidenceUrl, ...original}, priceFlags(usd, known));
};

const receivePhotos = async (db: Db, target: Target, form: SentForm, dir: string) => {
  const {author} = check(photoForm, {author: form.get('author'), allowed: form.get('allowed')}, CHECK_FIELDS);
  const files = filesIn(form, 'photos');
  if (!files.length) throw new UserError(CHECK_FIELDS, {fields: {photos: 'Chọn ít nhất một ảnh'}});
  if (files.length > MAX_PHOTOS) throw new UserError(CHECK_FIELDS, {fields: {photos: `Tối đa ${MAX_PHOTOS} ảnh mỗi lần`}});
  const photos = new Map<string, PendingPhoto>();
  const names = () => [...photos.values()].flatMap(photo => [photo.largeFile, photo.smallFile]);
  try {
    for (const file of files) {
      const photo = await saveUpload(file, dir);
      photos.set(photo.largeFile, photo);
    }
    // Người khác vừa gửi cùng ảnh và bị bỏ qua thì file chung có thể đã bị xoá. Từ đây tới lúc tạo mục không có await, nên không ai chen vào xoá được.
    if (names().some(file => !existsSync(join(dir, file)))) throw new UserError('Chưa lưu được ảnh. Bạn gửi lại giúp nhé.', {status: 409});
    enqueue(db, 'photo', target, {photos: [...photos.values()], author});
  } catch (error) {
    removeUnheldFiles(db, names(), dir);
    if (error instanceof UserError && !Object.keys(error.fields).length) throw new UserError(CHECK_FIELDS, {status: error.status, fields: {photos: error.message}});
    throw error;
  }
};

/** `board` là đường dẫn của phím chọn trong danh sách; `newBoard` là tên gõ tay khi phím chưa có. */
const readTarget = (db: Db, form: SentForm): Target => {
  const name = form.get('newBoard');
  if (typeof name === 'string') return {board: null, boardName: check(z.object({board: newBoardName}), {board: name}, CHECK_FIELDS).board};
  const slug = form.get('board');
  const board = typeof slug === 'string' && db.select().from(boards).where(and(eq(boards.slug, slug), eq(boards.isHidden, false))).get();
  if (!board) throw new UserError(CHECK_FIELDS, {fields: {board: 'Chọn một phím trong danh sách, hoặc gõ tên phím mới'}});
  return {board, boardName: null};
};

/** Kiểm tra nội dung form rồi đưa vào hàng chờ. Chỉ gọi sau `admitSubmission`. */
export const receiveSubmission = async (db: Db, form: SentForm, dir = pendingImagesDir) => {
  const target = readTarget(db, form);
  const kind = form.get('kind');
  if (kind === 'photo') await receivePhotos(db, target, form, dir);
  else if (kind === 'price') receivePrice(db, target, form);
  else throw new UserError('Không rõ bạn muốn gửi ảnh hay báo giá.');
};
