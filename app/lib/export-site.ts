import {constants} from 'node:fs';
import {copyFile, cp, link, mkdir, readdir, readlink, rename, rm, symlink, writeFile} from 'node:fs/promises';
import {basename, dirname, extname, join, relative} from 'node:path';
import {IMAGE_BASE} from './image-url.ts';

export interface ExportOptions {
  /** Chính handler mà server đang dùng, để bản tĩnh không lệch với bản chạy. */
  handler: (request: Request) => Promise<Response>;
  paths: string[];
  /** Thư mục client đã build: script, CSS, font và `public/`. */
  clientDir: string;
  /** Thư mục nguồn và những file được phép ra ngoài. */
  images: {dir: string; files: string[]}[];
  siteDir: string;
  origin: string;
  keep?: number;
}

const ASIDE = '.tmp-';

/** `/phim/abc` thành `phim/abc.html` và `phim/abc.data`, để server tĩnh không phải chuyển hướng sang dấu / ở cuối. */
const filesFor = (path: string): {url: string; file: string}[] => {
  if (extname(path)) return [{url: path, file: path}];
  if (path === '/') return [{url: '/', file: 'index.html'}, {url: '/_.data', file: '_.data'}];
  return [{url: path, file: `${path}.html`}, {url: `${path}.data`, file: `${path}.data`}];
};

const placeImage = async (from: string, to: string) => {
  // Ảnh không bao giờ bị sửa tại chỗ, nên hard link an toàn và ba bản xuất không nhân ba dung lượng.
  await link(from, to).catch(async (error: NodeJS.ErrnoException) => {
    // Cùng một ảnh có thể nằm ở cả phím lẫn bài viết; tên tính từ nội dung nên hai file như nhau.
    if (error.code === 'EEXIST') return;
    if (error.code !== 'EXDEV' && error.code !== 'EPERM' && error.code !== 'ENOTSUP') throw error;
    await copyFile(from, to, constants.COPYFILE_FICLONE);
  });
};

const render = async ({handler, origin}: ExportOptions, url: string) => {
  // Tên có chữ "bot" để server đợi dựng xong cả trang rồi mới trả, thay vì gửi từng phần.
  const response = await handler(new Request(new URL(url, origin), {headers: {'User-Agent': 'vozkeebs-export-bot'}}));
  const body = Buffer.from(await response.arrayBuffer());
  if (response.status !== 200) throw new Error(`Không xuất được ${url}: HTTP ${response.status}`);
  return body;
};

const prune = async (releases: string, current: string, keep: number) => {
  const names = (await readdir(releases)).filter(name => !name.startsWith('.')).sort().reverse();
  const old = names.filter((name, i) => i >= keep && name !== current);
  await Promise.all(old.map(name => rm(join(releases, name), {recursive: true, force: true})));
};

/**
 * Xuất toàn bộ trang công khai vào một thư mục mới, xong hết mới trỏ symlink `siteDir` sang.
 * Lỗi giữa chừng thì bản đang chạy không đổi.
 */
export const exportSite = async (options: ExportOptions) => {
  const {siteDir, keep = 3} = options;
  const releases = `${siteDir}-releases`;
  const name = new Date().toISOString().replace(/[-:.]/g, '');
  const draft = join(releases, `${ASIDE}${name}-${process.pid}`);
  try {
    await mkdir(releases, {recursive: true});
    await cp(options.clientDir, draft, {recursive: true});
    await mkdir(join(draft, IMAGE_BASE), {recursive: true});
    for (const {dir, files} of options.images) for (const file of files) await placeImage(join(dir, file), join(draft, IMAGE_BASE, file));
    for (const path of options.paths) {
      for (const {url, file} of filesFor(path)) {
        const target = join(draft, file);
        await mkdir(dirname(target), {recursive: true});
        await writeFile(target, await render(options, url));
      }
    }
    await rename(draft, join(releases, name));
  } catch (error) {
    await rm(draft, {recursive: true, force: true});
    throw error;
  }
  // rename đè lên symlink cũ là thao tác nguyên tử, không có lúc nào siteDir biến mất.
  const nextLink = `${join(releases, ASIDE)}link-${process.pid}`;
  await rm(nextLink, {force: true});
  await symlink(relative(dirname(siteDir), join(releases, name)), nextLink);
  await rename(nextLink, siteDir);
  await prune(releases, basename(await readlink(siteDir)), keep);
  return {release: join(releases, name), pages: options.paths.length, images: options.images.reduce((sum, {files}) => sum + files.length, 0)};
};
