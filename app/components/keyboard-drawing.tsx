import type {CSSProperties} from 'react';
import {HALF_TURN, type Key, KEY_BOX, KEYS} from '../lib/keyboard-keys';
import {type Layout, layoutClass} from '../lib/layouts';

/** Số đoạn của dây xoắn. Dây chạy lên quá mép trên của khung chứa, phần thừa bị cắt đi. */
const COILS = 48;
const ACCENT_KEYS = new Set(['Enter', 'Ent', '↑', '←', '↓', '→']);

/** Esc đỏ, Enter và phím mũi tên mang màu layout, mod màu than, alpha màu kem. */
const toneOf = (k: Key) => (k.label === 'Esc' ? 'is-esc' : ACCENT_KEYS.has(k.label) ? 'is-accent' : k.isModifier ? 'is-mod' : '');
const legendOf = (k: Key) => (k.label === 'Space' ? '' : k.label);

/** Một phím trên plate. Vị trí và cỡ tính theo 1u trong CSS; phím ráp vào theo làn sóng chéo từ góc trên trái. */
function Keycap({k, box, typed, pressed, onKey}: {k: Key; box: readonly number[]; typed: string; pressed: string | null; onKey: (label: string) => void}) {
  const label = k.label.toLowerCase();
  const isTyped = label.length === 1 && typed.includes(label);
  const style = {'--x': k.x - box[0]!, '--y': k.y - box[1]!, '--w': k.w, '--h': k.h, '--delay': `${Math.round((k.x + k.y * 2) * 13)}ms`} as CSSProperties;
  return (
    <span className="kb-key" style={style} onClick={() => onKey(k.label)}>
      <span className={['kb-cap', toneOf(k), isTyped && 'is-on', pressed === label && 'is-down'].filter(Boolean).join(' ')}>{legendOf(k)}</span>
    </span>
  );
}

/**
 * Bàn phím custom ở đầu trang Phím: vỏ nhôm nghiêng, plate tối, keycap kiểu GMK, huy hiệu đồng ghi layout, đèn và dây xoắn cùng màu layout.
 * Phím đã gõ trong ô tìm thì sáng lên, phím vừa bấm thì lún xuống. Chỉ để nhìn và bấm bằng chuột: ô tìm ngay dưới là chỗ gõ thật.
 * Truyền `key` theo layout để các phím ráp lại khi đổi.
 */
export function KeyboardDrawing({layout, typed, pressed, onKey}: {layout: Layout; typed: string; pressed: string | null; onKey: (label: string) => void}) {
  const box = KEY_BOX[layout];
  const keys = KEYS[layout];
  const draw = (list: Key[]) => list.map((k, i) => <Keycap key={i} k={k} box={box} typed={typed.toLowerCase()} pressed={pressed} onKey={onKey} />);
  return (
    <div className={`kb ${layoutClass(layout)}`} style={{'--wu': box[2], '--hu': box[3]} as CSSProperties} aria-hidden="true">
      <span className="kb-cable">{Array.from({length: COILS}, (_, i) => <i key={i} className="kb-coil" />)}<i className="kb-sleeve" /><i className="kb-plug" /><i className="kb-sleeve" /><i /><i className="kb-tip" /></span>
      <div className="kb-case">
        <span className="kb-badge"><span className="kb-led" /><span className="kb-plate">VK·{layout.toUpperCase()}</span></span>
        <div className="kb-keys">
          {draw(keys.filter(k => !k.half))}
          {(['left', 'right'] as const).map(half => {
            const part = keys.filter(k => k.half === half);
            if (!part.length) return null;
            const turn = HALF_TURN[half];
            return <div key={half} className="kb-half" style={{'--ox': turn.x - box[0]!, '--oy': turn.y - box[1]!, '--shift': turn.shift, '--turn': `${turn.deg}deg`} as CSSProperties}>{draw(part)}</div>;
          })}
        </div>
      </div>
    </div>
  );
}
