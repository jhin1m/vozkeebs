import {type CSSProperties, useEffect, useRef, useState} from 'react';
import {HALF_TRANSFORM, type Key, keyRects, KEYS, keyTone, UNIT, viewBox} from '../lib/keyboard-keys';
import type {Layout} from '../lib/layouts';
import type {KeyPress} from './signals';

const MAX_RIPPLES = 6;
const isKey = (k: Key, label: string) => k.label.toLowerCase() === label;
/** Hàng của phím trên hình; phím không có trên layout này thì coi như ở hàng giữa. */
export const rowOf = (layout: Layout, label: string) => Math.round(KEYS[layout].find(k => isKey(k, label))?.y ?? 2);

/** Phím ráp vào theo làn sóng chéo từ góc trên trái; tổng thời gian trễ dưới nửa giây ở mọi layout. */
const delayOf = (k: Key) => ({'--delay': `${Math.round((k.x + k.y * 2) * 13)}ms`}) as CSSProperties;

/** Vòng sáng lan ra từ phím vừa bấm. */
function Ripples({layout, press}: {layout: Layout; press: KeyPress | null}) {
  const [list, setList] = useState<{id: number; at: Key}[]>([]);
  // Đổi layout thì hình được dựng lại, lần bấm trước đó không tính nữa.
  const old = useRef(press);
  useEffect(() => {
    const at = press && press !== old.current && KEYS[layout].find(k => isKey(k, press.key));
    if (at) setList(before => [...before, {id: (before.at(-1)?.id ?? 0) + 1, at}].slice(-MAX_RIPPLES));
  }, [press]);
  return list.map(({id, at}) => (
    <g key={id} transform={at.half && HALF_TRANSFORM[at.half]}><circle className="ripple" cx={(at.x + at.w / 2) * UNIT} cy={(at.y + at.h / 2) * UNIT} r={UNIT * 5} /></g>));
}

/** Bàn phím bấm được ở đầu trang Phím, truyền `key` theo layout để ráp lại khi đổi. Chỗ khác dùng file SVG có sẵn cho HTML nhẹ. */
export function KeyboardDrawing({layout, isDown, press, onKey}: {layout: Layout; isDown: boolean; press: KeyPress | null; onKey: (label: string) => void}) {
  const draw = (k: Key, i: number) => {
    const {base, top} = keyRects(k);
    return (
      <g key={i} className={`kc kc-${keyTone(k)}${isDown && press && isKey(k, press.key) ? ' kc-down' : ''}`} style={delayOf(k)} onClick={() => onKey(k.label)}>
        <rect className="kc-base" {...base} rx={4} />
        <rect className="kc-top" {...top} rx={4} />
        {k.label.length === 1 && <text className="kc-leg" x={k.x * UNIT + 10} y={k.y * UNIT + 22} fontSize={18}>{k.label}</text>}
      </g>
    );
  };
  const keys = KEYS[layout];
  return (
    <svg className="kbd" viewBox={viewBox(layout)} aria-hidden="true">
      {keys.filter(k => !k.half).map(draw)}
      {(['left', 'right'] as const).map(half => keys.some(k => k.half === half)
        && <g key={half} transform={HALF_TRANSFORM[half]}>{keys.filter(k => k.half === half).map(draw)}</g>)}
      <Ripples layout={layout} press={press} />
    </svg>
  );
}
