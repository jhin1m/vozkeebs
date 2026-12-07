import {TextInput} from '@astryxdesign/core/TextInput';
import type {LayoutChoice, LayoutCounts} from '../lib/board-filters';
import {layoutLabel, LAYOUTS} from '../lib/layouts';
import {KeyPicker} from './key-picker';

/** Ô tìm và hàng nút layout, dùng chung cho trang Phím và Bảng giá. */
export function LayoutFilter({title, counts, q, onType, layout, onLayout}: {
  title: string; counts: LayoutCounts; q: string; onType: (q: string) => void; layout: LayoutChoice; onLayout: (layout: LayoutChoice) => void;
}) {
  return (
    <div className="deck-find">
      <h1>{title}</h1>
      <TextInput label="Tìm phím" isLabelHidden type="search" size="lg" placeholder="kohaku, geonworks, top mount" value={q} onChange={onType} />
      <KeyPicker label="Chọn layout" value={layout} onChange={onLayout}
        options={(['all', ...LAYOUTS] as const).map(id => ({id, label: id === 'all' ? 'Tất cả' : layoutLabel[id], count: counts[id]}))} />
    </div>
  );
}
