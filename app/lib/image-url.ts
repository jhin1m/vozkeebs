export const IMAGE_BASE = '/anh';
export const imageUrl = (file: string) => `${IMAGE_BASE}/${file}`;
/** Ảnh trong trang quản trị, gồm cả ảnh chờ duyệt và ảnh chưa có ở bản tĩnh. */
export const adminImageUrl = (file: string) => `/admin/anh/${file}`;
