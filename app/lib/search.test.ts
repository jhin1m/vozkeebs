import {expect, test} from 'vitest';
import {fold, searchBoards} from './search.ts';
import {readSheet} from './sheet.ts';
import seed from '../../seed/boards.json' with {type: 'json'};

const boards = readSheet(seed);

test('bỏ dấu, kể cả đ và dấu tổ hợp', () => {
  expect(fold('Phím Đồng ĐEN')).toBe('phim dong den');
  expect(fold('é'.normalize('NFD'))).toBe('e');
});

test('tìm không phân biệt dấu và hoa thường', () => {
  const list = [{name: 'Bàn phím Đồng', maker: 'Xưởng Gỗ', mounting: null, layout: '60' as const}];
  expect(searchBoards(list, 'ban phim dong')).toHaveLength(1);
  expect(searchBoards(list, '  XUONG go ')).toHaveLength(1);
  expect(searchBoards(list, 'null')).toHaveLength(0);
});

test('tìm theo tên, maker và mounting trong dữ liệu thật', () => {
  expect(searchBoards(boards, 'kohaku')).toHaveLength(1);
  expect(searchBoards(boards, 'geonworks').every(b => /geon/i.test(`${b.name} ${b.maker}`))).toBe(true);
  expect(searchBoards(boards, 'top mount').length).toBeGreaterThan(10);
  expect(searchBoards(boards, '')).toHaveLength(196);
});

test('lọc layout cùng lúc với từ khoá', () => {
  expect(searchBoards(boards, '', '65')).toHaveLength(29);
  expect(searchBoards(boards, 'kohaku', 'all')[0]?.layout).not.toBe('1800');
  expect(searchBoards(boards, 'kohaku', '1800')).toHaveLength(0);
});
