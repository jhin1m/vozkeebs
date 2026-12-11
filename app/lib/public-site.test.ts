import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {extname, join} from 'node:path';
import {eq} from 'drizzle-orm';
import {createRequestHandler, type ServerBuild} from 'react-router';
import {createServer, type ViteDevServer} from 'vite';
import {afterAll, beforeAll, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {articles, boards, images, projects, reviewItems} from '../db/schema.ts';
import {saveArticle, unpublishArticle} from './article-edit.ts';
import {SCHEME_SCRIPT} from './color-scheme.ts';
import {textVersion} from './article-rules.ts';
import {saveEntity} from './edit.ts';
import {exportSite} from './export-site.ts';
import {publicArticleImageFiles, publicImageFiles, publicPaths} from './public-paths.ts';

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
    {slug: 'phim-hien', name: 'Phím Hiện', maker: 'Xưởng', layout: '65', retailMin: 300, retailMax: 400, marketMin: 600, marketMax: 800,
      intro: 'Đoạn mở đầu.\n\n## Có gì đặc biệt\n\n<script>alert(2)</script> [nguồn](https://nguon.test/phim)', typingAngle: '6.5°', videos: [{id: 'abcdefghijk', title: 'Gõ thử', channel: 'Kênh Phím'}]},
    {slug: 'phim-bi-mat', name: 'Phím Bí Mật', maker: 'Xưởng Bí Mật', layout: '60', retailMin: 1, retailMax: 2, marketMin: 3, marketMax: 4, isHidden: true},
  ]).returning().all();
  const hidden = db.select().from(boards).all().find(b => b.isHidden)!;
  const photo = (name: string) => ({largeFile: `${name}-lg.webp`, smallFile: `${name}-sm.webp`, width: 1200, height: 800});
  db.insert(images).values([{boardId: shown!.id, ...photo('anh-hien')}, {boardId: hidden.id, ...photo('bi-mat')}]).run();
  db.insert(projects).values({topicId: 111, kind: 'GB', category: 'keycap', name: 'GMK Đã Duyệt', opensOn: '2026-12-01', closesOn: '2026-12-31'}).run();
  const hiddenProject = db.insert(projects).values({topicId: 999, kind: 'GB', category: 'keycap', name: 'GMK Bí Mật', isHidden: true}).returning().get();
  db.insert(images).values({projectId: hiddenProject.id, ...photo('gb-bi-mat')}).run();
  db.insert(reviewItems).values({kind: 'profile', subject: 'profile:phim-hien', boardId: shown!.id, proposal: {fields: {intro: 'Giới thiệu bí mật', weight: 'bí mật'}, sources: {}}}).run();
  db.insert(reviewItems).values({kind: 'crawl', subject: 'crawl:998', proposal: {topicId: 998, name: 'GMK Bí Mật', summary: 'bí mật'}}).run();

  mkdirSync(join(root, 'client'));
  const article = {author: 'Người Viết', summary: 'Tóm tắt của bài.'};
  const [published, draft] = db.insert(articles).values([
    {...article, slug: 'bai-da-dang', title: 'Bài Đã Đăng', status: 'published', publishedAt: '2026-12-07T17:30:00.000Z',
      body: '## Mục một\n\n[[phim-hien]]\n[[phim-bi-mat]]\n\n![Ảnh mặt sau](/anh/anh-bai-lg.webp)\n\n## Mục hai\n\n<script>alert(1)</script> [x](javascript:alert(1))'},
    {...article, slug: 'bai-bi-mat', title: 'Bài Bí Mật', body: 'Nội dung bí mật\n\n[[phim-hien]]'},
  ]).returning().all();
  db.insert(images).values([
    {articleId: published!.id, ...photo('anh-bai'), author: 'Người Chụp', sourceUrl: 'https://nguon.test/anh'},
    {articleId: draft!.id, ...photo('bai-bi-mat')},
  ]).run();
  mkdirSync(join(root, 'data/images'));
  mkdirSync(join(root, 'data/article-images'));
  for (const name of ['anh-bai', 'bai-bi-mat']) for (const size of ['lg', 'sm']) writeFileSync(join(root, `data/article-images/${name}-${size}.webp`), '');
  for (const name of ['anh-hien', 'bi-mat', 'gb-bi-mat']) for (const size of ['lg', 'sm']) writeFileSync(join(root, `data/images/${name}-${size}.webp`), '');

  vite = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, logLevel: 'error'});
  handler = createRequestHandler(await vite.ssrLoadModule('virtual:react-router/server-build') as ServerBuild, 'production');
  await runExport();
}, 60_000);

