import {expect, test} from 'vitest';
import seed from '../../seed/boards.json' with {type: 'json'};
import {type BoardFilters, countLayouts, countMakers, filterBoards, MOUNTINGS, readBoardFilters, writeBoardFilters} from './board-filters.ts';
import type {BoardSummary} from './board-summary.ts';
import {toRange} from './price.ts';
import {readSheet} from './sheet.ts';

const boards: BoardSummary[] = readSheet(seed).map(b => ({
  slug: b.slug, name: b.name, maker: b.maker, layout: b.layout, mounting: b.mounting ?? null,
  retail: toRange(b.retailMin ?? null, b.retailMax ?? null), market: toRange(b.marketMin ?? null, b.marketMax ?? null), cover: null, secondPhoto: null,
}));
const none = readBoardFilters(new URLSearchParams());
const find = (over: Partial<BoardFilters>) => filterBoards(boards, {...none, ...over});

test('bộ lọc đi qua URL và về y nguyên', () => {
  const filters: BoardFilters = {q: 'phím đồng ', layout: 'Alice', maker: 'Smith + Rune', mounting: 'o-ring', priceFrom: 300, priceTo: 900};
  expect(readBoardFilters(new URLSearchParams(writeBoardFilters(filters).toString()))).toEqual(filters);
  expect(writeBoardFilters(none).toString()).toBe('');
});

test('tham số lạ trong URL bị bỏ qua', () => {
  expect(readBoardFilters(new URLSearchParams('layout=40&mounting=toString&gia-tu=-5&gia-den=1e9&maker='))).toEqual(none);
});

test('tìm kohaku ở Tất cả ra đúng một phím', () => {
  expect(find({q: 'kohaku'}).map(b => b.name)).toEqual([expect.stringContaining('Kohaku')]);
  expect(find({})).toHaveLength(196);
});

test('maker gồm cả phím làm chung', () => {
  expect(find({maker: 'TGR'}).map(b => b.maker)).toEqual(expect.arrayContaining(['TGR', 'TGR x SINGA', 'Monokei x TGR']));
  expect(countMakers(boards).find(m => m.maker === 'TGR')?.count).toBe(find({maker: 'TGR'}).length);
});

test('phím nào có ghi mounting cũng thuộc ít nhất một nhóm', () => {
  const patterns = Object.values(MOUNTINGS).map(m => m.pattern);
  expect(boards.filter(b => b.mounting && !patterns.some(p => p.test(b.mounting!))).map(b => b.mounting)).toEqual([]);
  expect(find({mounting: 'bottom'}).every(b => /bottom/i.test(b.mounting!))).toBe(true);
});

test('khoảng giá so với giá đang hiện, phím chưa có giá không khớp', () => {
  const make = (over: Partial<BoardSummary>) => ({...boards[0]!, retail: null, market: null, ...over});
  const list = [make({slug: 'cho', retail: [100, 100], market: [400, 600]}), make({slug: 'retail', retail: [300, 300]}), make({slug: 'trong'})];
  const slugs = (priceFrom: number | null, priceTo: number | null) => filterBoards(list, {...none, priceFrom, priceTo}).map(b => b.slug);
  expect(slugs(null, null)).toEqual(['cho', 'retail', 'trong']);
  expect(slugs(500, null)).toEqual(['cho']);
  expect(slugs(null, 350)).toEqual(['retail']);
  expect(slugs(600, 300)).toEqual(['cho', 'retail']);
});

test('đếm phím theo layout', () => {
  expect(countLayouts(boards)).toEqual({all: 196, '60': 49, '65': 29, '75': 21, TKL: 46, '1800': 25, Alice: 26});
});
