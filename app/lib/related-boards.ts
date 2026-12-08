import type {BoardSummary} from './board-summary.ts';
import {midpoint} from './price.ts';

const MAX_ALTERNATIVES = 4;
const MAX_SAME_MAKER = 8;
/** Điểm giữa giá chợ lệch không quá chừng này thì coi là cùng tầm giá. */
const PRICE_SPREAD = 0.25;

/** Một ô maker có thể ghi nhiều bên: "TGR x SINGA", "Syryan Industries (SR Industry) x KLC". */
const makersOf = (maker: string) => maker.toLowerCase().split(/ x | \/ | & |[()]/).map(name => name.trim()).filter(Boolean);

const mountingsOf = (mounting: string | null) => (mounting ?? '').toLowerCase().split(' / ').filter(Boolean);

/**
 * Phím để xem tiếp từ trang của một phím. Phím cùng maker có khối riêng nên không lặp lại ở khối kia.
 * Không có phím nào cùng tầm giá, hoặc phím này chưa có giá chợ, thì lấy phím cùng layout, ưu tiên cùng mounting.
 */
export const relatedBoards = (slug: string, all: BoardSummary[]) => {
  const board = all.find(b => b.slug === slug);
  if (!board) return {sameMaker: [], alternatives: [], isSamePrice: false};
  const makers = makersOf(board.maker);
  const isSameMaker = (b: BoardSummary) => makersOf(b.maker).some(name => makers.includes(name));
  const others = all.filter(b => b !== board);
  const sameLayout = others.filter(b => b.layout === board.layout && !isSameMaker(b));

  const price = board.market && midpoint(board.market);
  const gap = (b: BoardSummary) => (price && b.market ? Math.abs(midpoint(b.market) - price) / price : Infinity);
  const samePrice = sameLayout.filter(b => gap(b) <= PRICE_SPREAD).sort((a, b) => gap(a) - gap(b));

  const mountings = mountingsOf(board.mounting);
  const hasOtherMounting = (b: BoardSummary) => Number(!mountingsOf(b.mounting).some(name => mountings.includes(name)));
  const isSamePrice = samePrice.length > 0;
  return {
    sameMaker: others.filter(isSameMaker).slice(0, MAX_SAME_MAKER),
    alternatives: (isSamePrice ? samePrice : sameLayout.sort((a, b) => hasOtherMounting(a) - hasOtherMounting(b))).slice(0, MAX_ALTERNATIVES),
    isSamePrice,
  };
};
