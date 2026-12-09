// Tách khỏi upload.ts để form trong trình duyệt dùng chung số mà không kéo theo sharp.
export const MAX_PHOTOS = 10;
export const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
/** Tổng ảnh của một lần gửi. Cloudflare chặn mọi request trên 100 MB, nên form công khai thu nhỏ ảnh trước khi gửi. */
export const MAX_UPLOAD_BYTES = 95 * 1024 * 1024;
export const megabytes = (bytes: number) => Math.round(bytes / 1024 / 1024);
