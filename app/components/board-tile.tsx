import {useState} from 'react';
import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {imageUrl} from '../lib/image-url';
import {layoutClass} from '../lib/layouts';
import {boardPath} from '../lib/links';
import {changeVsRetail, rangeText} from '../lib/price';
import type {OpenBoard} from '../lib/use-quick-view';
import {LayoutCap} from './layout-cap';
import {Cover, largeFileOf} from './photo';
import {onPlainClick} from './plain-click';
import {changeClass} from './price-compare';

/** Ảnh thứ hai, chỉ tải khi người xem đưa chuột hoặc Tab tới thẻ, và chỉ hiện khi đã tải xong. */
function SecondPhoto({file}: {file: string}) {
  const [isLoaded, setIsLoaded] = useState(false);
  return <img className={isLoaded ? 'tile-second is-loaded' : 'tile-second'} src={imageUrl(file)} alt="" onLoad={() => setIsLoaded(true)} />;
}

/** `isBig` là thẻ lớn, chiếm hai cột và hai hàng. Không có `onOpen` thì bấm là sang trang của phím. */
export function BoardTile({board: b, isEager = false, isBig = false, onOpen}: {board: BoardSummary; isEager?: boolean; isBig?: boolean; onOpen?: OpenBoard}) {
  const name = shortName(b.name);
  const change = boardChange(b);
  const [isNear, setIsNear] = useState(false);
  return (
    <a className={`tile ${layoutClass(b.layout)}${isBig ? ' tile-big' : ''}`} href={boardPath(b.slug)} onClick={onOpen && onPlainClick(source => onOpen(b, source))}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setIsNear(true); }} onFocus={() => setIsNear(true)}>
      <span className="tile-photo">
        <Cover file={b.cover} alt={`${name} của ${b.maker}`} layout={b.layout} isEager={isEager} isLarge={isBig} />
        {isNear && b.secondPhoto && <SecondPhoto file={isBig ? largeFileOf(b.secondPhoto) : b.secondPhoto} />}
      </span>
      <LayoutCap layout={b.layout} />
      <span className="tile-name">{name}</span>
      <span className="tile-maker">{b.maker}</span>
      <span className="tile-price"><b>{rangeText(b.market ?? b.retail)}</b>{change !== null && <span className={changeClass(change)}>{changeVsRetail(change)}</span>}</span>
      {b.market && b.retail && <span className="tile-retail">Retail {rangeText(b.retail)}</span>}
    </a>
  );
}
