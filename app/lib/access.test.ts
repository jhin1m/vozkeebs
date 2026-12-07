import {eq} from 'drizzle-orm';
import {exportJWK, generateKeyPair, SignJWT, UnsecuredJWT} from 'jose';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequestHandler, type ServerBuild} from 'react-router';
import {afterAll, afterEach, beforeAll, beforeEach, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {auditLog, boards, projects, reviewItems} from '../db/schema.ts';
import {assertSafeEnv, authenticate, hasTrustedOrigin} from './access.ts';

// Gọi qua handler thật dựng từ app/routes.ts, và tự duyệt mọi route dưới /admin, nên route thêm sau này cũng bị kiểm tra.

const ISSUER = 'https://doi-thu.cloudflareaccess.com';
const AUDIENCE = 'aud-cua-vozkeebs';
const ORIGIN = 'http://localhost:5290';
const EMAIL = 'admin@example.com';

let dataDir: string;
let db: Db;
let build: ServerBuild;
let handler: (request: Request) => Promise<Response>;
let close: () => Promise<void>;
let real: CryptoKeyPair;
let fake: CryptoKeyPair;

const sign = (claims: Record<string, unknown> = {}, key: CryptoKey | Uint8Array = real.privateKey, alg = 'RS256') =>
  new SignJWT({iss: ISSUER, aud: [AUDIENCE], email: EMAIL, exp: Math.floor(Date.now() / 1000) + 600, ...claims}).setProtectedHeader({alg, kid: 'khoa-1'}).sign(key);

beforeAll(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'vozkeebs-admin-'));
  vi.stubEnv('DATA_DIR', dataDir);
  const {openMigratedDb} = await import('../db/migrate.ts');
  db = openMigratedDb(join(dataDir, 'vozkeebs.sqlite'));
  db.insert(boards).values({id: 1, slug: 'a', name: 'Phím A', maker: 'M', layout: '60'}).run();
  db.insert(projects).values({id: 1, topicId: 1, kind: 'GB', category: 'keycap', name: 'GB A'}).run();
  [real, fake] = await Promise.all([generateKeyPair('RS256', {extractable: true}), generateKeyPair('RS256')]);

  const {createServer} = await import('vite');
  const dev = await createServer({server: {middlewareMode: true, hmr: false, ws: false}, logLevel: 'error'});
  close = () => dev.close();
  build = await dev.ssrLoadModule('virtual:react-router/server-build') as ServerBuild;
  handler = createRequestHandler(build, 'test');
}, 60_000);
afterAll(async () => {
  await close?.();
  db?.$client.close();
  rmSync(dataDir, {recursive: true, force: true});
});

