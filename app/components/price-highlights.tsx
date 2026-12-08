import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath} from '../lib/links';
import {changeText, rangeText} from '../lib/price';
import type {OpenBoard} from '../lib/use-quick-view';
import {Cover} from './photo';
import {onPlainClick} from './plain-click';

/** Ba phím đầu của cách xem đang chọn, trên dải đầu trang Bảng giá. `key` theo danh sách để ba phím mới trượt vào lại. */
export function PriceHighlights({title, boards, onOpen}: {title: string; boards: BoardSummary[]; onOpen: OpenBoard}) {
  return (
    <section className="tops">
      <h2>{title}</h2>
      <ol key={boards.map(b => b.slug).join()}>{boards.map(b => (
        <li key={b.slug}><a href={boardPath(b.slug)} onClick={onPlainClick(source => onOpen(b, source))}>
          <Cover file={b.cover} alt="" layout={b.layout} isEager />
          <span><b>{shortName(b.name)}</b><span>Retail {rangeText(b.retail)}</span><span>Giá chợ {rangeText(b.market)}</span></span>
          <strong>{changeText(boardChange(b))}</strong>
        </a></li>))}</ol>
    </section>
  );
}