const runExport = () => exportSite({
  handler, paths: publicPaths(db), clientDir: join(root, 'client'), siteDir: join(root, 'site'), origin: 'http://localhost',
  images: [{dir: join(root, 'data/images'), files: publicImageFiles(db)}, {dir: join(root, 'data/article-images'), files: publicArticleImageFiles(db)}],
});

afterAll(async () => {
  await vite?.close();
  db?.$client.close();
  vi.unstubAllEnvs();
  rmSync(root, {recursive: true, force: true});
});

test('phím, IC/GB đang ẩn, IC/GB chưa duyệt và bài nháp không có trong bất cứ file nào', () => {
  const files = readdirSync(join(root, 'site/'), {recursive: true, encoding: 'utf8'});
  const texts = files.filter(f => ['.html', '.data', '.json', '.xml', '.txt'].includes(extname(f)));
  expect(texts).toEqual(expect.arrayContaining(['index.html', 'bang-gia.html', 'ic-gb.html', 'phim/phim-hien.html', 'ic-gb/111.html', 'bai-viet.html', 'bai-viet/bai-da-dang.html', 'bai-viet/bai-da-dang.data', 'api/boards.json', 'api/phim/phim-hien.json', 'sitemap.xml', 'robots.txt', '404.html']));
  expect(files.filter(f => /bi-mat|99[89]/.test(f))).toEqual([]);
  expect(texts.filter(f => /bí mật|bi-mat|\b99[89]\b/i.test(site(f)))).toEqual([]);
  expect(site('index.html')).toContain('Phím Hiện');
  expect(site('ic-gb.html')).toContain('GMK Đã Duyệt');
  expect(site('bai-viet.html')).toContain('Bài Đã Đăng');
  expect(files.filter(f => f.startsWith('anh/')).sort()).toEqual(['anh-bai', 'anh-hien'].flatMap(name => [`anh/${name}-lg.webp`, `anh/${name}-sm.webp`]));
});

test('gọi thẳng vào app cũng không mở được mục chưa công khai', async () => {
  for (const path of ['/phim/phim-bi-mat', '/phim/phim-bi-mat.data', '/api/phim/phim-bi-mat.json', '/api/phim/phim-hien', '/ic-gb/999', '/ic-gb/999.data', '/ic-gb/998', '/ic-gb/abc', '/bai-viet/bai-bi-mat', '/bai-viet/bai-bi-mat.data', '/khong-co']) {
    const response = await handler(new Request(`http://localhost${path}`));
    expect([path, response.status]).toEqual([path, 404]);
    expect(await response.text()).not.toMatch(/bí mật/i);
  }
});

