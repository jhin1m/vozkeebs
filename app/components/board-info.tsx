import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {type Layout, layoutLabel} from '../lib/layouts';
import type {PriceRange} from '../lib/price';
import {LayoutCap} from './layout-cap';
import {PriceCompare} from './price-compare';

interface Info {
  name: string; maker: string; layout: Layout; mounting: string | null; shipYears: string | null;
  notes: string[]; isRare: boolean; retail: PriceRange | null; market: PriceRange | null;
}

/** `pending`: mới có phần thông tin của danh sách, câu này hiện ở chỗ năm trả hàng. `specs`: thông số thêm, chỉ có ở trang riêng để hộp xem nhanh vẫn gọn. */
export function BoardInfo({board: b, heading: H, pending, specs = []}: {board: Info; heading: 'h1' | 'h2'; pending?: string | undefined; specs?: {label: string; text: string}[]}) {
  return (
    <div className="info">
      <div>
        <p className="info-tags"><LayoutCap layout={b.layout} />{b.isRare && <span className="rare">Hàng hiếm, có tính sưu tầm</span>}</p>
        <H>{b.name}</H>
        <p className="detail-maker">{b.maker}</p>
      </div>
      <PriceCompare retail={b.retail} market={b.market} />
      {b.notes.length > 0 && <ul className="notes">{b.notes.map(note => <li key={note}>{note}</li>)}</ul>}
      <MetadataList>
        <MetadataListItem label="Layout">{layoutLabel[b.layout]}</MetadataListItem>
        <MetadataListItem label="Mounting">{b.mounting ?? 'Chưa rõ'}</MetadataListItem>
        <MetadataListItem label="Trả hàng">{pending ?? b.shipYears ?? 'Chưa rõ'}</MetadataListItem>
        {specs.map(({label, text}) => <MetadataListItem key={label} label={label}>{text}</MetadataListItem>)}
      </MetadataList>
    </div>
  );
}
