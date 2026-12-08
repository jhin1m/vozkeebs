import {expect, test} from 'vitest';
import {changeText, changeTone, changeVsRetail, type PriceRange, priceChange, rangeText} from './price.ts';
import seed from '../../seed/boards.json' with {type: 'json'};

test('phần trăm chênh tính từ điểm giữa hai khoảng giá', () => {
  expect(priceChange([350, 400], [1200, 1450])).toBeCloseTo(253.33, 2);
  expect(priceChange([600, 600], [300, 300])).toBe(-50);
  expect(priceChange([500, 500], [500, 500])).toBe(0);
});

test('thiếu một trong hai mức giá thì không có phần trăm', () => {
  expect(priceChange(null, [300, 400])).toBeNull();
  expect(priceChange([300, 400], null)).toBeNull();
  expect(changeText(null)).toBe('–');
});

test('so với retail bằng chữ, theo số đã làm tròn', () => {
  expect([253.33, 479, 100, 99.5, 99.4, 12.6, 0.4, -0.4, -30.2].map(changeText)).toEqual(
    ['Gấp 3,5 lần', 'Gấp 5,8 lần', 'Gấp 2 lần', 'Gấp 2 lần', 'Đắt hơn 99%', 'Đắt hơn 13%', 'Bằng retail', 'Bằng retail', 'Rẻ hơn 30%']);
  expect([253.33, 12.6, 0, -30.2].map(changeVsRetail)).toEqual(['Gấp 3,5 lần retail', 'Đắt hơn retail 13%', 'Bằng retail', 'Rẻ hơn retail 30%']);
});

test('ngưỡng làm nổi: từ +50% và dưới −5%', () => {
  expect([50, 49.9, 0, -5, -5.1, null].map(changeTone)).toEqual(['up', 'plain', 'plain', 'plain', 'down', 'plain']);
  const tones = seed.map(b => changeTone(priceChange(b.retail as PriceRange | null, b.market as PriceRange | null)));
  expect(tones.filter(t => t === 'up')).toHaveLength(21);
  expect(tones.filter(t => t === 'down')).toHaveLength(40);
});

test('khoảng giá viết kiểu Việt Nam', () => {
  expect(rangeText([1200, 1450])).toBe('$1.200–1.450');
  expect(rangeText([600, 600])).toBe('$600');
  expect(rangeText(null)).toBe('Chưa có giá');
});
