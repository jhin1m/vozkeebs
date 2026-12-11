import type {CSSProperties} from 'react';
import {type PaletteName, PALETTES, type Swatch} from '../lib/keycap-colors';

interface Props {
  palette: PaletteName;
  /** Hex của màu đang chọn, để đánh dấu ô đó. */
  value: string | null;
  onPick: (swatch: Swatch) => void;
  /** Đang chọn màu cho ô nào, đọc kèm tên từng mẫu màu. */
  label: string;
}

/** Lưới mẫu màu của một bảng mã. Màu là dữ liệu nên ghi thẳng vào từng nút, chữ mã nằm dưới ô màu. */
export function SwatchGrid({palette, value, onPick, label}: Props) {
  return (
    <ul className="swatch-grid" aria-label={label}>
      {Object.entries(PALETTES[palette]).map(([code, hex]) => (
        <li key={code}>
          <button type="button" className="swatch" style={{'--swatch': hex} as CSSProperties} aria-pressed={value === hex}
            aria-label={`${palette} ${code}, ${hex}`} onClick={() => onPick({code: `${palette} ${code}`, hex})}>
            {code}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Ô màu nhỏ đứng trước tên mã. */
export function ColorChip({hex}: {hex: string | null}) {
  return <span className="color-chip" style={{'--swatch': hex ?? 'transparent'} as CSSProperties} data-empty={hex ? undefined : true} aria-hidden="true" />;
}
