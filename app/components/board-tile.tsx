import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath} from '../lib/links';
import {changeText, rangeText} from '../lib/price';
import {Cover} from './photo';
import {onPlainClick} from './plain-click';

export function BoardTile({board: b, isEager, onOpen}: {board: BoardSummary; isEager: boolean; onOpen: (board: BoardSummary) => void}) {
  const name = shortName(b.name);
  const change = boardChange(b);
  return (
    <a className="tile" href={boardPath(b.slug)} onClick={onPlainClick(() => onOpen(b))}>
      <Cover file={b.cover} alt={`${name} của ${b.maker}`} layout={b.layout} isEager={isEager} />
      <span className="tile-name">{name}</span>
      <span className="tile-maker">{b.maker}</span>
      <span className="tile-price"><b>{rangeText(b.market ?? b.retail)}</b>{change !== null && <span>{changeText(change)} so với retail</span>}</span>
    </a>
  );
}