beforeEach(async () => {
  vi.stubEnv('DATA_DIR', dataDir);
  vi.stubEnv('ACCESS_TEAM_DOMAIN', 'doi-thu.cloudflareaccess.com');
  vi.stubEnv('ACCESS_AUD', AUDIENCE);
  vi.stubEnv('DEV_ADMIN_EMAIL', undefined);
  const keys = {keys: [{...await exportJWK(real.publicKey), kid: 'khoa-1', alg: 'RS256', use: 'sig'}]};
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
    if (String(url) !== `${ISSUER}/cdn-cgi/access/certs`) throw new Error(`Test không được gọi ${url}`);
    return Response.json(keys);
  }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const fullPath = (id: string): string => {
  const route = build.routes[id]!;
  return [route.parentId ? fullPath(route.parentId) : '', route.path ?? ''].filter(Boolean).join('/');
};
/** Mọi route mà URL bắt đầu bằng /admin hoặc file nằm trong routes/admin, kèm một URL mẫu. */
const adminRoutes = () => Object.keys(build.routes)
  .map(id => ({id, path: `/${fullPath(id).replace(/:\w+\??/g, '1').replace('*', 'x')}`}))
  .filter(({id, path}) => /^\/admin(\/|$)/i.test(path) || id.startsWith('routes/admin/'));

const call = (path: string, {token, method = 'GET', origin = method === 'GET' ? null : ORIGIN, body}: {token?: string | undefined; method?: string; origin?: string | null; body?: Record<string, string>} = {}) =>
  handler(new Request(ORIGIN + path, {
    method,
    headers: {...(token ? {'Cf-Access-Jwt-Assertion': token} : {}), ...(origin ? {Origin: origin} : {})},
    ...(method === 'GET' || method === 'HEAD' ? {} : {body: new URLSearchParams(body ?? {intent: 'save'})}),
  }));

const requestsTo = (id: string, path: string) => {
  const pages = [path, `${path}.data`, `${path}.data?_routes=${encodeURIComponent(id)}`];
  return [...pages.map(url => ({url, method: 'GET'})), {url: path, method: 'HEAD'}, ...pages.flatMap(url => ['POST', 'PUT', 'PATCH', 'DELETE'].map(method => ({url, method})))];
};

const badTokens = async (): Promise<Record<string, string | undefined>> => ({
  'không có token': undefined,
  'không phải JWT': 'abc.def.ghi',
  'sai aud': await sign({aud: ['ung-dung-khac']}),
  'sai iss': await sign({iss: 'https://ke-khac.cloudflareaccess.com'}),
  'hết hạn': await sign({exp: Math.floor(Date.now() / 1000) - 1}),
  'không có hạn': await sign({exp: undefined}),
  'chữ ký giả': await sign({}, fake.privateKey),
  'không ký': new UnsecuredJWT({iss: ISSUER, aud: AUDIENCE, email: EMAIL}).setExpirationTime('1h').encode(),
  'ký HS256 bằng khoá công khai': await sign({}, new TextEncoder().encode(JSON.stringify(await exportJWK(real.publicKey))), 'HS256'),
  'không có email': await sign({email: undefined, common_name: 'service-token'}),
  'email rỗng': await sign({email: ''}),
});

test('mọi route quản trị trả 403 khi token thiếu hoặc sai, cả trang, request .data và thao tác ghi', async () => {
  const routes = adminRoutes();
  expect(routes.map(r => r.id)).toEqual(expect.arrayContaining(['routes/admin/layout', 'routes/admin/queue', 'routes/admin/image']));
  const allowed: string[] = [];
  for (const [label, token] of Object.entries(await badTokens())) {
    for (const {id, path} of routes) {
      for (const {url, method} of requestsTo(id, path)) {
        const {status} = await call(url, {token, method});
        if (status !== 403) allowed.push(`${label}: ${method} ${url} trả ${status}`);
      }
    }
  }
  expect(allowed).toEqual([]);
}, 60_000);

test('token đúng thì qua được cửa ở mọi route, nên 403 ở trên là do token', async () => {
  const token = await sign();
  for (const {id, path} of adminRoutes()) {
    for (const {url, method} of requestsTo(id, path)) expect((await call(url, {token, method})).status, `${method} ${url}`).not.toBe(403);
  }
  const page = await call('/admin', {token});
  expect(page.status).toBe(200);
  expect(await page.text()).toContain(EMAIL);
  expect(page.headers.get('Cache-Control')).toBe('private, no-store');
  expect(page.headers.get('X-Frame-Options')).toBe('DENY');
}, 60_000);

test('viết URL kiểu khác không né được kiểm tra', async () => {
  for (const url of ['/ADMIN', '/Admin/Phim', '/admin/', '/admin/phim/', '/%61dmin/phim', '/admin/_.data', '/admin/phim/1.data?index', '//admin', '/x/../admin/phim']) {
    expect([403, 404], url).toContain((await call(url)).status);
  }
});

test('thiếu cấu hình Access thì từ chối tất cả, kể cả token đúng', async () => {
  const token = await sign();
  for (const name of ['ACCESS_TEAM_DOMAIN', 'ACCESS_AUD']) {
    for (const value of [undefined, '', ' ']) {
      vi.stubEnv(name, value);
      for (const mode of ['production', 'test']) {
        vi.stubEnv('NODE_ENV', mode);
        expect((await call('/admin', {token})).status).toBe(403);
      }
    }
    vi.stubEnv(name, name === 'ACCESS_AUD' ? AUDIENCE : 'doi-thu.cloudflareaccess.com');
  }
});

test('thao tác ghi phải có Origin của chính trang này', async () => {
  const token = await sign();
  const itemId = db.insert(reviewItems).values({kind: 'sheet', boardId: 1, proposal: {change: 'update', slug: 'a', fields: {name: 'Tên mới'}}}).returning().get().id;
  const body = {intent: 'approve', id: String(itemId), name: 'Tên mới'};
  for (const origin of [null, 'null', 'https://trang-la.example', 'https://localhost:5290', 'http://localhost:9999']) {
    for (const url of ['/admin', '/admin.data', '/admin?index', '/admin.data?index']) {
      expect([400, 403], `${origin} ${url}`).toContain((await call(url, {token, method: 'POST', origin, body})).status);
    }
  }
  expect((await call('/admin?index', {token, method: 'POST', origin: null, body})).status).toBe(403);
  // Token sai kèm đúng nội dung cũng không ghi được gì.
  for (const bad of Object.values(await badTokens())) await call('/admin?index', {token: bad, method: 'POST', body});
  expect(db.select().from(reviewItems).get()?.status).toBe('pending');
  expect(db.select().from(auditLog).all()).toEqual([]);

  expect((await call('/admin?index', {token, method: 'POST', body})).status).toBe(200);
  expect(db.select().from(boards).where(eq(boards.id, 1)).get()?.name).toBe('Tên mới');
  expect(db.select().from(auditLog).all()).toMatchObject([{actor: EMAIL, action: 'approve', before: {name: 'Phím A'}, after: {name: 'Tên mới'}}]);
});

test('production so Origin với PUBLIC_ORIGIN, thiếu biến này thì không ghi được', () => {
  const request = new Request('http://vozkeebs.example/admin', {method: 'POST', headers: {Origin: 'https://vozkeebs.example'}});
  expect(hasTrustedOrigin(request, {NODE_ENV: 'production', PUBLIC_ORIGIN: 'https://vozkeebs.example/'})).toBe(true);
  expect(hasTrustedOrigin(request, {NODE_ENV: 'production', PUBLIC_ORIGIN: 'https://khac.example'})).toBe(false);
  expect(hasTrustedOrigin(request, {NODE_ENV: 'production'})).toBe(false);
  expect(hasTrustedOrigin(request, {NODE_ENV: 'production', PUBLIC_ORIGIN: 'khong-phai-url'})).toBe(false);
});

test('DEV_ADMIN_EMAIL chỉ có tác dụng ngoài production', async () => {
  const request = new Request(`${ORIGIN}/admin`);
  expect(await authenticate(request, {NODE_ENV: 'development', DEV_ADMIN_EMAIL: EMAIL})).toEqual({email: EMAIL});
  expect(await authenticate(request, {NODE_ENV: 'production', DEV_ADMIN_EMAIL: EMAIL})).toBeNull();
  expect(() => assertSafeEnv({NODE_ENV: 'production', DEV_ADMIN_EMAIL: EMAIL})).toThrow('DEV_ADMIN_EMAIL');
  expect(() => assertSafeEnv({NODE_ENV: 'production', DEV_ADMIN_EMAIL: ''})).toThrow('DEV_ADMIN_EMAIL');
  expect(() => assertSafeEnv({NODE_ENV: 'production'})).not.toThrow();
  expect(() => assertSafeEnv({NODE_ENV: 'development', DEV_ADMIN_EMAIL: EMAIL})).not.toThrow();
});
