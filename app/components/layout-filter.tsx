import type {LayoutChoice, LayoutCounts} from '../lib/board-filters';
import {layoutClass, layoutLabel, LAYOUTS} from '../lib/layouts';
import {KeyPicker} from './key-picker';

/** Hàng chip chọn layout của trang Phím và Bảng giá, mỗi chip một chấm màu của layout và số phím. */
export const LayoutFilter = ({counts, value, onChange}: {counts: LayoutCounts; value: LayoutChoice; onChange: (layout: LayoutChoice) => void}) => (
  <KeyPicker label="Chọn layout" value={value} onChange={onChange}
    options={(['all', ...LAYOUTS] as const).map(id => ({id, label: id === 'all' ? 'Tất cả' : layoutLabel[id], count: counts[id], className: id === 'all' ? undefined : layoutClass(id)}))} />
);
