import {createHash, randomUUID} from 'node:crypto';
import {copyFileSync, existsSync, mkdirSync, renameSync} from 'node:fs';
import {mkdir, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const writeOnce = async (dir: string, file: string, data: Buffer) => {
  if (existsSync(join(dir, file))) return;
  // Tên riêng cho từng lần ghi, vì hai người có thể gửi cùng một ảnh cùng lúc.
  const partial = join(dir, `.${file}.${randomUUID()}`);
  await writeFile(partial, data);
  await rename(partial, join(dir, file));
};

/** Tên file tính từ nội dung bản lớn, nên trình duyệt giữ cache vô hạn được và lưu lại cùng ảnh không tạo file mới. */
export const storeImage = async (dir: string, large: Buffer, small: Buffer) => {
  await mkdir(dir, {recursive: true});
  const hash = createHash('sha256').update(large).digest('hex').slice(0, 20);
  const files = {largeFile: `${hash}-lg.webp`, smallFile: `${hash}-sm.webp`};
  await writeOnce(dir, files.largeFile, large);
  await writeOnce(dir, files.smallFile, small);
  return files;
};

/** Chép một file giữa hai thư mục ảnh. Trả về `false` khi nơi đến đã có sẵn. Chạy đồng bộ để dùng được trong transaction. */
export const copyImage = (fromDir: string, toDir: string, file: string) => {
  if (existsSync(join(toDir, file))) return false;
  mkdirSync(toDir, {recursive: true});
  const partial = join(toDir, `.${file}.${process.pid}`);
  copyFileSync(join(fromDir, file), partial);
  renameSync(partial, join(toDir, file));
  return true;
};
