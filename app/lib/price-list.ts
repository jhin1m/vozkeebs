import {type LayoutChoice, readLayout, toParams} from './board-filters.ts';
import {boardChange, type BoardSummary, shortName} from './board-summary.ts';
import {midpoint} from './price.ts';

const SORT_KEYS = ['ten', 'retail', 'cho', 'chenh'] as const;
export type PriceSortKey = (typeof SORT_KEYS)[number];
export interface PriceSort { key: PriceSortKey; isDescending: boolean }
export interface PriceFilters { q: string; layout: LayoutChoice; sort: PriceSort }

export const DEFAULT_SORT: PriceSort = {key: 'chenh', isDescending: true};
export const isSameSort = (a: PriceSort, b: PriceSort) => a.key === b.key && a.isDescending === b.isDescending;

/** `?xep=cho` là tăng dần, `?xep=-cho` là giảm dần. */
export const readPriceFilters = (params: URLSearchParams): PriceFilters => {
  const text = params.get('xep') ?? '';
  const key = SORT_KEYS.find(k => k === text.replace(/^-/, ''));
  return {q: params.get('q') ?? '', layout: readLayout(params), sort: key ? {key, isDescending: text.startsWith('-')} : DEFAULT_SORT};
};
export const writePriceFilters = ({q, layout, sort}: PriceFilters) => toParams({
  q, layout: layout === 'all' ? null : layout, xep: isSameSort(sort, DEFAULT_SORT) ? null : `${sort.isDescending ? '-' : ''}${sort.key}`,
});

/** Bảng chính chỉ gồm phím có cả retail lẫn giá chợ. */
export const splitByPrice = (boards: BoardSummary[]) => ({
  priced: boards.filter(b => boardChange(b) !== null),
  missing: boards.filter(b => boardChange(b) === null),
});

const sortValue: Record<Exclude<PriceSortKey, 'ten'>, (b: BoardSummary) => number> = {
  retail: b => (b.retail ? midpoint(b.retail) : 0),
  cho: b => (b.market ? midpoint(b.market) : 0),
  chenh: b => boardChange(b) ?? 0,
};
export const sortByPrice = (boards: BoardSummary[], {key, isDescending}: PriceSort) => {
  const compare = key === 'ten'
    ? (a: BoardSummary, b: BoardSummary) => shortName(a.name).localeCompare(shortName(b.name), 'vi', {numeric: true})
    : (a: BoardSummary, b: BoardSummary) => sortValue[key](a) - sortValue[key](b);
  return boards.toSorted((a, b) => (isDescending ? compare(b, a) : compare(a, b)));
};
