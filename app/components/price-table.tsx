import {Link} from '@astryxdesign/core/Link';
import {Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow} from '@astryxdesign/core/Table';
import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {layoutLabel} from '../lib/layouts';
import {boardPath, SUBMIT_PATH} from '../lib/links';
import {changeText, rangeText} from '../lib/price';
import type {PriceSort, PriceSortKey} from '../lib/price-list';
import {changeClass} from './board-info';
import {onPlainClick} from './plain-click';

const COLUMNS: {key: PriceSortKey; label: string; className?: string}[] = [
  {key: 'ten', label: 'Phím'}, {key: 'retail', label: 'Retail', className: 'pt-num pt-retail'},
  {key: 'cho', label: 'Giá chợ', className: 'pt-num'}, {key: 'chenh', label: 'Chênh', className: 'pt-num'},
];

interface RowProps { hasLayout: boolean; onOpen: (board: BoardSummary) => void }

const BoardName = ({board: b, hasLayout}: {board: BoardSummary; hasLayout: boolean}) => (
  <a className="pt-name" href={boardPath(b.slug)}>{shortName(b.name)}<small>{hasLayout ? `${b.maker}, ${layoutLabel[b.layout]}` : b.maker}</small></a>
);

export function PriceTable({boards, sort, onSort, hasLayout, onOpen}: RowProps & {boards: BoardSummary[]; sort: PriceSort; onSort: (sort: PriceSort) => void}) {
  return (
    <div className="panel pt">
      <Table density="compact" hasHover>
        <TableHeader><TableRow>{COLUMNS.map(({key, label, className}) => {
          const isSorted = sort.key === key;
          const arrow = isSorted && <i aria-hidden="true">{sort.isDescending ? '↓' : '↑'}</i>;
          return (
            <TableHeaderCell key={key} className={className} aria-sort={isSorted ? (sort.isDescending ? 'descending' : 'ascending') : undefined}>
              <button type="button" onClick={() => onSort({key, isDescending: isSorted ? !sort.isDescending : key !== 'ten'})}>
                {key === 'ten' ? <>{label}{arrow}</> : <>{arrow}{label}</>}
              </button>
            </TableHeaderCell>
          );
        })}</TableRow></TableHeader>
        <TableBody>{boards.map(b => {
          const change = boardChange(b);
          return (
            <TableRow key={b.slug} onClick={onPlainClick(() => onOpen(b))}>
              <TableCell><BoardName board={b} hasLayout={hasLayout} /></TableCell>
              <TableCell className="pt-num pt-retail">{rangeText(b.retail)}</TableCell>
              <TableCell className="pt-num">{rangeText(b.market)}</TableCell>
              <TableCell className={`pt-num pt-gap ${changeClass(change)}`}>{changeText(change)}</TableCell>
            </TableRow>
          );
        })}</TableBody>
      </Table>
    </div>
  );
}

/** Phím thiếu retail hoặc giá chợ, không so được nên để riêng. */
export function MissingPrices({boards, isOpen, hasLayout, onOpen}: RowProps & {boards: BoardSummary[]; isOpen: boolean}) {
  return (
    <details key={String(isOpen)} className="panel pt-missing" open={isOpen}>
      <summary>{boards.length} phím chưa đủ giá để so</summary>
      <ul>{boards.map(b => (
        <li key={b.slug} onClick={onPlainClick(() => onOpen(b))}>
          <BoardName board={b} hasLayout={hasLayout} />
          <span>{b.retail ? `Retail ${rangeText(b.retail)}` : b.market ? `Giá chợ ${rangeText(b.market)}` : 'Chưa có giá'}</span>
        </li>))}</ul>
      <p>Biết giá của phím nào ở đây? <Link href={SUBMIT_PATH} hasUnderline>Gửi báo giá</Link></p>
    </details>
  );
}
