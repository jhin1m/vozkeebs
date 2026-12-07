import sharp from 'sharp';
import {storeImage} from './image-store.ts';
import {MAX_IMAGE_BYTES} from './upload-limits.ts';
import {UserError} from './user-error.ts';

/** File vài trăm KB có thể bung ra hàng tỷ điểm ảnh. 64 triệu đủ cho ảnh 48 MP của điện thoại. */
const MAX_PIXELS = 64_000_000;
/** Phần form ngoài ảnh: chữ trong các ô và phần đầu của từng mảnh multipart. */
const FORM_BYTES = 256 * 1024;

/**
 * Đọc form và dừng ngay khi vượt giới hạn, thay vì để `request.formData()` nhận hết vào bộ nhớ.
 * `images` là số ảnh tối đa mà form này nhận.
 */
export const readForm = async (request: Request, {images = 0} = {}): Promise<FormData> => {
  const limit = FORM_BYTES + images * MAX_IMAGE_BYTES;
  const tooLarge = () => new UserError(images ? 'Ảnh quá nặng. Mỗi ảnh tối đa 15 MB.' : 'Nội dung gửi lên quá dài.', {status: 413});
  if (Number(request.headers.get('Content-Length')) > limit) throw tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Không huỷ stream khi vượt giới hạn: huỷ là đóng luôn kết nối, trình duyệt không nhận được câu báo lỗi.
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    size += part.value.byteLength;
    if (size > limit) throw tooLarge();
    chunks.push(part.value);
  }
  try {
    return await new Response(Buffer.concat(chunks), {headers: {'Content-Type': request.headers.get('Content-Type') ?? ''}}).formData();
  } catch {
    throw new UserError('Form gửi lên bị hỏng. Hãy tải lại trang rồi thử lại.');
  }
};

/** Bỏ phần nội dung chưa đọc của form bị từ chối sớm. Không ai đọc thì trình duyệt đang gửi dở phải chờ vài giây mới thấy câu báo lỗi. */
export const skipForm = async (request: Request, {images = 0} = {}) => {
  let left = FORM_BYTES + images * MAX_IMAGE_BYTES;
  const reader = request.body?.getReader();
  try {
    for (let part = await reader?.read(); part && !part.done && left > 0; part = await reader!.read()) left -= part.value.byteLength;
  } catch { /* Người gửi đã đóng kết nối. */ }
};

/** Các file trong một ô chọn ảnh. Trình duyệt gửi một file rỗng khi không chọn gì. */
export const filesIn = (form: FormData, name: string) => form.getAll(name).filter((entry): entry is File => entry instanceof File && entry.size > 0);

/** Nhận ra loại ảnh từ nội dung, để SVG, PDF hay định dạng lạ không bao giờ tới bộ giải mã. */
const imageType = (bytes: Buffer) => {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
};

const toWebp = async (bytes: Buffer) => {
  const open = () => sharp(bytes, {limitInputPixels: MAX_PIXELS, failOn: 'error'}).timeout({seconds: 30}).autoOrient();
  const fit = (size: number) => open().resize({width: size, height: size, fit: 'inside', withoutEnlargement: true});
  // sharp bỏ EXIF, GPS và mọi metadata khác khi không được yêu cầu giữ; autoOrient đã xoay ảnh theo EXIF trước đó.
  const large = await fit(1600).webp({quality: 82}).toBuffer({resolveWithObject: true});
  const small = await fit(600).webp({quality: 78}).toBuffer();
  return {large: large.data, small, width: large.info.width, height: large.info.height};
};

let queue: Promise<unknown> = Promise.resolve();
/** Mỗi lúc chỉ giải mã một ảnh, vì một ảnh lớn có thể cần vài trăm MB bộ nhớ. */
const oneAtATime = <T>(work: () => Promise<T>): Promise<T> => {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
};

/** Kiểm tra, thu nhỏ và lưu một ảnh người dùng gửi vào `dir`. File gốc không được lưu. */
export const saveUpload = async (file: File, dir: string) => {
  const label = file.name ? `Ảnh "${file.name.slice(0, 80)}"` : 'Ảnh';
  if (file.size > MAX_IMAGE_BYTES) throw new UserError(`${label} nặng hơn 15 MB.`, {status: 413});
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageType(bytes)) throw new UserError(`${label} không phải JPG, PNG hoặc WebP.`, {status: 415});
  const {large, small, width, height} = await oneAtATime(() => toWebp(bytes)).catch((error: Error) => {
    console.warn(`Không đọc được ảnh tải lên: ${error.message}`);
    throw new UserError(/pixel limit/.test(error.message) ? `${label} có kích thước quá lớn. Tối đa 64 triệu điểm ảnh.` : `${label} bị hỏng hoặc không đọc được.`, {status: 422});
  });
  return {...await storeImage(dir, large, small), width, height};
};
