export const boardPath = (slug: string) => `/phim/${slug}`;
export const articlePath = (slug: string) => `/bai-viet/${slug}`;
export const projectPath = (topicId: number) => `/ic-gb/${topicId}`;
/** Trang 404 của bản tĩnh, server tĩnh trả nó cho mọi đường dẫn không có file. */
export const NOT_FOUND_PATH = '/404.html';
export const BOARDS_JSON = '/api/boards.json';
