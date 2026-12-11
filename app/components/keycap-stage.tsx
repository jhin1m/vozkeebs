import type {CSSProperties} from 'react';
import {type Colorway, mixWhite} from '../lib/keycap-colors';
import type {Layout} from '../lib/layouts';
import {KeycapBoard} from './keycap-board';

/** Bàn phím đặt trên nền là màu accent pha trắng, như ảnh render của bộ keycap. Nền là dữ liệu của bộ màu nên ghi inline. */
export function KeycapStage({layout, colors, label}: {layout: Layout; colors: Colorway; label?: string}) {
  return (
    <figure className="keycap-stage" style={{'--stage': mixWhite(colors.accent.bg.hex, 0.55)} as CSSProperties}>
      <KeycapBoard layout={layout} colors={colors} {...(label ? {label} : {})} />
    </figure>
  );
}
