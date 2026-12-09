import {eq} from 'drizzle-orm';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequestHandler, type ServerBuild} from 'react-router';
import sharp from 'sharp';
import {afterAll, afterEach, beforeAll, beforeEach, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {auditLog, boards, images, pricePoints, reviewItems, settings, submissionCounts} from '../db/schema.ts';
import {withSocketAddress} from './client-address.ts';
import {saveExchangeRate} from './exchange-rate.ts';
import type {PhotoProposal} from './proposals.ts';
import {countSubmission} from './rate-limit.ts';
import {approveReview, rejectReview} from './review.ts';
import {describeItem} from './review-view.ts';
import {priceFlags} from './submission.ts';

// Gọi qua handler thật dựng từ app/routes.ts; chỉ câu trả lời của Cloudflare là giả.

const ORIGIN = 'http://localhost:5290';
const KEY = 'k'.repeat(32);
const AN = 'an@example.com';
const PASSED = () => Response.json({success: true, 'error-codes': []});

let dataDir: string;
let pendingDir: string;
let db: Db;
let handler: ReturnType<typeof createRequestHandler>;
let close: () => Promise<void>;
let siteverify: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'vozkeebs-submit-'));
  pendingDir = join(dataDir, 'pending-images');
  vi.stubEnv('DATA_DIR', dataDir);
  const {openMigratedDb} = await import('../db/migrate.ts');
  db = openMigratedDb(join(dataDir, 'vozkeebs.sqlite'));
  const {createServer} = await import('vite');
  const dev = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, logLevel: 'error'});
  close = () => dev.close();
  handler = createRequestHandler(await dev.ssrLoadModule('virtual:react-router/server-build') as ServerBuild, 'test');
}, 60_000);
afterAll(async () => {
  await close?.();
  db?.$client.close();
  rmSync(dataDir, {recursive: true, force: true});
});

beforeEach(() => {
  vi.stubEnv('DATA_DIR', dataDir);
  for (const table of [reviewItems, pricePoints, images, auditLog, settings, submissionCounts, boards]) db.delete(table).run();
  rmSync(pendingDir, {recursive: true, force: true});
  db.insert(boards).values([
    {id: 1, slug: 'a', name: 'Phím A', maker: 'M', layout: '60', marketMin: 500, marketMax: 600},
    {id: 2, slug: 'an', name: 'Phím ẩn', maker: 'M', layout: '60', isHidden: true},
  ]).run();
  siteverify = vi.fn(async () => PASSED());
  vi.stubGlobal('fetch', siteverify);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

type Fields = Record<string, string | File[]>;
const price = (over: Fields = {}): Fields => ({board: 'a', kind: 'price', amount: '550', currency: 'USD', observedOn: '2026-12-01', evidenceUrl: '', ...over});
const photos = (files: File[], over: Fields = {}): Fields => ({board: 'a', kind: 'photo', author: 'An', allowed: 'on', photos: files, ...over});

const send = async (fields: Fields, {token = 'token', ip = '203.0.113.1', origin = ORIGIN, headers = {}}: {token?: string | null; ip?: string; origin?: string | null; headers?: Record<string, string>} = {}) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) for (const part of [value].flat()) body.append(name, part);
  const response = await handler(new Request(`${ORIGIN}/submit${token === null ? '' : `?cf-turnstile-response=${token}`}`, {
    method: 'POST', body, headers: {...(origin ? {Origin: origin} : {}), ...headers},
  }), withSocketAddress(ip));
  return {status: response.status, html: await response.text()};
};
const items = () => db.select().from(reviewItems).all();
const pending = () => { try { return readdirSync(pendingDir); } catch { return []; } };
const picture = async (color = '#a8232b', name = 'anh.jpg') =>
  new File([new Uint8Array(await sharp({create: {width: 300, height: 200, channels: 3, background: color}}).jpeg().toBuffer())], name, {type: 'image/jpeg'});

test('thiếu Turnstile thì từ chối trước khi đọc form, không tính lượt và không hỏi Cloudflare', async () => {
  for (const token of [null, '', 'x'.repeat(2049)]) expect((await send(photos([await picture()]), {token})).status).toBe(403);
  expect(siteverify).not.toHaveBeenCalled();
  expect([items(), pending(), db.select().from(submissionCounts).all()]).toEqual([[], [], []]);
});

