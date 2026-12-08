import {Button} from '@astryxdesign/core/Button';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {useMemo, useState} from 'react';
import {BoardDialog} from '../components/board-dialog';
import {LayoutFilter} from '../components/layout-filter';
import {LoadNotice} from '../components/load-notice';
import {PriceHighlights} from '../components/price-highlights';
import {MissingPrices, PriceTable} from '../components/price-table';
import {listBoardSummaries} from '../db/boards';
import {getDb} from '../db/client';
import {countLayouts} from '../lib/board-filters';
import type {BoardSummary} from '../lib/board-summary';
import {DEFAULT_SORT, isSameSort, type PriceSort, readPriceFilters, sortByPrice, splitByPrice, writePriceFilters} from '../lib/price-list';
import {searchBoards} from '../lib/search';
import {drawingForShare, seoTags, siteUrl} from '../lib/seo';
import {useAllBoards} from '../lib/use-all-boards';
import {keepDataOnFilter, useUrlFilters} from '../lib/use-url-filters';
import type {Route} from './+types/prices';

/** Số dòng có sẵn trong HTML; phần còn lại lấy từ danh sách trình duyệt tải sau. */
const FIRST_ROWS = 40;
const HIGHLIGHTS = 3;

const VIEWS: {label: string; sort: PriceSort}[] = [
  {label: 'Bị flip mạnh nhất', sort: DEFAULT_SORT},
  {label: 'Rớt giá sâu nhất', sort: {key: 'chenh', isDescending: false}},
  {label: 'Giá chợ cao nhất', sort: {key: 'cho', isDescending: true}},
];

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);
export const shouldRevalidate = keepDataOnFilter;

export const loader = () => {
  const {priced} = splitByPrice(listBoardSummaries(getDb()));
  return {
    first: sortByPrice(priced, DEFAULT_SORT).slice(0, FIRST_ROWS),
    counts: countLayouts(priced),
    seo: {
      title: 'Bảng giá phím cơ custom', description: `So giá chợ với giá retail của ${priced.length} phím custom: phím nào bị flip, phím nào rớt giá.`,
      url: siteUrl('/bang-gia'), image: drawingForShare(),
    },
  };
};

export default function Prices({loaderData: {first, counts}}: Route.ComponentProps) {
  const {boards, hasFailed, retry} = useAllBoards();
  const {filters: {q, layout, sort}, choose, type} = useUrlFilters(readPriceFilters, writePriceFilters);
  const [open, setOpen] = useState<BoardSummary | null>(null);
  const isDefault = !q.trim() && layout === 'all' && isSameSort(sort, DEFAULT_SORT);
  const split = useMemo(() => boards && splitByPrice(boards), [boards]);
  const rows = useMemo(() => (split ? sortByPrice(searchBoards(split.priced, q, layout), sort) : isDefault ? first : null), [split, q, layout, sort, isDefault, first]);
  const missing = useMemo(() => (split ? searchBoards(split.missing, q, layout) : []), [split, q, layout]);
  // Chưa có danh sách đủ thì chỉ biết số phím của từng layout.
  const total = split ? rows?.length : q.trim() ? null : counts[layout];
  // Không theo chữ đang gõ, để phần đầu trang đứng yên lúc tìm. Xếp theo cột khác thì vẫn nói về phím bị flip.
  const view = VIEWS.find(v => isSameSort(v.sort, sort)) ?? VIEWS[0]!;
  const tops = useMemo(() => (split ? sortByPrice(searchBoards(split.priced, '', layout), view.sort) : first).slice(0, HIGHLIGHTS), [split, layout, view, first]);

  return (
    <main>
      <LayoutFilter title="Giá chợ so với giá retail" lead="Retail là giá hãng bán lúc đầu. Giá chợ là giá người chơi bán lại cho nhau." counts={counts} q={q} onType={text => type({q: text})} layout={layout} onLayout={id => choose({layout: id})}>
        {tops.length > 0 && <PriceHighlights title={view.label} boards={tops} onOpen={setOpen} />}
      </LayoutFilter>
      <div className="list-bar pt-bar">
        <div className="count">
          <p aria-live="polite">{total ?? 'Tìm'} phím đủ giá{q.trim() && `, khớp “${q.trim()}”`}</p>
          {q && <Button label="Xoá tìm kiếm" size="sm" onClick={() => choose({q: ''})} />}
        </div>
        <div className="views" role="group" aria-label="Cách xem">{VIEWS.map(v => (
          <button key={v.label} type="button" aria-pressed={isSameSort(v.sort, sort)} onClick={() => choose({sort: v.sort})}>{v.label}</button>))}</div>
      </div>
      {rows && rows.length > 0 && <PriceTable boards={rows} sort={sort} onSort={next => choose({sort: next})} onOpen={setOpen} />}
      {rows?.length === 0 && missing.length === 0 && <EmptyState title="Không có phím nào khớp" description={layout === 'all' ? 'Thử tên ngắn hơn.' : 'Thử chọn Tất cả hoặc xoá bớt chữ.'} />}
      {!boards && <LoadNotice hasFailed={hasFailed} onRetry={retry} />}
      <noscript><p className="load-notice">Đây là {first.length} trên {counts.all} phím đủ giá. Bật JavaScript để xem hết và xếp lại.</p></noscript>
      {missing.length > 0 && <MissingPrices boards={missing} isOpen={rows?.length === 0} onOpen={setOpen} />}
      <p className="foot">Mức đắt hay rẻ tính từ điểm giữa của hai khoảng giá.</p>
      <BoardDialog board={open} onClose={() => setOpen(null)} />
    </main>
  );
}
