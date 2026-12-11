import type {Layout} from './layouts.ts';

/** Vị trí và cỡ tính theo 1u. `half` là nửa nghiêng của phím Alice. `isNumpad`: phím số bên phải của 1800, in một tầng chữ. */
export interface Key { x: number; y: number; w: number; h: number; label: string; isModifier: boolean; half?: 'left' | 'right'; isNumpad?: true }

/** Mỗi hàng là chuỗi "nhãn:rộng" cách nhau bởi khoảng trắng; "_:rộng" là chỗ trống. */
const row = (y: number, spec: string, x0 = 0, allModifiers = false, half?: Key['half']): Key[] => {
  let x = x0;
  const keys: Key[] = [];
  for (const part of spec.split(' ')) {
    const colon = part.lastIndexOf(':');
    const label = colon > 0 ? part.slice(0, colon) : part;
    const w = colon > 0 ? Number(part.slice(colon + 1)) : 1;
    if (label !== '_') {
      const isModifier = allModifiers || (w !== 1 && w < 6 && label !== 'Space') || /^(Alt|Fn|Ctrl|Win)$/.test(label);
      keys.push({x, y, w, h: 1, label, isModifier, half});
    }
    x += w;
  }
  return keys;
};

const block = (y: number, shiftRow: string, bottomRow: string): Key[] => [
  ...row(y, 'Esc 1 2 3 4 5 6 7 8 9 0 - = Back:2'),
  ...row(y + 1, 'Tab:1.5 Q W E R T Y U I O P [ ] \\:1.5'),
  ...row(y + 2, "Caps:1.75 A S D F G H J K L ; ' Enter:2.25"),
  ...row(y + 3, shiftRow),
  ...row(y + 4, bottomRow),
];
const withBacktick = (keys: Key[]) => keys.map(k => (k.label === 'Esc' ? {...k, label: '`'} : k));
const numpad = (keys: Key[]) => keys.map(k => ({...k, isNumpad: true as const}));

const SHIFT = 'Shift:2.25 Z X C V B N M , . / Shift:2.75';
const BOTTOM = 'Ctrl:1.25 Win:1.25 Alt:1.25 Space:6.25 Alt:1.25 Win:1.25 Fn:1.25 Ctrl:1.25';
const SHIFT_65 = 'Shift:2.25 Z X C V B N M , . / Shift:1.75';
const BOTTOM_65 = 'Ctrl:1.25 Win:1.25 Alt:1.25 Space:6.25 Alt Fn Ctrl';

const tkl: Key[] = [
  ...row(0, 'Esc _ F1 F2 F3 F4 _:0.5 F5 F6 F7 F8 _:0.5 F9 F10 F11 F12 _:0.25 Prt Scr Pau', 0, true),
  ...withBacktick(block(1.25, SHIFT, BOTTOM)),
  ...row(1.25, 'Ins Home PgUp', 15.25, true), ...row(2.25, 'Del End PgDn', 15.25, true),
  ...row(4.25, '↑', 16.25, true), ...row(5.25, '← ↓ →', 15.25, true),
];