test('Turnstile không xác nhận được thì không nhận', async () => {
  const answers: [() => Promise<Response>, number][] = [
    [async () => Response.json({success: false, 'error-codes': ['invalid-input-response']}), 403],
    [async () => Response.json({success: false, 'error-codes': ['timeout-or-duplicate']}), 403],
    [async () => Response.json({success: false, 'error-codes': ['invalid-input-secret']}), 503],
    [async () => Response.json({success: 'true'}), 503],
    [async () => Response.json(null), 503],
    [async () => Response.json({success: true}, {status: 500}), 503],
    [async () => new Response('<html>'), 503],
    [async () => { throw new TypeError('fetch failed'); }, 503],
    [async () => { throw new DOMException('Quá giờ', 'TimeoutError'); }, 503],
  ];
  for (const [answer, status] of answers) {
    siteverify.mockImplementationOnce(answer);
    expect((await send(photos([await picture()]), {ip: `203.0.113.${siteverify.mock.calls.length}`})).status).toBe(status);
  }
  expect([items(), pending()]).toEqual([[], []]);
});

test('siteverify chỉ nhận khoá và token, không nhận IP hay nội dung', async () => {
  expect((await send(price())).status).toBe(200);
  const [url, init] = siteverify.mock.calls[0]!;
  expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
  expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({secret: '1x0000000000000000000000000000000AA', response: 'token'});
  expect(init.headers).toBeUndefined();
});

test('production thiếu key, dùng key thử hoặc thiếu khoá băm thì form đóng, đủ thì mở', async () => {
  const good = {NODE_ENV: 'production', SITE_URL: ORIGIN, TURNSTILE_SITE_KEY: '0x4AAAAAAAthu', TURNSTILE_SECRET_KEY: '0x4AAAAAAAbimat', IP_HASH_KEY: KEY};
  const open = async () => {
    const page = await (await handler(new Request(`${ORIGIN}/submit`), withSocketAddress('203.0.113.1'))).text();
    const {status} = await send(price());
    expect(page.includes('Đang tạm ngừng')).toBe(status !== 200);
    return status;
  };
  for (const [name, value] of Object.entries(good)) vi.stubEnv(name, value);
  expect(await open()).toBe(200);
  const bad: [keyof typeof good, (string | undefined)[], number][] = [
    ['TURNSTILE_SITE_KEY', [undefined, ' ', '1x00000000000000000000AA', '1x00000000000000000000BB', '3x00000000000000000000FF'], 503],
    ['TURNSTILE_SECRET_KEY', [undefined, '', '1x0000000000000000000000000000000AA', '2x0000000000000000000000000000000AA'], 503],
    ['IP_HASH_KEY', [undefined, '', 'ngan'], 503],
    ['SITE_URL', [undefined], 403],
  ];
  const calls = siteverify.mock.calls.length;
  for (const [name, values, status] of bad) {
    for (const value of values) {
      vi.stubEnv(name, value);
      expect(await open(), `${name}=${value}`).toBe(status);
    }
    vi.stubEnv(name, good[name]);
  }
  expect(siteverify).toHaveBeenCalledTimes(calls);
  expect(items()).toHaveLength(1);
});

test('lần gửi thứ 11 trong ngày bị từ chối, cả khi gửi cùng lúc; mạng khác vẫn gửi được', async () => {
  const results = await Promise.all(Array.from({length: 14}, () => send(price())));
  expect(results.map(r => r.status).sort()).toEqual([...Array(10).fill(200), ...Array(4).fill(429)]);
  expect(items()).toHaveLength(10);
  expect(siteverify).toHaveBeenCalledTimes(10);
  expect((await send(price())).html).toContain('đủ 10 lần');
  expect((await send(price(), {ip: '203.0.113.2'})).status).toBe(200);
  // Mỗi lần một địa chỉ khác trong cùng dải /64, hoặc tự viết header, vẫn là một người.
  for (let i = 1; i <= 11; i++) expect((await send(price(), {ip: `2001:db8::${i}`})).status).toBe(i > 10 ? 429 : 200);
  expect((await send(price(), {headers: {'CF-Connecting-IP': '198.51.100.7', 'X-Forwarded-For': '198.51.100.7'}})).status).toBe(429);
  vi.stubEnv('TRUSTED_PROXIES', '203.0.113.1');
  expect((await send(price(), {headers: {'CF-Connecting-IP': '198.51.100.7'}})).status).toBe(200);
});

