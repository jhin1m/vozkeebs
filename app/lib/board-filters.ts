import type {BoardSummary} from './board-summary.ts';
import {type Layout, LAYOUTS} from './layouts.ts';
import {searchBoards} from './search.ts';

export type LayoutChoice = Layout | 'all';

/** Sheet có hơn 80 cách ghi mounting, nên lọc theo nhóm. Một phím nhiều kiểu thì thuộc nhiều nhóm. */
export const MOUNTINGS = {
  top: {label: 'Top mount', pattern: /\btop\b/i},
  gasket: {label: 'Gasket', pattern: /gasket/i},
  'o-ring': {label: 'O-ring', pattern: /o-?ring/i},
  'leaf-spring': {label: 'Leaf-spring', pattern: /leaf[- ]?spring/i},
  tadpole: {label: 'Tadpole', pattern: /tadpole/i},
  sandwich: {label: 'Sandwich', pattern: /sandwich/i},
  burger: {label: 'Burger', pattern: /burger/i},
  bottom: {label: 'Bottom mount', pattern: /bottom/i},
} as const;
export type Mounting = keyof typeof MOUNTINGS;

export interface BoardFilters {
  q: string;
  layout: LayoutChoice;
  maker: string | null;
  mounting: Mounting | null;
  /** USD */
  priceFrom: number | null;
  priceTo: number | null;
}

export const readLayout = (params: URLSearchParams): LayoutChoice => LAYOUTS.find(l => l === params.get('layout')) ?? 'all';
const readPrice = (text: string | null) => (text && /^\d{1,6}$/.test(text) ? Number(text) : null);

export const readBoardFilters = (params: URLSearchParams): BoardFilters => {
  const mounting = params.get('mounting');
  return {
    q: params.get('q') ?? '',
    layout: readLayout(params),
    maker: params.get('maker') || null,
    mounting: mounting && Object.hasOwn(MOUNTINGS, mounting) ? mounting as Mounting : null,
    priceFrom: readPrice(params.get('gia-tu')),
    priceTo: readPrice(params.get('gia-den')),
  };
};

/** Chỉ ghi những gì khác mặc định, để link gọn. */
export const toParams = (values: Record<string, string | number | null>) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value !== null && value !== '') params.set(key, String(value));
  return params;
};

export const writeBoardFilters = (f: BoardFilters) => toParams({
  q: f.q, layout: f.layout === 'all' ? null : f.layout, maker: f.maker, mounting: f.mounting, 'gia-tu': f.priceFrom, 'gia-den': f.priceTo,
});

/** "TGR x SINGA" tính cho cả hai maker. */
export const makersOf = (maker: string) => maker.split(' x ').map(m => m.trim());

export const countMakers = (boards: Pick<BoardSummary, 'maker'>[]) => {
  const counts = new Map<string, number>();
  for (const maker of boards.flatMap(b => makersOf(b.maker))) counts.set(maker, (counts.get(maker) ?? 0) + 1);
  return [...counts].map(([maker, count]) => ({maker, count})).sort((a, b) => a.maker.localeCompare(b.maker, 'vi', {sensitivity: 'base'}));
};

const inPriceRange = (b: BoardSummary, from: number | null, to: number | null) => {
  if (from === null && to === null) return true;
  // Cùng mức giá đang hiện trên ô phím.
  const price = b.market ?? b.retail;
  if (!price) return false;
  const [low, high] = from !== null && to !== null && from > to ? [to, from] : [from ?? 0, to ?? Infinity];
  return price[1] >= low && price[0] <= high;
};

export const filterBoards = (boards: BoardSummary[], f: BoardFilters) =>
  searchBoards(boards, f.q, f.layout).filter(b =>
    (!f.maker || makersOf(b.maker).includes(f.maker))
    && (!f.mounting || MOUNTINGS[f.mounting].pattern.test(b.mounting ?? ''))
    && inPriceRange(b, f.priceFrom, f.priceTo));

export type LayoutCounts = Record<LayoutChoice, number>;
export const countLayouts = (boards: Pick<BoardSummary, 'layout'>[]) => {
  const counts = Object.fromEntries(LAYOUTS.map(l => [l, 0])) as LayoutCounts;
  for (const b of boards) counts[b.layout]++;
  return {...counts, all: boards.length};
};
