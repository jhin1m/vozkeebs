import {HALF_TRANSFORM, type Key, keyRects, KEYS, keyTone, UNIT, viewBox} from '../lib/keyboard-keys';
import type {Layout} from '../lib/layouts';

/** Bàn phím bấm được ở đầu trang Phím. Chỗ khác dùng file SVG có sẵn cho HTML nhẹ. */
export function KeyboardDrawing({layout, pressed, onKey}: {layout: Layout; pressed: string | null; onKey: (label: string) => void}) {
  const draw = (k: Key, i: number) => {
    const {base, top} = keyRects(k);
    return (
      <g key={i} className={`kc kc-${keyTone(k)}${pressed === k.label.toLowerCase() ? ' kc-down' : ''}`} onClick={() => onKey(k.label)}>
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
    </svg>
  );
}
