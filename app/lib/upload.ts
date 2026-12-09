import sharp, {type Metadata} from 'sharp';
import {storeImage} from './image-store.ts';
import {MAX_IMAGE_BYTES, MAX_UPLOAD_BYTES, megabytes} from './upload-limits.ts';
import {UserError} from './user-error.ts';

// Mỗi ảnh chỉ mở một lần nên cache của libvips không giúp gì, mà lại giữ bộ giải mã của nhiều ảnh trước: với JPEG progressive 48 MP là 160 MB mỗi ảnh.
sharp.cache(false);

/** File vài trăm KB có thể bung ra hàng tỷ điểm ảnh. 64 triệu đủ cho ảnh 48 MP của điện thoại. */
const MAX_PIXELS = 64_000_000;
/** Cùng số điểm ảnh, PNG 16 bit có nền trong nặng gấp gần ba lần ảnh thường khi bung ra, nên phải chặn cả theo byte. */
const MAX_DECODED_BYTES = MAX_PIXELS * 3;
/** Phần form ngoài ảnh: chữ trong các ô và phần đầu của từng mảnh multipart. */
const FORM_BYTES = 256 * 1024;
/** Form dài nhất của web có chưa tới 30 ô. */
const MAX_PARTS = 100;
const MAX_PART_HEADER = 4096;

interface Limits { images?: number }
export interface Upload { name: string; bytes: Buffer }
/** Ảnh để riêng, trỏ thẳng vào nội dung đã nhận: `File` trong `FormData` luôn là một bản chép nữa. */
export class SentForm extends FormData {
  readonly uploads: (Upload & {field: string})[] = [];
}

const broken = () => new UserError('Form gửi lên bị hỏng. Hãy tải lại trang rồi thử lại.');
const tooLong = () => new UserError('Nội dung gửi lên quá dài.', {status: 413});

/**
 * `formData()` có sẵn không giới hạn số ô, độ dài tên file hay ô chữ, nên 95 MB viết khéo làm app tốn hàng GB.
 * Hàm này chỉ cần hiểu đúng dạng trình duyệt gửi.
 */
const readMultipart = (body: Buffer, boundary: string) => {
  const form = new SentForm();
  const line = Buffer.from(`\r\n--${boundary}`);
  if (!body.subarray(0, line.length - 2).equals(line.subarray(2))) throw broken();
  let at = line.length - 2;
  let textBytes = 0;
  for (let parts = 0; body.toString('latin1', at, at + 2) !== '--'; parts++) {
    if (parts === MAX_PARTS) throw tooLong();
    const header = body.subarray(at, at + MAX_PART_HEADER);
    const headerEnd = header.indexOf('\r\n\r\n');
    const start = at + headerEnd + 4;
    const end = body.indexOf(line, start);
    const [, field, file] = /^\r\ncontent-disposition: form-data; name="([^"]*)"(?:; filename="([^"]*)")?/i.exec(header.toString('utf8', 0, Math.max(0, headerEnd))) ?? [];
    if (field === undefined || end === -1) throw broken();
    const content = body.subarray(start, end);
    if (file === undefined) {
      textBytes += content.length;
      if (textBytes > FORM_BYTES) throw tooLong();
      form.append(field, content.toString('utf8'));
    } else if (content.length) {
      // Trình duyệt gửi một file rỗng khi không chọn gì.
      form.uploads.push({field, name: file, bytes: content});
    }
    at = end + line.length;
  }
  return form;
};

/** Số byte tối đa của một form nhận `images` ảnh. */
const bodyLimit = (images: number) => FORM_BYTES + Math.min(images * MAX_IMAGE_BYTES, MAX_UPLOAD_BYTES);

/** 0 khi người gửi không khai trước. */
const declaredSize = (request: Request) => Number(request.headers.get('Content-Length')) || 0;

/**
 * Đọc form và dừng ngay khi vượt giới hạn. `images` là số ảnh tối đa mà form này nhận.
 * `onLarge` chạy trước khi nhận quá phần dành cho chữ; ném lỗi ở đó là ngừng nhận.
 */
export const readForm = async (request: Request, {images = 0}: Limits = {}, onLarge = () => {}): Promise<SentForm> => {
  const type = request.headers.get('Content-Type') ?? '';
  const boundary = /^multipart\/form-data;\s*boundary="?([^\s";]{1,70})"?$/i.exec(type)?.[1];
  const limit = bodyLimit(boundary ? images : 0);
  const tooLarge = () => (boundary && images
    ? new UserError(`Ảnh quá nặng. Mỗi ảnh tối đa ${megabytes(MAX_IMAGE_BYTES)} MB, cả lần gửi tối đa ${megabytes(MAX_UPLOAD_BYTES)} MB.`, {status: 413})
    : tooLong());
  const declared = declaredSize(request);
  if (declared > limit) throw tooLarge();
  if (declared > FORM_BYTES) onLarge();
  // Một vùng nhớ cho cả form, thay vì gom từng khúc rồi chép lại. Hệ điều hành chỉ cấp phần đã ghi tới.
  const body = Buffer.allocUnsafeSlow(declared || limit);
  let size = 0;
  // Không huỷ stream khi vượt giới hạn: huỷ là đóng luôn kết nối, trình duyệt không nhận được câu báo lỗi.
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    const next = size + part.value.byteLength;
    if (next > body.length) throw tooLarge();
    if (!declared && size <= FORM_BYTES && next > FORM_BYTES) onLarge();
    body.set(part.value, size);
    size = next;
  }
  const sent = body.subarray(0, size);
  if (boundary) return readMultipart(sent, boundary);
  if (!/^application\/x-www-form-urlencoded\b/i.test(type)) throw broken();
  const form = new SentForm();
  for (const [name, value] of new URLSearchParams(sent.toString('utf8'))) form.append(name, value);
  return form;
};

