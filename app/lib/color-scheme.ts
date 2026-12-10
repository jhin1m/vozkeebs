/**
 * Chế độ sáng hoặc tối người xem tự chọn. Không chọn thì theo máy.
 * Lựa chọn nằm ở `data-scheme` của `<html>` (CSS ở app/app.css đổi `color-scheme` theo nó) và trong localStorage.
 * `SCHEME_SCRIPT` chạy trong `<head>` trước khi vẽ, để trang không nháy sang chế độ kia lúc tải.
 */
export type Scheme = 'light' | 'dark';

const STORE_KEY = 'vozkeebs-scheme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export const SCHEME_SCRIPT = `try{var s=localStorage.getItem('${STORE_KEY}');if(s==='light'||s==='dark')document.documentElement.dataset.scheme=s}catch(e){}`;

const listeners = new Set<() => void>();
const systemScheme = (): Scheme => (matchMedia(DARK_QUERY).matches ? 'dark' : 'light');

export const currentScheme = (): Scheme => {
  const chosen = document.documentElement.dataset.scheme;
  return chosen === 'light' || chosen === 'dark' ? chosen : systemScheme();
};

export const subscribeScheme = (listener: () => void) => {
  const query = matchMedia(DARK_QUERY);
  listeners.add(listener);
  query.addEventListener('change', listener);
  return () => { listeners.delete(listener); query.removeEventListener('change', listener); };
};

/** Chọn trùng với máy thì bỏ lựa chọn, để trang lại theo máy khi máy đổi chế độ. */
export const chooseScheme = (scheme: Scheme) => {
  const isSystem = scheme === systemScheme();
  const root = document.documentElement;
  if (isSystem) delete root.dataset.scheme;
  else root.dataset.scheme = scheme;
  try {
    if (isSystem) localStorage.removeItem(STORE_KEY);
    else localStorage.setItem(STORE_KEY, scheme);
  } catch {
    // Trình duyệt chặn localStorage thì lựa chọn chỉ giữ tới khi tải lại.
  }
  listeners.forEach(listener => listener());
};