test('thẻ chia sẻ và sitemap dùng URL đầy đủ', () => {
  const html = site('phim/phim-hien.html');
  expect(html).toContain('<meta property="og:title" content="Phím Hiện của Xưởng"/>');
  expect(html).toContain('<meta property="og:image" content="https://vi-du.test/anh/anh-hien-lg.webp"/>');
  expect(html).toContain('retail $300–400, giá chợ $600–800, gấp 2 lần retail');
  expect(html).toContain('<link rel="canonical" href="https://vi-du.test/phim/phim-hien"/>');
  expect(site('ic-gb/111.html')).toContain('content="https://vi-du.test/layouts/tkl-share.png"');
  expect([...site('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1])).toEqual(
    ['/', '/bang-gia', '/ic-gb', '/bai-viet', '/phoi-mau', '/phim/phim-hien', '/ic-gb/111', '/bai-viet/bai-da-dang'].map(path => `https://vi-du.test${path}`));
  expect(site('robots.txt')).toContain('Sitemap: https://vi-du.test/sitemap.xml');
});

test('trang phím có bài giới thiệu, thông số, video; không chạy mã trong bài và không có khối trống', () => {
  const html = site('phim/phim-hien.html');
  expect(html).toContain('<h2 id="co-gi-dac-biet"><span class="intro-no" aria-hidden="true">01</span>Có gì đặc biệt</h2>');
  expect(html).toContain('href="https://nguon.test/phim"');
  expect(html).not.toContain('<script>alert(2)');
  expect(html).toMatch(/Góc gõ.*6\.5°/s);
  expect(html).not.toContain('Trọng lượng');
  expect(html).toContain('href="https://www.youtube.com/watch?v=abcdefghijk"');
  expect(html).not.toContain('<iframe');
  // Phím còn lại cùng maker đang ẩn.
  expect(html).not.toMatch(/cùng tầm giá|cùng maker|Phím 65% khác/);
  expect(site('api/phim/phim-hien.json')).not.toContain('Đoạn mở đầu');
});

test('trang 404 tĩnh không chạy app, vì nó hiện ở mọi đường dẫn; chỉ còn đoạn đặt chế độ sáng tối', () => {
  const appScripts = (html: string) => html.replace(`<script>${SCHEME_SCRIPT}</script>`, '');
  expect(site('404.html')).toContain('Không có trang này');
  expect(site('404.html')).toContain(SCHEME_SCRIPT);
  expect(appScripts(site('404.html'))).not.toContain('<script');
  expect(appScripts(site('index.html'))).toContain('<script');
  expect(existsSync(join(root, 'site/404.html.data'))).toBe(false);
});

test('bài đã đăng có mục lục, thẻ phím, nguồn ảnh, thẻ chia sẻ và không chạy được mã trong nội dung', () => {
  const html = site('bai-viet/bai-da-dang.html');
  expect(html).toContain('<a href="#muc-mot">Mục một</a>');
  expect(html).toContain('<h2 id="muc-mot">Mục một</h2>');
  expect(html).toMatch(/href="\/phim\/phim-hien".*Giá chợ \$600–800.*gấp 2 lần retail/s);
  expect(html).toMatch(/Ảnh của (<!-- -->)?Người Chụp.*href="https:\/\/nguon\.test\/anh"/s);
  expect(html).toContain('<meta property="og:type" content="article"/>');
  expect(html).toContain('<meta property="og:title" content="Bài Đã Đăng"/>');
  expect(html).toContain('<meta property="og:description" content="Tóm tắt của bài."/>');
  expect(html).toContain('<meta property="og:image" content="https://vi-du.test/anh/anh-bai-lg.webp"/>');
  // 17:30 UTC đã sang ngày hôm sau ở Việt Nam.
  expect(html).toContain('8/12/2026');
  expect(html).not.toContain('<script>alert(1)');
  expect(html).not.toMatch(/href="javascript:/i);
  expect(site('phim/phim-hien.html')).toContain('href="/bai-viet/bai-da-dang"');
});

test('đổi giá, ẩn phím và gỡ bài đều có tác dụng ở lần xuất sau', async () => {
  const board = db.select().from(boards).all().find(b => b.slug === 'phim-hien')!;
  const article = db.select().from(articles).all().find(a => a.slug === 'bai-da-dang')!;
  const admin = {actor: 'an@example.com'};
  db.update(boards).set({marketMin: 900, marketMax: 950}).where(eq(boards.id, board.id)).run();
  await runExport();
  expect(site('bai-viet/bai-da-dang.html')).toContain('$900–950');

  saveEntity(db, 'board', board.id, {isHidden: true}, {...admin, updatedAt: db.select().from(boards).where(eq(boards.id, board.id)).get()!.updatedAt});
  await runExport();
  for (const file of ['bai-viet/bai-da-dang.html', 'bai-viet/bai-da-dang.data']) {
    expect(site(file)).toContain('Mục hai');
    expect(site(file)).not.toMatch(/phim-hien|Phím Hiện|900/);
  }

  unpublishArticle(db, article.id, admin.actor);
  await runExport();
  const files = readdirSync(join(root, 'site/'), {recursive: true, encoding: 'utf8'});
  expect(files.filter(f => /bai-da-dang|^anh\//.test(f))).toEqual([]);
  expect(site('bai-viet.html')).toContain('Chưa có bài nào');
  expect(site('sitemap.xml')).not.toContain('bai-da-dang');
  expect((await handler(new Request('http://localhost/bai-viet/bai-da-dang'))).status).toBe(404);

  // Nội dung cũ có link javascript: nên phải sửa rồi mới đăng lại được.
  const {title, slug, summary, author, body} = article;
  const options = {...admin, version: textVersion(article), isPublishing: true};
  saveArticle(db, article.id, {title, slug, summary, author, body: body.replace(/<script.*$/, '')}, options);
  await runExport();
  expect(site('bai-viet/bai-da-dang.html')).toContain('8/12/2026');
}, 30_000);