/**
 * Mỗi lúc chỉ nhận một form có ảnh, kể cả form của admin: tới 95 MB nằm trong bộ nhớ từ lúc nhận tới lúc lưu xong,
 * và nhận hai form 75 MB cùng lúc đã đo được là chạm mức 1 GB của container.
 */
let hasPhotoForm = false;
const assertFree = () => {
  if (hasPhotoForm) throw new UserError('Web đang nhận ảnh của người khác. Chờ một phút rồi gửi lại nhé.', {status: 503});
};
/** Báo bận trước khi nhận nội dung. Form chỉ có chữ không bị chặn. */
export const assertRoom = (request: Request) => { if (declaredSize(request) > FORM_BYTES) assertFree(); };

/** Đọc form rồi chạy `work`. Form có ảnh giữ chỗ tới khi `work` xong. */
export const withForm = async <T>(request: Request, limits: Limits, work: (form: SentForm) => Promise<T> | T): Promise<T> => {
  let isHolding = false;
  const hold = () => {
    assertFree();
    isHolding = hasPhotoForm = true;
  };
  try {
    return await work(await readForm(request, limits, hold));
  } finally {
    if (isHolding) hasPhotoForm = false;
  }
};

/** Bỏ phần nội dung chưa đọc của form bị từ chối sớm. Không ai đọc thì trình duyệt đang gửi dở phải chờ vài giây mới thấy câu báo lỗi. */
export const skipForm = async (request: Request, {images = 0}: Limits = {}) => {
  let left = bodyLimit(images);
  const reader = request.body?.getReader();
  try {
    for (let part = await reader?.read(); part && !part.done && left > 0; part = await reader!.read()) left -= part.value.byteLength;
  } catch { /* Người gửi đã đóng kết nối. */ }
};

/** Các file trong một ô chọn ảnh. */
export const filesIn = (form: SentForm, field: string): Upload[] => form.uploads.filter(upload => upload.field === field);

/** Nhận ra loại ảnh từ nội dung, để SVG, PDF hay định dạng lạ không bao giờ tới bộ giải mã. */
const imageType = (bytes: Buffer) => {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
};

/** Bộ nhớ cần khi ảnh phải bung hết một lần. JPEG progressive giữ hệ số 2 byte cho mỗi mẫu, và 4:2:0 chỉ có nửa số mẫu của ảnh RGB. */
const decodedBytes = ({width, height, channels, depth, format, isProgressive, chromaSubsampling}: Metadata) => {
  const isJpeg = format === 'jpeg';
  return width * height * (isJpeg && chromaSubsampling === '4:2:0' ? 1.5 : channels) * (depth === 'uchar' && !(isJpeg && isProgressive) ? 1 : 2);
};

const toWebp = async (bytes: Buffer) => {
  const image = sharp(bytes, {limitInputPixels: MAX_PIXELS, failOn: 'error'}).timeout({seconds: 30});
  if (decodedBytes(await image.metadata()) > MAX_DECODED_BYTES) throw new Error('too many decoded bytes');
  const fit = (size: number) => ({width: size, height: size, fit: 'inside', withoutEnlargement: true}) as const;
  // Chỉ giải mã ảnh gốc một lần, vì đó là lúc tốn bộ nhớ nhất.
  // sharp bỏ EXIF, GPS và mọi metadata khác khi không được yêu cầu giữ; autoOrient đã xoay ảnh theo EXIF trước đó.
  const {data, info: {width, height, channels}} = await image.autoOrient().resize(fit(1600)).raw().toBuffer({resolveWithObject: true});
  const shrunk = () => sharp(data, {raw: {width, height, channels}});
  return {large: await shrunk().webp({quality: 82}).toBuffer(), small: await shrunk().resize(fit(600)).webp({quality: 78}).toBuffer(), width, height};
};

let queue: Promise<unknown> = Promise.resolve();
/** Mỗi lúc chỉ giải mã một ảnh, vì một ảnh lớn có thể cần vài trăm MB bộ nhớ. */
const oneAtATime = <T>(work: () => Promise<T>): Promise<T> => {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
};

/** Kiểm tra, thu nhỏ và lưu một ảnh người dùng gửi vào `dir`. File gốc không được lưu. */
export const saveUpload = async ({name, bytes}: Upload, dir: string) => {
  const label = name ? `Ảnh "${name.slice(0, 80)}"` : 'Ảnh';
  if (bytes.length > MAX_IMAGE_BYTES) throw new UserError(`${label} nặng hơn ${megabytes(MAX_IMAGE_BYTES)} MB.`, {status: 413});
  if (!imageType(bytes)) throw new UserError(`${label} không phải JPG, PNG hoặc WebP.`, {status: 415});
  const {large, small, width, height} = await oneAtATime(() => toWebp(bytes)).catch((error: Error) => {
    console.warn(`Không đọc được ảnh tải lên: ${error.message}`);
    const reason = /pixel limit/.test(error.message) ? 'có kích thước quá lớn. Tối đa 64 triệu điểm ảnh.'
      : /decoded bytes/.test(error.message) ? 'quá nặng khi mở ra. Bạn lưu lại thành JPG rồi gửi nhé.' : 'bị hỏng hoặc không đọc được.';
    throw new UserError(`${label} ${reason}`, {status: 422});
  });
  return {...await storeImage(dir, large, small), width, height};
};
