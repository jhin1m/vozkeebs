import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {boardChange} from '../lib/board-summary';
import {type Layout, layoutLabel} from '../lib/layouts';
import {changeText, changeTone, type PriceRange, rangeText} from '../lib/price';

export interface BoardDetails {
  name: string; maker: string; layout: Layout; mounting: string | null; shipYears: string | null;
  notes: string[]; isRare: boolean; retail: PriceRange | null; market: PriceRange | null;
}

/** Chỉ hai mức đáng chú ý có màu: đắt hơn retail từ 50%, và rẻ hơn retail quá 5%. */
export const changeClass = (change: number | null) => ({up: 'gap-up', down: 'gap-down', plain: ''})[changeTone(change)];

export function BoardInfo({board: b, heading: H}: {board: BoardDetails; heading: 'h1' | 'h2'}) {
  const change = boardChange(b);
  return (
    <div className="info">
      <div>
        <H><span className={b.isRare ? 'rare' : undefined}>{b.name}</span></H>
        <p className="detail-maker">{b.maker}{b.isRare && '. Hàng hiếm, có tính sưu tầm.'}</p>
      </div>
      <dl className="prices">
        <div><dt>Retail</dt><dd>{rangeText(b.retail)}</dd></div>
        <div><dt>Giá chợ</dt><dd>{rangeText(b.market)}</dd></div>
        {change !== null && <div><dt>Chênh</dt><dd className={changeClass(change)}>{changeText(change)}</dd></div>}
      </dl>
      {b.notes.length > 0 && <ul className="notes">{b.notes.map(note => <li key={note}>{note}</li>)}</ul>}
      <MetadataList>
        <MetadataListItem label="Layout">{layoutLabel[b.layout]}</MetadataListItem>
        <MetadataListItem label="Mounting">{b.mounting ?? 'Chưa rõ'}</MetadataListItem>
        <MetadataListItem label="Trả hàng">{b.shipYears ?? 'Chưa rõ'}</MetadataListItem>
      </MetadataList>
    </div>
  );
}
