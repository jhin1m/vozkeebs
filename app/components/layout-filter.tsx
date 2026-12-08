import {TextInput} from '@astryxdesign/core/TextInput';
import type {ReactNode} from 'react';
import type {LayoutChoice, LayoutCounts} from '../lib/board-filters';
import {layoutClass, layoutLabel, LAYOUTS} from '../lib/layouts';
import {KeyPicker} from './key-picker';
import {type KeyPress, Signals} from './signals';

/** Dải đầu trang Phím và Bảng giá: tiêu đề, ô tìm, hình ở bên phải và hàng keycap layout. */
export function LayoutFilter({title, lead, children, counts, q, onType, layout, onLayout, placeholder = 'kohaku, orbit, neo65cp', press}: {
  title: string; lead?: string; children?: ReactNode; counts: LayoutCounts; q: string; onType: (q: string) => void; layout: LayoutChoice; onLayout: (layout: LayoutChoice) => void;
  placeholder?: string; press?: KeyPress | null;
}) {
  return (
    <section className="band deck">
      <Signals press={press} layout={layout === 'all' ? undefined : layout} />
      <div className="deck-text">
        <h1>{title}</h1>
        {lead && <p>{lead}</p>}
        <TextInput label="Tìm phím" isLabelHidden type="search" size="lg" startIcon="search" placeholder={placeholder} value={q} onChange={onType} />
      </div>
      {children}
      <KeyPicker label="Chọn layout" value={layout} onChange={onLayout}
        options={(['all', ...LAYOUTS] as const).map(id => ({id, label: id === 'all' ? 'Tất cả' : layoutLabel[id], count: counts[id], className: id === 'all' ? undefined : layoutClass(id)}))} />
    </section>
  );
}
