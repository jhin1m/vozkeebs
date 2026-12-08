import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath} from '../lib/links';
import {changeVsRetail, rangeText} from '../lib/price';
import {LayoutCap} from './layout-cap';
import {Cover} from './photo';
import {onPlainClick} from './plain-click';
import {changeClass} from './price-compare';

/** `isBig` là thẻ lớn đầu danh sách. */
export function BoardTile({board: b, isEager, isBig, onOpen}: {board: BoardSummary; isEager: boolean; isBig: boolean; onOpen: (board: BoardSummary) => void}) {
  const name = shortName(b.name);
  const change = boardChange(b);
  return (
    <a className={isBig ? 'tile tile-big' : 'tile'} href={boardPath(b.slug)} onClick={onPlainClick(() => onOpen(b))}>
      <Cover file={b.cover} alt={`${name} của ${b.maker}`} layout={b.layout} isEager={isEager} isLarge={isBig} />
      <LayoutCap layout={b.layout} />
      <span className="tile-name">{name}</span>
      <span className="tile-maker">{b.maker}</span>
      <span className="tile-price"><b>{rangeText(b.market ?? b.retail)}</b>{change !== null && <span className={changeClass(change)}>{changeVsRetail(change)}</span>}</span>
    </a>
  );
}