test('đếm nguyên tử giữa hai kết nối, sang ngày mới thì đếm lại, và không lưu IP thật', async () => {
  const {openDb} = await import('../db/client.ts');
  const other = openDb(join(dataDir, 'vozkeebs.sqlite'));
  vi.useFakeTimers({now: new Date('2026-12-08T23:59:00+07:00'), toFake: ['Date']});
  const passed = Array.from({length: 12}, (_, i) => countSubmission(i % 2 ? db : other, '203.0.113.1', KEY));
  expect(passed.filter(Boolean)).toHaveLength(10);
  vi.setSystemTime(new Date('2026-12-09T00:01:00+07:00'));
  expect(countSubmission(db, '203.0.113.1', KEY)).toBe(true);
  vi.useRealTimers();
  other.$client.close();
  const rows = db.select().from(submissionCounts).all();
  expect(rows.map(row => [row.day, row.count])).toEqual([['2026-12-08', 10], ['2026-12-09', 1]]);
  expect(rows[0]!.networkHash).toMatch(/^[0-9a-f]{64}$/);
  expect(rows[0]!.networkHash).not.toBe(rows[1]!.networkHash);
});

test('form gửi từ trang khác bị từ chối và không tính lượt', async () => {
  for (const origin of [null, 'null', 'https://trang-la.example']) expect([400, 403], String(origin)).toContain((await send(price(), {origin})).status);
  expect([items(), db.select().from(submissionCounts).all()]).toEqual([[], []]);
});

test('file giả đuôi ảnh bị từ chối, ảnh đã lưu trước nó trong cùng lần gửi cũng bị xoá', async () => {
  const fake = new File(['<script>alert(1)</script>'], 'gia.jpg', {type: 'image/jpeg'});
  const result = await send(photos([await picture(), fake]));
  expect(result.status).toBe(415);
  expect(result.html).toContain('không phải JPG, PNG hoặc WebP');
  expect([items(), pending()]).toEqual([[], []]);
});

test('ảnh có GPS: file lưu lại không còn EXIF, nằm ngoài thư mục công khai và không mở được khi chưa đăng nhập', async () => {
  const bytes = await sharp({create: {width: 800, height: 600, channels: 3, background: '#234b6b'}}).jpeg()
    .withExif({IFD0: {Make: 'May anh'}, IFD3: {GPSLatitude: '10/1 46/1 0/1', GPSLatitudeRef: 'N'}}).toBuffer();
  expect((await sharp(bytes).metadata()).exif).toBeDefined();
  expect((await send(photos([new File([new Uint8Array(bytes)], 'gps.jpg')], {author: ' An ‮ '}))).status).toBe(200);
  const [item] = items();
  expect(item).toMatchObject({kind: 'photo', status: 'pending', boardId: 1, proposal: {author: 'An'}});
  const files = pending();
  expect(files).toHaveLength(2);
  for (const file of files) {
    const meta = await sharp(readFileSync(join(pendingDir, file))).metadata();
    expect([meta.format, meta.exif, meta.xmp, meta.iptc]).toEqual(['webp', undefined, undefined, undefined]);
    expect((await handler(new Request(`${ORIGIN}/anh/${file}`), withSocketAddress(''))).status).toBe(404);
    expect((await handler(new Request(`${ORIGIN}/admin/anh/${file}`), withSocketAddress(''))).status).toBe(403);
  }
  expect((await (await handler(new Request(`${ORIGIN}/phim/a`), withSocketAddress(''))).text())).not.toContain(files[0]!.slice(0, 20));
});

test('credit bỏ trống được; ảnh phải có xác nhận, từ một tới mười tấm', async () => {
  const one = await picture();
  const cases: [Fields, string][] = [
    [photos([one], {author: 'x'.repeat(81)}), 'Tối đa 80'], [photos([one], {allowed: ''}), 'Cần xác nhận'],
    [photos([]), 'ít nhất một ảnh'], [photos(Array(11).fill(one)), 'Tối đa 10 ảnh'], [photos([one], {board: 'an'}), 'Chọn một phím'], [photos([one], {board: 'khong-co'}), 'Chọn một phím'],
    [photos([one], {board: '', newBoard: ' '}), 'Điền tên phím'], [photos([one], {newBoard: 'x'.repeat(81)}), 'Tối đa 80'],
  ];
  for (const [i, [fields, text]] of cases.entries()) {
    const result = await send(fields, {ip: `203.0.113.${i + 10}`});
    expect(result.status, text).toBe(400);
    expect(result.html).toContain(text);
  }
  expect([items(), pending()]).toEqual([[], []]);
  for (const author of [' ', '']) expect((await send(photos([one], {author}), {ip: '203.0.113.30'})).status).toBe(200);
  expect(items().map(item => (item.proposal as PhotoProposal).author)).toEqual([null, null]);
});

