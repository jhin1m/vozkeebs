/** Khoảng giá USD, số nguyên. */
export type PriceRange = [min: number, max: number];

export const toRange = (min: number | null, max: number | null): PriceRange | null =>
  min === null || max === null ? null : [min, max];

export const midpoint = ([min, max]: PriceRange) => (min + max) / 2;

/** Giá chợ chênh bao nhiêu phần trăm so với retail, tính từ điểm giữa của hai khoảng. */
export const priceChange = (retail: PriceRange | null, market: PriceRange | null): number | null =>
  retail && market && midpoint(retail) > 0 ? (midpoint(market) / midpoint(retail) - 1) * 100 : null;

export type ChangeTone = 'up' | 'down' | 'plain';
/** Chỉ làm nổi phím tăng từ 50% và phím giảm quá 5%. */
export const changeTone = (change: number | null): ChangeTone =>
  change === null ? 'plain' : change >= 50 ? 'up' : change < -5 ? 'down' : 'plain';

/** Dấu đi theo số đã làm tròn, để không hiện "+0%" hay "−0%". */
export const changeText = (change: number | null) => {
  if (change === null) return '–';
  const rounded = Math.round(change);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
};

const number = new Intl.NumberFormat('vi-VN');
export const rangeText = (range: PriceRange | null) => {
  if (!range) return 'Chưa có giá';
  const [min, max] = range;
  return min === max ? `$${number.format(min)}` : `$${number.format(min)}–${number.format(max)}`;
};
