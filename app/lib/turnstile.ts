import {UserError} from './user-error.ts';

type Env = Record<string, string | undefined>;
export interface TurnstileKeys { siteKey: string; secretKey: string }

/** Key thử công khai của Cloudflare: luôn cho qua, không chặn được ai. */
const TEST_KEYS: TurnstileKeys = {siteKey: '1x00000000000000000000AA', secretKey: '1x0000000000000000000000000000000AA'};
/** Mọi key thử đều có dạng `1x`, `2x`, `3x` rồi tới một dãy số 0; key thật bắt đầu bằng `0x`. */
const isTestKey = (key: string) => /^[1-9]x0{10}/.test(key);

/** Trên máy dev, chưa đặt key thì dùng key thử. Production thiếu key hoặc dùng key thử thì trả về `null`: form phải đóng. */
export const turnstileKeys = (env: Env = process.env): TurnstileKeys | null => {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim();
  const secretKey = env.TURNSTILE_SECRET_KEY?.trim();
  if (env.NODE_ENV !== 'production') return siteKey && secretKey ? {siteKey, secretKey} : TEST_KEYS;
  return siteKey && secretKey && !isTestKey(siteKey) && !isTestKey(secretKey) ? {siteKey, secretKey} : null;
};

/** Các mã lỗi do người gửi hoặc token; mã khác là lỗi cấu hình hoặc lỗi phía Cloudflare. */
const TOKEN_ERRORS = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];

/** Hỏi Cloudflare xem token có thật không. Chỉ gửi token, không gửi IP. Không hỏi được thì coi như không qua. */
export const verifyTurnstile = async (token: string, secretKey: string) => {
  let result: {success?: unknown; 'error-codes'?: unknown} | null;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({secret: secretKey, response: token}), signal: AbortSignal.timeout(10_000),
    });
    result = await response.json() as typeof result;
    if (response.ok && result?.success === true) return;
  } catch (error) {
    console.error(`Không hỏi được Turnstile: ${error instanceof Error ? error.message : String(error)}`);
    result = null;
  }
  const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'].map(String) : [];
  if (codes.length && codes.every(code => TOKEN_ERRORS.includes(code))) {
    throw new UserError('Phần kiểm tra chống spam không hợp lệ hoặc đã hết hạn. Chờ nó chạy lại rồi gửi lần nữa.', {status: 403});
  }
  if (result) console.error(`Turnstile từ chối: ${codes.join(', ') || 'không rõ lý do'}`);
  throw new UserError('Chưa kiểm tra được chống spam nên chưa nhận. Thử lại sau ít phút.', {status: 503});
};
