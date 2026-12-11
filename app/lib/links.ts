export const boardPath = (slug: string) => `/phim/${slug}`;
export const articlePath = (slug: string) => `/bai-viet/${slug}`;
export const projectPath = (topicId: number) => `/ic-gb/${topicId}`;
/** Trang tự phối màu keycap. `mau` là phối màu dạng `encodeMix`, để link chia sẻ mở ra đúng bộ màu. */
export const MIXER_PATH = '/phoi-mau';
export const mixerUrl = (layout: string, mix: string) => `${MIXER_PATH}?${new URLSearchParams({layout, mau: mix})}`;
/** Form gửi do app trả lời, không có trong bản tĩnh. `TURNSTILE_PARAM` là nơi đặt token chống spam khi gửi. */
export const SUBMIT_PATH = '/submit';
export const submitPath = (slug: string) => `${SUBMIT_PATH}?phim=${slug}`;
export const TURNSTILE_PARAM = 'cf-turnstile-response';
/** Trang 404 của bản tĩnh, server tĩnh trả nó cho mọi đường dẫn không có file. */
export const NOT_FOUND_PATH = '/404.html';
export const BOARDS_JSON = '/api/boards.json';
export const boardJsonPath = (slug: string) => `/api/phim/${slug}.json`;