export const KEYS: Record<Layout, Key[]> = {
  '60': block(0, SHIFT, BOTTOM),
  '65': [
    ...block(0, SHIFT_65, BOTTOM_65),
    ...row(0, 'Home', 15, true), ...row(1, 'Del', 15, true), ...row(2, 'PgUp', 15, true), ...row(3, '↑ PgDn', 14, true), ...row(4, '← ↓ →', 13, true),
  ],
  '75': [
    ...row(0, 'Esc F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 Prt Ins Del', 0, true),
    ...withBacktick(block(1, SHIFT_65, BOTTOM_65)),
    ...row(1, 'Home', 15, true), ...row(2, 'PgUp', 15, true), ...row(3, 'PgDn', 15, true), ...row(4, '↑ End', 14, true), ...row(5, '← ↓ →', 13, true),
  ],
  TKL: tkl,
  '1800': [
    ...tkl,
    ...numpad([
      ...row(1.25, 'Num / * -', 18.5, true), ...row(2.25, '7 8 9', 18.5), ...row(3.25, '4 5 6', 18.5), ...row(4.25, '1 2 3', 18.5), ...row(5.25, '0:2 .', 18.5),
      {x: 21.5, y: 2.25, w: 1, h: 2, label: '+', isModifier: true}, {x: 21.5, y: 4.25, w: 1, h: 2, label: 'Ent', isModifier: true},
    ]),
  ],
  Alice: [
    ...row(0.4, 'Esc', 0, true), ...row(1.4, 'PgUp', 0, true), ...row(2.4, 'PgDn', 0, true),
    ...row(0, '` 1 2 3 4 5 6', 1.5, false, 'left'), ...row(1, 'Tab:1.5 Q W E R T', 1.5, false, 'left'), ...row(2, 'Caps:1.75 A S D F G', 1.5, false, 'left'),
    ...row(3, 'Shift:2.25 Z X C V B', 1.5, false, 'left'), ...row(4, 'Ctrl:1.5 _:1.25 Alt:1.5 Space:2 Fn:1.25', 1.5, false, 'left'),
    ...row(0, '7 8 9 0 - = Back:2', 10.6, false, 'right'), ...row(1, 'Y U I O P [ ] \\:1.5', 10.1, false, 'right'), ...row(2, "H J K L ; ' Enter:2.25", 10.35, false, 'right'),
    ...row(3, 'B N M , . / Shift:1.75', 9.85, false, 'right'), ...row(4, 'Space:2.75 Alt:1.5 _:1.75 Ctrl:1.5', 9.85, false, 'right'),
  ],
};

/** Pixel của 1u trong hệ toạ độ SVG. */
export const UNIT = 40;

/** Khung bao cả bàn phím, tính theo 1u: góc trên trái, rộng và cao. */
export const KEY_BOX: Record<Layout, [x: number, y: number, w: number, h: number]> = {
  '60': [0, 0, 15, 5], '65': [0, 0, 16, 5], '75': [0, 0, 16, 6], TKL: [0, 0, 18.25, 6.25], '1800': [0, 0, 22.5, 6.25], Alice: [-0.2, -0.2, 17.5, 6.7],
};
export const viewBox = (layout: Layout) => KEY_BOX[layout].map(n => n * UNIT).join(' ');

/** Mỗi nửa phím Alice xoay `deg` độ quanh điểm (x, y) tính theo 1u; nửa phải dịch `shift` theo chiều ngang trước. */
export const HALF_TURN = {left: {x: 1.5, y: 0, deg: 9, shift: 0}, right: {x: 18.6, y: 0, deg: -9, shift: -1.9}} as const;
export const HALF_TRANSFORM = {
  left: `rotate(${HALF_TURN.left.deg} ${HALF_TURN.left.x * UNIT} ${HALF_TURN.left.y * UNIT})`,
  right: `translate(${HALF_TURN.right.shift * UNIT} 0) rotate(${HALF_TURN.right.deg} ${HALF_TURN.right.x * UNIT} ${HALF_TURN.right.y * UNIT})`,
};

export type KeyTone = 'accent' | 'modifier' | 'alpha';
export const keyTone = (k: Key): KeyTone => (k.label === 'Esc' || k.label === 'Enter' ? 'accent' : k.isModifier ? 'modifier' : 'alpha');

/** Thân phím và mặt phím trong file hình có sẵn, khớp `legend`, `cap-60` và `accent` của theme. */
export const KEY_COLORS: Record<KeyTone, {base: string; top: string}> = {
  alpha: {base: '#b6b7ba', top: '#f6f6f4'},
  modifier: {base: '#b48608', top: '#f7c62f'},
  accent: {base: '#86200d', top: '#cf3418'},
};

export const keyRects = (k: Key) => ({
  base: {x: k.x * UNIT + 1, y: k.y * UNIT + 1, width: k.w * UNIT - 2, height: k.h * UNIT - 2},
  top: {x: k.x * UNIT + 5, y: k.y * UNIT + 3, width: k.w * UNIT - 10, height: k.h * UNIT - 11},
});
