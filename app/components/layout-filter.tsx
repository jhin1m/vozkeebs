import {TextInput} from '@astryxdesign/core/TextInput';
import type {ReactNode} from 'react';
import type {LayoutChoice, LayoutCounts} from '../lib/board-filters';
import {layoutClass, layoutLabel, LAYOUTS} from '../lib/layouts';
import {KeyPicker} from './key-picker';

/** Dải đầu trang Phím và Bảng giá: tiêu đề, ô tìm, hình ở bên phải và hàng keycap layout. */
export function LayoutFilter({title, lead, children, counts, q, onType, layout, onLayout}: {
  title: string; lead?: string; children?: ReactNode; counts: LayoutCounts; q: string; onType: (q: string) => void; layout: LayoutChoice; onLayout: (layout: LayoutChoice) => void;
}) {
  return (
    <section className="band deck">
      <div className="deck-text">
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
        <TextInput label="Tìm phím" isLabelHidden type="search" size="lg" startIcon="search" placeholder="kohaku, orbit, neo65cp" value={q} onChange={onType} />
      </div>
      {children}
      <KeyPicker label="Chọn layout" value={layout} onChange={onLayout}
        options={(['all', ...LAYOUTS] as const).map(id => ({id, label: id === 'all' ? 'Tất cả' : layoutLabel[id], count: counts[id], className: id === 'all' ? undefined : layoutClass(id)}))} />
    </section>
  );
}
