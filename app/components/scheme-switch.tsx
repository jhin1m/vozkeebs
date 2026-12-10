import {useSyncExternalStore} from 'react';
import {chooseScheme, currentScheme, subscribeScheme} from '../lib/color-scheme';

const Sun = ({isSolid = false}: {isSolid?: boolean}) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill={isSolid ? 'currentColor' : 'none'} /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
);
const Moon = ({isSolid = false}: {isSolid?: boolean}) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" fill={isSolid ? 'currentColor' : 'none'} /></svg>
);

/**
 * Công tắc sáng hoặc tối: núm là một keycap trượt qua lại. Vị trí núm do CSS đọc từ chế độ đang dùng,
 * nên trang tĩnh chưa chạy JavaScript cũng vẽ đúng; JavaScript chỉ cần cho `aria-checked` và cú bấm.
 */
export function SchemeSwitch() {
  const scheme = useSyncExternalStore(subscribeScheme, currentScheme, () => null);
  const isDark = scheme === 'dark';
  return (
    <button type="button" className="scheme" role="switch" aria-checked={isDark} aria-label="Nền tối"
      title={isDark ? 'Chuyển sang nền sáng' : 'Chuyển sang nền tối'} onClick={() => chooseScheme(currentScheme() === 'dark' ? 'light' : 'dark')}>
      <span className="scheme-track"><Sun /><Moon /></span>
      <span className="scheme-key"><Sun isSolid /><Moon isSolid /></span>
    </button>
  );
}