test('phím chưa có trên web: ảnh và giá vào hàng chờ theo tên gõ tay, admin điền thông tin phím rồi đăng thì phím được tạo', async () => {
  expect((await send(photos([await picture()], {board: '', newBoard: ' Bauer Lite ‮ '}))).status).toBe(200);
  expect((await send(price({board: '', newBoard: 'Bauer Lite', amount: '700'}))).status).toBe(200);
  const [photoItem, priceItem] = items();
  expect(photoItem).toMatchObject({boardId: null, proposal: {boardName: 'Bauer Lite', author: 'An'}});
  expect(priceItem).toMatchObject({boardId: null, flags: ['Phím chưa có giá nào để so'], proposal: {boardName: 'Bauer Lite', marketMin: 700}});

  const view = describeItem(db, photoItem!, pendingDir);
  expect(view).toMatchObject({title: 'Bauer Lite', isNew: true, purpose: expect.stringContaining('chưa có trên web')});
  expect(view.fields.map(field => [field.name, field.value])).toEqual([['slug', 'bauer-lite'], ['name', 'Bauer Lite'], ['maker', null], ['layout', null], ['author', 'An']]);

  const dirs = {pending: pendingDir, approved: join(dataDir, 'images')};
  const board = {slug: 'bauer-lite', name: 'Bauer Lite', maker: 'Mode', layout: '65'};
  expect(() => approveReview(db, photoItem!.id, AN, {values: {...board, layout: null, author: 'An'}}, dirs)).toThrow();
  expect(db.select().from(boards).where(eq(boards.slug, 'bauer-lite')).get()).toBeUndefined();
  const {boardId} = approveReview(db, photoItem!.id, AN, {values: {...board, author: 'An'}}, dirs) as {boardId: number};
  expect(db.select().from(boards).where(eq(boards.id, boardId)).get()).toMatchObject({...board, isHidden: false});
  expect(db.select().from(images).where(eq(images.boardId, boardId)).all()).toMatchObject([{author: 'An'}]);
  expect(db.select().from(reviewItems).where(eq(reviewItems.id, photoItem!.id)).get()).toMatchObject({status: 'approved', boardId});

  // Phím vừa được tạo từ mục trước thì đường dẫn đã có người dùng: admin từ chối, hoặc đổi đường dẫn.
  expect(() => approveReview(db, priceItem!.id, AN, {values: {...board, marketMin: 700, marketMax: 700}}, dirs)).toThrow('Đã có phím dùng đường dẫn này');
  const other = approveReview(db, priceItem!.id, AN, {values: {...board, slug: 'bauer-lite-se', marketMin: 700, marketMax: 700}}, dirs) as {boardId: number};
  expect(db.select().from(boards).where(eq(boards.id, other.boardId)).get()).toMatchObject({slug: 'bauer-lite-se', marketMin: 700, marketMax: 700});
  expect(db.select().from(pricePoints).all()).toMatchObject([{boardId: other.boardId, marketMin: 700, source: 'submission'}]);
});

test('hai người gửi cho cùng một phím: không ai thay ai, ảnh chung chỉ xoá khi cả hai bị bỏ qua', async () => {
  const same = await picture();
  const sent = await Promise.all([
    send(photos([same], {author: 'An'}), {ip: '203.0.113.1'}), send(photos([same, same], {author: 'Bình'}), {ip: '203.0.113.2'}),
    send(price(), {ip: '203.0.113.1'}), send(price(), {ip: '203.0.113.2'}), send(price({amount: '580'}), {ip: '203.0.113.3'}),
  ]);
  expect(sent.map(r => r.status)).toEqual(Array(5).fill(200));
  expect(items().map(item => item.status)).toEqual(Array(5).fill('pending'));
  const [first, second] = items().filter(item => item.kind === 'photo');
  expect((second!.proposal as PhotoProposal).photos).toHaveLength(1);
  const dirs = {pending: pendingDir, approved: join(dataDir, 'images')};
  rejectReview(db, first!.id, AN, dirs);
  expect(pending()).toHaveLength(2);
  rejectReview(db, second!.id, AN, dirs);
  expect(pending()).toEqual([]);
});

