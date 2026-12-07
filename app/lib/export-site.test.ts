import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import {exportSite} from './export-site.ts';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-export-'));
  mkdirSync(join(root, 'client/assets'), {recursive: true});
  mkdirSync(join(root, 'images'));
  writeFileSync(join(root, 'client/assets/app.js'), 'js');
  writeFileSync(join(root, 'images/a-lg.webp'), 'ảnh');
});
afterEach(() => rmSync(root, {recursive: true, force: true}));

const run = (text: string, over: Partial<Parameters<typeof exportSite>[0]> = {}) => exportSite({
  handler: async request => {
    const {pathname} = new URL(request.url);
    return pathname.startsWith('/hong') ? new Response('lỗi', {status: 500}) : new Response(`${text} ${pathname}`);
  },
  paths: ['/', '/phim/a', '/api/boards.json'],
  clientDir: join(root, 'client'), images: [{dir: join(root, 'images'), files: ['a-lg.webp']}],
  siteDir: join(root, 'site'), origin: 'http://localhost', ...over,
});
const read = (file: string) => readFileSync(join(root, 'site', file), 'utf8');
const releases = () => readdirSync(join(root, 'site-releases'));

test('trang có HTML và dữ liệu chuyển trang, file có đuôi ghi nguyên', async () => {
  await run('một');
  expect(read('index.html')).toBe('một /');
  expect(read('_.data')).toBe('một /_.data');
  expect(read('phim/a.html')).toBe('một /phim/a');
  expect(read('phim/a.data')).toBe('một /phim/a.data');
  expect(read('api/boards.json')).toBe('một /api/boards.json');
  expect(read('anh/a-lg.webp')).toBe('ảnh');
  expect(read('assets/app.js')).toBe('js');
  expect(existsSync(join(root, 'site/api/boards.json.data'))).toBe(false);
});

test('lỗi giữa chừng giữ nguyên bản đang chạy và không để lại rác', async () => {
  await run('tốt');
  await expect(run('mới', {paths: ['/', '/hong']})).rejects.toThrow('/hong: HTTP 500');
  await expect(run('mới', {images: [{dir: join(root, 'images'), files: ['khong-co.webp']}]})).rejects.toThrow('ENOENT');
  expect(read('index.html')).toBe('tốt /');
  expect(releases()).toHaveLength(1);
});

test('giữ ba bản gần nhất', async () => {
  for (const text of ['1', '2', '3', '4', '5']) await run(text);
  expect(read('index.html')).toBe('5 /');
  expect(releases()).toHaveLength(3);
});
