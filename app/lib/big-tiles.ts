import type {BoardSummary} from './board-summary.ts';

const COLUMNS = 4;
/** Thẻ lớn chiếm 2 x 2 ô. */
const BIG_CELLS = 4;
/** Số thẻ nhỏ ít nhất giữa hai thẻ lớn, tức là thêm một hàng thường xen giữa. */
const MIN_BETWEEN = 8;

/**
 * Vị trí các thẻ lớn xen trong lưới bốn cột, lần lượt ở nửa trái rồi nửa phải. Chỉ phím có ảnh mới được làm thẻ lớn.
 * Thẻ lớn luôn bắt đầu ở cột chẵn, nên lưới bốn cột và hai cột đều không hở ô. Thêm phím vào cuối không đổi các vị trí trước đó.
 */
export const bigTiles = (boards: Pick<BoardSummary, 'cover'>[]): Set<number> => {
  const big = new Set<number>();
  let cells = 0, between = MIN_BETWEEN;
  boards.forEach((b, i) => {
    const start = big.size % 2 ? COLUMNS / 2 : 0;
    if (b.cover && between >= MIN_BETWEEN && cells % COLUMNS === start) { big.add(i); cells += BIG_CELLS; between = 0; }
    else { cells++; between++; }
  });
  return big;
};
