import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, rename, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const writeOnce = async (dir: string, file: string, data: Buffer) => {
  if (existsSync(join(dir, file))) return;
  const partial = join(dir, `.${file}.${process.pid}`);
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
