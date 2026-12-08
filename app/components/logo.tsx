import {LOGO_CAPS, LOGO_STROKE, LOGO_VIEW_BOX, LOGO_WORD, MARK_VIEW_BOX} from '../lib/logo';

const Caps = () => LOGO_CAPS.map(({color, lip, top}) => (
  <g key={color} className={`logo-${color}`} {...LOGO_STROKE}>
    <path className="logo-lip" d={lip} />
    <path className="logo-top" d={top} />
  </g>
));

/** Tên web đầy đủ, chữ theo màu chữ xung quanh. Chỗ dùng phải tự có tên cho trình đọc màn hình. */
export const Logo = () => <svg className="logo" viewBox={LOGO_VIEW_BOX} aria-hidden="true"><Caps /><path fill="currentColor" d={LOGO_WORD} /></svg>;

/** Riêng chữ V, cho chỗ đã có tên web bên cạnh. */
export const LogoMark = () => <svg className="logo-mark" viewBox={MARK_VIEW_BOX} aria-hidden="true"><Caps /></svg>;
