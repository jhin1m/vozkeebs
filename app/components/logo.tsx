import {MARK_LETTER, MARK_SKIRT, MARK_TOP, MARK_VIEW_BOX} from '../lib/logo';

/** Riêng phím Esc, cho chỗ đã có tên web bên cạnh. Chỗ dùng phải tự có tên cho trình đọc màn hình. */
export const LogoMark = () => (
  <svg className="logo-mark" viewBox={MARK_VIEW_BOX} aria-hidden="true">
    <rect className="logo-skirt" {...MARK_SKIRT} />
    <rect className="logo-top" {...MARK_TOP} />
    <path className="logo-letter" d={MARK_LETTER} />
  </svg>
);

/** Tên web đầy đủ, chữ theo màu chữ xung quanh. */
export const Logo = () => <span className="logo" aria-hidden="true"><LogoMark /><span>vozkeebs</span></span>;
