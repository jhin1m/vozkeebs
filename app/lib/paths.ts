import {join, resolve} from 'node:path';

/** Mọi thứ app ghi lúc chạy nằm trong DATA_DIR, nên sao lưu chỉ cần một thư mục. */
export const dataDir = resolve(process.env.DATA_DIR ?? 'data');
export const dbFile = join(dataDir, 'vozkeebs.sqlite');
/** Chỉ chứa ảnh đã duyệt: cả thư mục này được phục vụ công khai. */
export const imagesDir = join(dataDir, 'images');
/** Ảnh chờ duyệt, chỉ admin xem được qua /admin/anh. */
export const pendingImagesDir = join(dataDir, 'pending-images');
/** Nơi crawler để mục mới và file trạng thái. Khi chạy cùng máy, trỏ biến này vào `data/outbox` của crawler. */
export const outboxDir = resolve(process.env.OUTBOX_DIR ?? join(dataDir, 'outbox'));
/** Sổ ghi mục outbox nào đã xử lý. Nằm ngoài outbox vì crawler ghi được ở đó: nó đặt sẵn một symlink là app ghi đè file khác. */
export const outboxDoneDir = join(dataDir, 'outbox-done');

/** Ảnh của bài viết, cả nháp lẫn đã đăng. Chỉ ảnh của bài đã đăng mới ra ngoài, nên không để chung với `imagesDir`. */
export const articleImagesDir = join(dataDir, 'article-images');

/** Để ngoài `dataDir`, nên xoá nhầm hay hỏng `dataDir` thì bản sao lưu vẫn còn. */
export const backupDir = resolve(process.env.BACKUP_DIR ?? 'backups');

/** `siteDir` là symlink trỏ vào một bản trong `<siteDir>-releases/`, nên hai đường dẫn phải nằm cùng ổ. */
export const siteDir = resolve(process.env.SITE_DIR ?? 'site');
export const clientDir = resolve('build/client');
export const serverBuildFile = resolve('build/server/index.js');
