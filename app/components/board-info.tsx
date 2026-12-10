import {Icon} from '@astryxdesign/core/Icon';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import type {SPEC_FIELDS} from '../lib/fields';
import {type Layout, layoutLabel} from '../lib/layouts';
import type {PriceRange} from '../lib/price';
import {AngleIcon, ChipIcon, CubeIcon, GemIcon, KeyboardIcon, LayersIcon, PlateIcon, TruckIcon, WeightIcon} from './icons';
import {LayoutCap} from './layout-cap';
import {PriceCompare} from './price-compare';

interface Info {
  name: string; maker: string; layout: Layout; mounting: string | null; shipYears: string | null;
  notes: string[]; isRare: boolean; retail: PriceRange | null; market: PriceRange | null;
}

export type Spec = {name: (typeof SPEC_FIELDS)[number]; label: string; text: string};

const specIcon = {typingAngle: AngleIcon, caseMaterial: CubeIcon, weight: WeightIcon, pcb: ChipIcon, plate: PlateIcon} satisfies Record<Spec['name'], unknown>;

/** `pending`: mới có phần thông tin của danh sách, câu này hiện ở chỗ năm trả hàng. `specs`: thông số thêm, chỉ có ở trang riêng để hộp xem nhanh vẫn gọn. */
export function BoardInfo({board: b, heading: H, pending, specs = []}: {board: Info; heading: 'h1' | 'h2'; pending?: string | undefined; specs?: Spec[]}) {
  return (
    <div className="info">
      <div>
        <p className="info-tags"><LayoutCap layout={b.layout} />{b.isRare && <span className="rare"><Icon icon={GemIcon} size="xsm" />Hàng hiếm, có tính sưu tầm</span>}</p>
        <H>{b.name}</H>
        <p className="detail-maker">{b.maker}</p>
      </div>
      <PriceCompare retail={b.retail} market={b.market} />
      {b.notes.length > 0 && <ul className="notes">{b.notes.map(note => <li key={note}>{note}</li>)}</ul>}
      <MetadataList>
        <MetadataListItem label="Layout" icon={<Icon icon={KeyboardIcon} size="sm" />}>{layoutLabel[b.layout]}</MetadataListItem>
        <MetadataListItem label="Mounting" icon={<Icon icon={LayersIcon} size="sm" />}>{b.mounting ?? 'Chưa rõ'}</MetadataListItem>
        <MetadataListItem label="Trả hàng" icon={<Icon icon={TruckIcon} size="sm" />}>{pending ?? b.shipYears ?? 'Chưa rõ'}</MetadataListItem>
        {specs.map(({name, label, text}) => <MetadataListItem key={name} label={label} icon={<Icon icon={specIcon[name]} size="sm" />}>{text}</MetadataListItem>)}
      </MetadataList>
    </div>
  );
}
