import {expect, test} from 'vitest';
import type {BoardSummary} from './board-summary.ts';
import {relatedBoards} from './related-boards.ts';

const board = (slug: string, over: Partial<BoardSummary> = {}): BoardSummary =>
  ({slug, name: slug, maker: `Maker ${slug}`, layout: '60', mounting: 'Top Mount', retail: null, market: [400, 400], cover: null, secondPhoto: null, ...over});
const slugs = (boards: BoardSummary[]) => boards.map(b => b.slug);

test('cùng tầm giá: cùng layout, lệch không quá 25%, gần nhất lên trước, tối đa 4', () => {
  const all = [
    board('a'), board('xa', {market: [501, 501]}), board('bien', {market: [500, 500]}), board('khac-layout', {layout: '65'}), board('chua-gia', {market: null}),
    board('gan', {market: [380, 430]}), board('b1', {market: [440, 440]}), board('b2', {market: [350, 350]}), board('b3', {market: [320, 320]}),
  ];
  const related = relatedBoards('a', all);
  expect(slugs(related.alternatives)).toEqual(['gan', 'b1', 'b2', 'b3']);
  expect(related.isSamePrice).toBe(true);
  expect(slugs(relatedBoards('a', all.slice(0, 3)).alternatives)).toEqual(['bien']);
});

test('chưa có giá chợ hoặc không có phím cùng tầm giá: lấy phím cùng layout, cùng mounting lên trước', () => {
  const others = [board('gasket', {mounting: 'Gasket Mount'}), board('top', {mounting: 'O-ring Mount / Top Mount'}), board('khac-layout', {layout: '65'})];
  for (const market of [null, [5000, 5000]] as const) {
    const related = relatedBoards('a', [board('a', {market: market && [...market]}), ...others]);
    expect(slugs(related.alternatives)).toEqual(['top', 'gasket']);
    expect(related.isSamePrice).toBe(false);
  }
});

test('cùng maker tính cả phím làm chung, và không lặp ở khối cùng tầm giá', () => {
  const all = [
    board('a', {maker: 'TGR'}), board('chung', {maker: 'TGR x SINGA'}), board('trong-ngoac', {maker: 'Xưởng (tgr)', layout: '65'}),
    board('gan-giong', {maker: 'TGRX'}),
  ];
  const related = relatedBoards('a', all);
  expect(slugs(related.sameMaker)).toEqual(['chung', 'trong-ngoac']);
  expect(slugs(related.alternatives)).toEqual(['gan-giong']);
});

test('phím một mình thì cả hai khối đều trống', () => {
  expect(relatedBoards('a', [board('a')])).toEqual({sameMaker: [], alternatives: [], isSamePrice: false});
});
