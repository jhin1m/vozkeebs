import {createRemoteJWKSet, errors, jwtVerify} from 'jose';
import {createContext, data, type MiddlewareFunction} from 'react-router';

// Cloudflare Access chặn ở ngoài, nhưng trong mạng nhà vẫn gọi thẳng được vào app. Vì vậy app tự kiểm tra token ở mọi request.

type Env = Record<string, string | undefined>;
export interface Admin { email: string }

/** Không có giá trị mặc định: route nào quên đứng sau `requireAdmin` thì đọc tới đây là lỗi. */
export const adminContext = createContext<Admin>();

/** Gọi trước khi mở cổng. */
export const assertSafeEnv = (env: Env = process.env) => {
  if (env.NODE_ENV === 'production' && env.DEV_ADMIN_EMAIL !== undefined) {
    throw new Error('DEV_ADMIN_EMAIL bỏ qua đăng nhập, chỉ dùng trên máy dev. Xoá biến này rồi chạy lại.');
  }
};

const readConfig = (env: Env) => {
  const audience = env.ACCESS_AUD?.trim();
  const team = env.ACCESS_TEAM_DOMAIN?.trim().replace(/^https:\/\//, '').replace(/\/$/, '');
  return audience && team && /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team) ? {audience, issuer: `https://${team}`} : null;
};

let keySet: {issuer: string; keys: ReturnType<typeof createRemoteJWKSet>} | undefined;
const keysOf = (issuer: string) => {
  if (keySet?.issuer !== issuer) keySet = {issuer, keys: createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer))};
  return keySet.keys;
};

/** Trả về admin khi token hợp lệ, `null` trong mọi trường hợp khác, kể cả khi chưa cấu hình Access. */
export const authenticate = async (request: Request, env: Env = process.env): Promise<Admin | null> => {
  if (env.NODE_ENV !== 'production' && env.DEV_ADMIN_EMAIL) return {email: env.DEV_ADMIN_EMAIL};
  const config = readConfig(env);
  if (!config) {
    console.error('Từ chối vào /admin: thiếu hoặc sai ACCESS_TEAM_DOMAIN, ACCESS_AUD.');
    return null;
  }
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return null;
  try {
    const {payload} = await jwtVerify(token, keysOf(config.issuer), {
      ...config, algorithms: ['RS256'], requiredClaims: ['exp', 'email'],
    });
    // Service token của Access cũng có chữ ký hợp lệ nhưng không gắn với người nào, nên nhật ký không ghi được ai sửa.
    return typeof payload.email === 'string' && payload.email.includes('@') ? {email: payload.email.toLowerCase()} : null;
  } catch (error) {
    console.warn(`Từ chối token Access: ${error instanceof errors.JOSEError ? error.code : String(error)}`);
    return null;
  }
};

/** Trình duyệt luôn gửi Origin khi POST, nên thiếu Origin cũng là không hợp lệ. */
export const hasTrustedOrigin = (request: Request, env: Env = process.env) => {
  const origin = request.headers.get('Origin');
  // Sau proxy, app chỉ thấy http://, nên production so với PUBLIC_ORIGIN chứ không so với URL của request.
  const expected = env.NODE_ENV === 'production' ? env.PUBLIC_ORIGIN && URL.parse(env.PUBLIC_ORIGIN)?.origin : new URL(request.url).origin;
  return !!origin && !!expected && origin === expected;
};

const forbidden = (reason: 'login' | 'origin') => data({reason}, {status: 403});

/** Gắn ở route cha của nhánh /admin, nên chạy trước mọi loader và action bên trong, cả trang HTML lẫn request `.data`. */
export const requireAdmin: MiddlewareFunction<Response> = async ({request, context}, next) => {
  const admin = await authenticate(request);
  if (!admin) throw forbidden('login');
  if (request.method !== 'GET' && request.method !== 'HEAD' && !hasTrustedOrigin(request)) throw forbidden('origin');
  context.set(adminContext, admin);
  const response = await next();
  if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Robots-Tag', 'noindex');
  return response;
};