test('báo giá VND: chưa có tỷ giá thì từ chối, có rồi thì lưu số gốc và tỷ giá, duyệt xong thêm đúng một mốc', async () => {
  const vnd = price({amount: '14300000', currency: 'VND', evidenceUrl: 'https://voz.vn/t/1'});
  const refused = await send(vnd);
  expect(refused.status).toBe(400);
  expect(refused.html).toContain('chưa có tỷ giá');
  expect(items()).toEqual([]);

  expect(saveExchangeRate(db, {vndPerUsd: 26_000}, AN)).toBe(true);
  expect(saveExchangeRate(db, {vndPerUsd: 26_000}, AN)).toBe(false);
  expect(db.select().from(auditLog).all()).toMatchObject([{actor: AN, entityType: 'settings', before: {vndPerUsd: null}, after: {vndPerUsd: 26_000}}]);
  for (const wrong of [null, 26, 260_000, 26_000.5]) expect(() => saveExchangeRate(db, {vndPerUsd: wrong}, AN)).toThrow();

  expect((await send(vnd)).status).toBe(200);
  saveExchangeRate(db, {vndPerUsd: 30_000}, AN);
  const [item] = items();
  expect(item).toMatchObject({flags: [], proposal: {marketMin: 550, marketMax: 550, originalAmount: 14_300_000, originalCurrency: 'VND', exchangeRate: 26_000}});
  expect(describeItem(db, item!).facts).toContainEqual({label: 'Người gửi báo', text: '14.300.000 VND, quy đổi theo tỷ giá 26.000'});
  expect(db.select().from(pricePoints).all()).toEqual([]);
  approveReview(db, item!.id, AN);
  expect(db.select().from(pricePoints).all()).toMatchObject([{boardId: 1, marketMin: 550, marketMax: 550, source: 'submission', observedOn: '2026-12-01', evidenceUrl: 'https://voz.vn/t/1', originalAmount: 14_300_000, originalCurrency: 'VND', exchangeRate: 26_000}]);
  expect(db.select().from(boards).where(eq(boards.id, 1)).get()).toMatchObject({marketMin: 550, marketMax: 550});
});

test('admin sửa số USD lúc nhận thì mốc giá không còn mang số VND của người gửi', async () => {
  saveExchangeRate(db, {vndPerUsd: 26_000}, AN);
  for (const i of [1, 2]) expect((await send(price({amount: '65000000', currency: 'VND'}), {ip: `203.0.113.${i}`})).status).toBe(200);
  const [kept, edited] = items();
  approveReview(db, kept!.id, AN, {values: {marketMin: 2500, marketMax: 2500}});
  approveReview(db, edited!.id, AN, {values: {marketMin: 250, marketMax: 250}});
  expect(db.select().from(pricePoints).all()).toMatchObject([
    {marketMin: 2500, originalAmount: 65_000_000, originalCurrency: 'VND', exchangeRate: 26_000},
    {marketMin: 250, originalAmount: null, originalCurrency: null, exchangeRate: null},
  ]);
});

test('báo giá sai bị từ chối, link bằng chứng không chứa được mã hay tên miền giả', async () => {
  saveExchangeRate(db, {vndPerUsd: 26_000}, AN);
  const wrong: Fields[] = [
    {amount: '0'}, {amount: '-5'}, {amount: '1e3'}, {amount: '12.5'}, {amount: ''}, {amount: '1000001'}, {amount: '12', currency: 'VND'}, {currency: 'EUR'},
    {observedOn: '2999-01-01'}, {observedOn: '2026-02-30'}, {observedOn: ''}, {evidenceUrl: 'javascript:alert(1)'}, {evidenceUrl: 'voz.vn'}, {evidenceUrl: 'https://voz.vn@la.example/'}, {kind: 'sheet'},
  ];
  for (const [i, over] of wrong.entries()) expect((await send(price(over), {ip: `203.0.113.${i + 10}`})).status, JSON.stringify(over)).toBe(400);
  expect(items()).toEqual([]);
  expect((await send(price({evidenceUrl: 'https://vоz.vn/"><b>'}))).status).toBe(200);
  expect(items()[0]!.proposal).toMatchObject({evidenceUrl: expect.stringMatching(/^https:\/\/xn--[a-z0-9-]+\.vn\/%22%3E%3Cb%3E$/)});
});

test('giá lệch xa khoảng đang có thì gắn cờ', async () => {
  const known = {market: [500, 600] as [number, number], retail: [300, 400] as [number, number]};
  for (const amount of [334, 500, 600, 900]) expect(priceFlags(amount, known), String(amount)).toEqual([]);
  expect(priceFlags(333, known)).toEqual(['Thấp hơn hẳn giá chợ lúc gửi ($500–600)']);
  expect(priceFlags(901, known)).toEqual(['Cao hơn hẳn giá chợ lúc gửi ($500–600)']);
  expect(priceFlags(901, {...known, market: null})).toEqual(['Cao hơn hẳn retail lúc gửi ($300–400)']);
  expect(priceFlags(901, {market: null, retail: null})).toEqual(['Phím chưa có giá nào để so']);
  expect((await send(price({amount: '5000'}))).status).toBe(200);
  expect(items()[0]!.flags).toHaveLength(1);
});
