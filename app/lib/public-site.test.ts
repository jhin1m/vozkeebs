import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname, join} from 'node:path';
import {createRequestHandler, type ServerBuild} from 'react-router';
import {createServer, type ViteDevServer} from 'vite';
import {afterAll, beforeAll, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, images, projects, reviewItems} from '../db/schema.ts';
import {exportSite} from './export-site.ts';
import {publicImageFiles, publicPaths} from './public-paths.ts';

// Xuất trang thật từ một database nhỏ rồi soi mọi file, để dữ liệu chưa công khai không lọt ra bằng bất cứ đường nào.
let root: string;
let vite: ViteDevServer;
let db: Db;
let handler: (request: Request) => Promise<Response>;
const site = (file: string) => readFileSync(join(root, 'site', file), 'utf8');

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'vozkeebs-site-'));
  vi.stubEnv('DATA_DIR', join(root, 'data'));
  vi.stubEnv('SITE_URL', 'https://vi-du.test');
  db = openMigratedDb(join(root, 'data/vozkeebs.sqlite'));
  const [shown] = db.insert(boards).values([
    {slug: 'phim-hien', name: 'Phím Hiện', maker: 'Xưởng', layout: '65', retailMin: 300, retailMax: 400, marketMin: 600, marketMax: 800},
    {slug: 'phim-bi-mat', name: 'Phím Bí Mật', maker: 'Xưởng Bí Mật', layout: '60', retailMin: 1, retailMax: 2, marketMin: 3, marketMax: 4, isHidden: true},
  ]).returning().all();
  const hidden = db.select().from(boards).all().find(b => b.isHidden)!;
  const photo = (name: string) => ({largeFile: `${name}-lg.webp`, smallFile: `${name}-sm.webp`, width: 1200, height: 800});
  db.insert(images).values([{boardId: shown!.id, ...photo('anh-hien')}, {boardId: hidden.id, ...photo('bi-mat')}]).run();
  db.insert(projects).values({topicId: 111, kind: 'GB', category: 'keycap', name: 'GMK Đã Duyệt', opensOn: '2026-12-01', closesOn: '2026-12-31'}).run();
  const hiddenProject = db.insert(projects).values({topicId: 999, kind: 'GB', category: 'keycap', name: 'GMK Bí Mật', isHidden: true}).returning().get();
  db.insert(images).values({projectId: hiddenProject.id, ...photo('gb-bi-mat')}).run();
  db.insert(reviewItems).values({kind: 'crawl', subject: 'crawl:998', proposal: {topicId: 998, name: 'GMK Bí Mật', summary: 'bí mật'}}).run();

  mkdirSync(join(root, 'client'));
  mkdirSync(join(root, 'data/images'));
  for (const name of ['anh-hien', 'bi-mat', 'gb-bi-mat']) for (const size of ['lg', 'sm']) writeFileSync(join(root, `data/images/${name}-${size}.webp`), '');

  vite = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, logLevel: 'error'});
  handler = createRequestHandler(await vite.ssrLoadModule('virtual:react-router/server-build') as ServerBuild, 'production');
  await exportSite({
    handler, paths: publicPaths(db), imageFiles: publicImageFiles(db), clientDir: join(root, 'client'),
    imagesDir: join(root, 'data/images'), siteDir: join(root, 'site'), origin: 'http://localhost',
  });
}, 60_000);

afterAll(async () => {
  await vite?.close();
  db?.$client.close();
  vi.unstubAllEnvs();
  rmSync(root, {recursive: true, force: true});
});

test('phím, IC/GB đang ẩn và IC/GB chưa duyệt không có trong bất cứ file nào', () => {
  const files = readdirSync(join(root, 'site/'), {recursive: true, encoding: 'utf8'});
  const texts = files.filter(f => ['.html', '.data', '.json', '.xml', '.txt'].includes(extname(f)));
  expect(texts).toEqual(expect.arrayContaining(['index.html', 'bang-gia.html', 'ic-gb.html', 'phim/phim-hien.html', 'ic-gb/111.html', 'api/boards.json', 'sitemap.xml', 'robots.txt', '404.html']));
  expect(files.filter(f => /bi-mat|99[89]/.test(f))).toEqual([]);
  expect(texts.filter(f => /bí mật|bi-mat|\b99[89]\b/i.test(site(f)))).toEqual([]);
  expect(site('index.html')).toContain('Phím Hiện');
  expect(site('ic-gb.html')).toContain('GMK Đã Duyệt');
});

test('gọi thẳng vào app cũng không mở được mục chưa công khai', async () => {
  for (const path of ['/phim/phim-bi-mat', '/phim/phim-bi-mat.data', '/ic-gb/999', '/ic-gb/999.data', '/ic-gb/998', '/ic-gb/abc', '/khong-co']) {
    const response = await handler(new Request(`http://localhost${path}`));
    expect([path, response.status]).toEqual([path, 404]);
    expect(await response.text()).not.toContain('Bí Mật');
  }
});

test('thẻ chia sẻ và sitemap dùng URL đầy đủ', () => {
  const html = site('phim/phim-hien.html');
  expect(html).toContain('<meta property="og:title" content="Phím Hiện của Xưởng"/>');
  expect(html).toContain('<meta property="og:image" content="https://vi-du.test/anh/anh-hien-lg.webp"/>');
  expect(html).toContain('retail $300–400, giá chợ $600–800, chênh +100%');
  expect(html).toContain('<link rel="canonical" href="https://vi-du.test/phim/phim-hien"/>');
  expect(site('ic-gb/111.html')).toContain('content="https://vi-du.test/layouts/tkl-share.png"');
  expect([...site('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])).toEqual(
    ['/', '/bang-gia', '/ic-gb', '/phim/phim-hien', '/ic-gb/111'].map(path => `https://vi-du.test${path}`));
  expect(site('robots.txt')).toContain('Sitemap: https://vi-du.test/sitemap.xml');
});

test('trang 404 tĩnh không chạy script, vì nó hiện ở mọi đường dẫn', () => {
  expect(site('404.html')).toContain('Không có trang này');
  expect(site('404.html')).not.toContain('<script');
  expect(site('index.html')).toContain('<script');
  expect(existsSync(join(root, 'site/404.html.data'))).toBe(false);
});
