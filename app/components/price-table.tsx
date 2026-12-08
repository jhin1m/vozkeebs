import {Link} from '@astryxdesign/core/Link';
import {Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow} from '@astryxdesign/core/Table';
import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath, SUBMIT_PATH} from '../lib/links';
import {changeText, rangeText} from '../lib/price';
import type {PriceSort, PriceSortKey} from '../lib/price-list';
import type {OpenBoard} from '../lib/use-quick-view';
import {LayoutCap} from './layout-cap';
import {Cover} from './photo';
import {onPlainClick} from './plain-click';
import {changeClass} from './price-compare';

const COLUMNS: {key: PriceSortKey; label: string; className?: string}[] = [
  {key: 'ten', label: 'Phím'}, {key: 'retail', label: 'Retail', className: 'pt-num pt-wide'},
  {key: 'cho', label: 'Giá chợ', className: 'pt-num pt-wide'}, {key: 'chenh', label: 'So với retail', className: 'pt-num'},
];

interface RowProps { onOpen: OpenBoard }

/** `hasPrices` ghi hai giá dưới tên, chỉ hiện trên điện thoại vì ở đó không đủ chỗ cho hai cột giá. */
const BoardName = ({board: b, hasPrices = false}: {board: BoardSummary; hasPrices?: boolean}) => (
  <a className="pt-name" href={boardPath(b.slug)}><Cover file={b.cover} alt="" layout={b.layout} /><LayoutCap layout={b.layout} /><span>{shortName(b.name)}<small>{b.maker}</small>{hasPrices && <><small className="pt-narrow">Retail {rangeText(b.retail)}</small><small className="pt-narrow">Giá chợ {rangeText(b.market)}</small></>}</span></a>
);

export function PriceTable({boards, sort, onSort, onOpen}: RowProps & {boards: BoardSummary[]; sort: PriceSort; onSort: (sort: PriceSort) => void}) {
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
            <TableRow key={b.slug} onClick={onPlainClick(source => onOpen(b, source))}>
              <TableCell><BoardName board={b} hasPrices /></TableCell>
              <TableCell className="pt-num pt-wide">{rangeText(b.retail)}</TableCell>
              <TableCell className="pt-num pt-wide">{rangeText(b.market)}</TableCell>
              <TableCell className={`pt-num pt-gap ${changeClass(change)}`}>{changeText(change)}</TableCell>
            </TableRow>
          );
        })}</TableBody>
      </Table>
    </div>
  );
}

/** Phím thiếu retail hoặc giá chợ, không so được nên để riêng. */
export function MissingPrices({boards, isOpen, onOpen}: RowProps & {boards: BoardSummary[]; isOpen: boolean}) {
  return (
    <details key={String(isOpen)} className="panel pt-missing" open={isOpen}>
      <summary>{boards.length} phím chưa đủ giá để so</summary>
      <ul>{boards.map(b => (
        <li key={b.slug} onClick={onPlainClick(source => onOpen(b, source))}>
          <BoardName board={b} />
          <span>{b.retail ? `Retail ${rangeText(b.retail)}` : b.market ? `Giá chợ ${rangeText(b.market)}` : 'Chưa có giá'}</span>
        </li>))}</ul>
      <p>Biết giá của phím nào ở đây? <Link href={SUBMIT_PATH} hasUnderline>Gửi báo giá</Link></p>
    </details>
  );
}
