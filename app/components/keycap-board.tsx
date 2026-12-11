import {useMemo} from 'react';
import type {Colorway} from '../lib/keycap-colors';
import {renderKeyboard, unitFor} from '../lib/keycap-render';
import {type Layout, layoutLabel} from '../lib/layouts';

/**
 * Bàn phím vẽ bằng SVG, keycap tô theo một bộ màu. Rộng tối đa bằng cỡ thật của hình rồi co theo khung chứa.
 * Màu keycap là dữ liệu nên nằm thẳng trên từng hình; font chữ trên phím đặt ở `.keycap-board` trong CSS.
 */
export function KeycapBoard({layout, colors, label}: {layout: Layout; colors: Colorway; label?: string}) {
  const drawing = useMemo(() => renderKeyboard({layout, colors, unit: unitFor(layout)}), [layout, colors]);
  return (
    <svg className="keycap-board" viewBox={`0 0 ${drawing.width} ${drawing.height}`} width={drawing.width} height={drawing.height}
      role="img" aria-label={label ?? `Bàn phím ${layoutLabel[layout]} tô theo bộ keycap đang chọn`}>
      {drawing.parts.map((part, i) => (
        <g key={i}>
          {part.polygons.map((p, j) => <polygon key={j} points={p.points} fill={p.fill} style={p.blur ? {filter: `blur(${p.blur}px)`} : undefined} />)}
          {part.legends.map((t, j) => (
            <text key={`t${j}`} transform={t.transform} x={t.x} y={t.y} fill={t.fill} fontSize={t.size} textAnchor={t.isCentered ? 'middle' : undefined}>{t.text}</text>
          ))}
        </g>
      ))}
    </svg>
  );
}
