// Chỉ chạy trong trình duyệt: thu nhỏ ảnh trước khi gửi, để 10 ảnh điện thoại vẫn dưới giới hạn 100 MB của Cloudflare.

/** Web chỉ giữ bản 1600px, nên 2400px vẫn dư chỗ cho server tự thu nhỏ. */
const LONG_EDGE = 2400;
/** Ảnh nhẹ hơn mức này thì gửi nguyên, khỏi tốn công giải mã. */
const LIGHT_BYTES = 2 * 1024 * 1024;
const QUALITY = 0.9;

const toJpeg = (canvas: HTMLCanvasElement) => new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY));

/**
 * Ảnh đã thu nhỏ thành JPEG, hoặc chính ảnh gốc khi nó đủ nhẹ, khi bản mới không nhẹ hơn hay trình duyệt không đọc được.
 * Ảnh hỏng thì cứ gửi lên để server báo lỗi đúng tên ảnh. `createImageBitmap` đã xoay ảnh theo EXIF, và bản mới không còn EXIF nào.
 */
export const shrinkPhoto = async (file: File): Promise<File> => {
  if (file.size <= LIGHT_BYTES) return file;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    // JPEG không có nền trong suốt; không tô thì phần trong suốt của PNG thành màu đen.
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await toJpeg(canvas);
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', {type: 'image/jpeg', lastModified: file.lastModified});
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
};
