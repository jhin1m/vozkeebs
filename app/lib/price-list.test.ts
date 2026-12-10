import {expect, test} from 'vitest';
import type {BoardSummary} from './board-summary.ts';
import {DEFAULT_SORT, priceSpread, readPriceFilters, sortByPrice, splitByPrice, writePriceFilters} from './price-list.ts';
import type {PriceRange} from './price.ts';

const board = (name: string, retail: PriceRange | null, market: PriceRange | null): BoardSummary =>
  ({slug: name, name, maker: 'm', layout: '60', mounting: null, retail, market, cover: null, secondPhoto: null});
const list = [board('Giảm', [200, 200], [100, 100]), board('Chỉ retail', [300, 300], null), board('Tăng', [100, 100], [300, 300]), board('Chỉ giá chợ', null, [500, 500]), board('Trống', null, null)];
const names = (boards: BoardSummary[]) => boards.map(b => b.name);

test('phím thiếu giá không lọt vào bảng chính', () => {
  const {priced, missing} = splitByPrice(list);
  expect(names(priced)).toEqual(['Giảm', 'Tăng']);
  expect(names(missing)).toEqual(['Chỉ retail', 'Chỉ giá chợ', 'Trống']);
});

test('xếp theo cột, hai chiều, không đổi danh sách gốc', () => {
  const {priced} = splitByPrice(list);
  expect(names(sortByPrice(priced, DEFAULT_SORT))).toEqual(['Tăng', 'Giảm']);
  expect(names(sortByPrice(priced, {key: 'retail', isDescending: true}))).toEqual(['Giảm', 'Tăng']);
  expect(names(sortByPrice(priced, {key: 'ten', isDescending: false}))).toEqual(['Giảm', 'Tăng']);
  expect(names(priced)).toEqual(['Giảm', 'Tăng']);
});

test('cách xếp nằm trong URL, mặc định thì không ghi', () => {
  const read = (text: string) => readPriceFilters(new URLSearchParams(text));
  expect(writePriceFilters(read('')).toString()).toBe('');
  expect(read('xep=-cho').sort).toEqual({key: 'cho', isDescending: true});
  expect(writePriceFilters(read('q=a&layout=65&xep=ten')).toString()).toBe('q=a&layout=65&xep=ten');
  expect(read('xep=linh-tinh').sort).toEqual(DEFAULT_SORT);
});

test('chia phím đủ giá thành năm nhóm theo mức chênh, cận dưới thuộc nhóm trên', () => {
  const at = (market: number) => board(String(market), [100, 100], [market, market]);
  expect(priceSpread([at(94), at(95), at(104), at(105), at(149), at(150), at(199), at(200), at(500)])).toEqual([1, 2, 2, 2, 2]);
  expect(priceSpread(list)).toEqual([1, 0, 0, 0, 1]);
});
