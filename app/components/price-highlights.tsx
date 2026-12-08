import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath} from '../lib/links';
import {changeText, rangeText} from '../lib/price';
import {Cover} from './photo';
import {onPlainClick} from './plain-click';

/** Ba phím đầu của cách xem đang chọn, trên dải đầu trang Bảng giá. */
export function PriceHighlights({title, boards, onOpen}: {title: string; boards: BoardSummary[]; onOpen: (board: BoardSummary) => void}) {
  return (
    <section className="tops">
      <h2>{title}</h2>
      <ol>{boards.map(b => (
        <li key={b.slug}><a href={boardPath(b.slug)} onClick={onPlainClick(() => onOpen(b))}>
          <Cover file={b.cover} alt="" layout={b.layout} isEager />
          <span><b>{shortName(b.name)}</b><span>Retail {rangeText(b.retail)}</span><span>Giá chợ {rangeText(b.market)}</span></span>
          <strong>{changeText(boardChange(b))}</strong>
        </a></li>))}</ol>
    </section>
  );
}
