import {Button} from '@astryxdesign/core/Button';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {useEffect, useMemo, useState} from 'react';
import {BoardDialog} from '../components/board-dialog';
import {BoardTile} from '../components/board-tile';
import {countMenuFilters, FilterMenu, NO_MENU_FILTERS} from '../components/filter-menu';
import {KeyboardDrawing} from '../components/keyboard-drawing';
import {LayoutFilter} from '../components/layout-filter';
import {LoadNotice} from '../components/load-notice';
import {listBoardSummaries} from '../db/boards';
import {getDb} from '../db/client';
import {countLayouts, filterBoards, readBoardFilters, writeBoardFilters} from '../lib/board-filters';
import type {BoardSummary} from '../lib/board-summary';
import {layoutClass, layoutLabel} from '../lib/layouts';
import {drawingForShare, seoTags, siteUrl} from '../lib/seo';
import {useAllBoards} from '../lib/use-all-boards';
import {keepDataOnFilter, useUrlFilters} from '../lib/use-url-filters';
import type {Route} from './+types/home';

/** Số phím có sẵn trong HTML; phần còn lại trình duyệt tải sau. */
const FIRST_BOARDS = 24;
/** Đủ cho hàng ảnh đầu trên màn hình rộng. */
const EAGER_PHOTOS = 4;

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);
export const shouldRevalidate = keepDataOnFilter;

export const loader = () => {
  const boards = listBoardSummaries(getDb());
  return {
    first: boards.slice(0, FIRST_BOARDS),
    counts: countLayouts(boards),
    seo: {
      title: 'vozkeebs', description: `Tìm trong ${boards.length} phím cơ custom theo tên, layout, maker, mounting và giá. Có giá retail và giá chợ.`,
      url: siteUrl('/'), image: drawingForShare(),
    },
  };
};

const PRESSED_MS = 140;
/** Nhãn trên hình khác tên phím thật ở ba chỗ. */
const LABEL_OF_KEY: Record<string, string> = {escape: 'esc', backspace: 'back', ' ': 'space'};

export default function Home({loaderData: {first, counts}}: Route.ComponentProps) {
  const {boards, hasFailed, retry} = useAllBoards();
  const {filters, choose, type, latest} = useUrlFilters(readBoardFilters, writeBoardFilters);
  const [open, setOpen] = useState<BoardSummary | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [pressed, setPressed] = useState<{key: string} | null>(null);
  const {q, layout} = filters;

  const menuCount = countMenuFilters(filters);
  const isFiltered = !!q.trim() || layout !== 'all' || menuCount > 0;
  const list = useMemo(() => (boards ? filterBoards(boards, filters) : isFiltered ? null : first), [boards, filters, isFiltered, first]);

  const pressKey = (name: string) => {
    const key = name.toLowerCase();
    const label = LABEL_OF_KEY[key] ?? key;
    const before = latest.current.q;
    if (label === 'esc') type({q: ''});
    else if (label === 'back') type({q: before.slice(0, -1)});
    else if (label === 'space') { if (before) type({q: `${before} `}); }
    else if (/^[a-z0-9.\-/]$/.test(label)) type({q: (before + label).slice(0, 40)});
    setPressed({key: label});
  };

  useEffect(() => {
    if (!pressed) return;
    const timer = setTimeout(() => setPressed(null), PRESSED_MS);
    return () => clearTimeout(timer);
  }, [pressed]);

  useEffect(() => {
    if (open || isMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea')) {
        const key = event.key.toLowerCase();
        setPressed({key: LABEL_OF_KEY[key] ?? key});
        return;
      }
      if (event.key === ' ' && (!latest.current.q || target.closest('button, a'))) return;
      if (/^([a-z0-9.\-/ ]|Backspace|Escape)$/i.test(event.key)) { event.preventDefault(); pressKey(event.key); }
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  });

  const what = layout === 'all' ? 'phím' : `phím ${layoutLabel[layout]}`;
  // Chưa có danh sách đủ thì chỉ biết số phím của từng layout.
  const total = boards ? list?.length : q.trim() || menuCount > 0 ? null : counts[layout];
  return (
    <main>
      <LayoutFilter title="Gõ thử tên bàn phím muốn tìm" counts={counts} q={q} onType={text => type({q: text})} layout={layout} onLayout={id => choose({layout: id})}>
        <div className={`case ${layoutClass(layout === 'all' ? '60' : layout)}`}><KeyboardDrawing layout={layout === 'all' ? '65' : layout} pressed={pressed?.key ?? null} onKey={pressKey} /></div>
      </LayoutFilter>
      <div className="list-bar">
        <div className="count">
          <p aria-live="polite">{total ?? 'Tìm'} {what}{q.trim() && ` khớp “${q.trim()}”`}</p>
          {q && <Button label="Xoá tìm kiếm" size="sm" onClick={() => choose({q: ''})} />}
          {menuCount > 0 && <Button label="Xoá bộ lọc" size="sm" onClick={() => choose(NO_MENU_FILTERS)} />}
        </div>
        <FilterMenu boards={boards} filters={filters} onChange={choose} isOpen={isMenuOpen} onOpenChange={setIsMenuOpen} />
      </div>
      {list?.length === 0 && <EmptyState title={`Không có ${what} nào khớp`} description={menuCount > 0 ? 'Thử nới bộ lọc hoặc tên ngắn hơn.' : layout === 'all' ? 'Thử tên ngắn hơn.' : 'Thử chọn Tất cả hoặc xoá bớt chữ.'} />}
      {list && <div className="tiles">{list.map((b, i) => <BoardTile key={b.slug} board={b} isEager={i < EAGER_PHOTOS} isBig={i === 0 && !isFiltered} onOpen={setOpen} />)}</div>}
      {!boards && <LoadNotice hasFailed={hasFailed} onRetry={retry} />}
      <noscript><p className="load-notice">Đây là {first.length} trên {counts.all} phím. Bật JavaScript để tìm, lọc và xem hết.</p></noscript>
      <BoardDialog board={open} onClose={() => setOpen(null)} />
    </main>
  );
}
