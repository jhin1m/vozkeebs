import {expect, test} from 'vitest';
import {bigTiles} from './big-tiles.ts';

const list = (text: string) => [...text].map(c => ({cover: c === 'x' ? 'a-sm.webp' : null}));

/** Xếp như CSS grid không `dense`: con trỏ chỉ đi tới. Trả về số ô hở ở giữa lưới. */
const holes = (count: number, big: Set<number>, columns: number) => {
  const taken = new Set<string>();
  let row = 0, col = 0, end = 0;
  for (let i = 0; i < count; i++) {
    // Lưới hai cột thì thẻ lớn rộng hết hàng và chỉ cao một hàng.
    const w = big.has(i) ? 2 : 1, h = big.has(i) && columns === 4 ? 2 : 1;
    const isFree = () => col + w <= columns && Array.from({length: w}, (_, x) => `${row},${col + x}`).every(c => !taken.has(c));
    while (!isFree()) { col++; if (col >= columns) { col = 0; row++; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) taken.add(`${row + y},${col + x}`);
    end = Math.max(end, row * columns + col);
  }
  return Array.from({length: end}, (_, i) => `${Math.floor(i / columns)},${i % columns}`).filter(c => !taken.has(c)).length;
};

test('thẻ đầu là thẻ lớn, các thẻ lớn sau đổi bên và lưới không hở ô', () => {
  const boards = list('x'.repeat(68) + '.'.repeat(128));
  const big = bigTiles(boards);
  expect([...big].slice(0, 3)).toEqual([0, 11, 22]);
  expect(holes(boards.length, big, 4)).toBe(0);
  expect(holes(boards.length, big, 2)).toBe(0);
});

test('phím chưa có ảnh không làm thẻ lớn', () => {
  expect([...bigTiles(list('....'))]).toEqual([]);
  const boards = list('.xx.x..x.xxxx.x.xxxx.xx.xxxxx.x.xxxxxxx');
  const big = bigTiles(boards);
  expect(big.size).toBeGreaterThan(1);
  for (const i of big) expect(boards[i]!.cover).not.toBeNull();
  expect(holes(boards.length, big, 4)).toBe(0);
});

test('tải thêm phần còn lại của danh sách không làm đổi các thẻ đã hiện', () => {
  const boards = list('x'.repeat(60));
  const all = bigTiles(boards);
  expect([...bigTiles(boards.slice(0, 24))]).toEqual([...all].filter(i => i < 24));
});
