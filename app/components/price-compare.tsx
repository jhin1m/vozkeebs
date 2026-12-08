import {changeTone, changeVsRetail, midpoint, type PriceRange, priceChange, rangeText} from '../lib/price';

/** Chỉ hai mức đáng chú ý có màu: đắt hơn retail từ 50%, và rẻ hơn retail quá 5%. */
export const changeClass = (change: number | null) => ({up: 'gap-up', down: 'gap-down', plain: ''})[changeTone(change)];

/** Giá của một phím. Đủ hai giá thì có một câu so sánh và hai cột cùng bắt đầu từ 0, dài theo điểm giữa của khoảng giá. */
export function PriceCompare({retail, market}: {retail: PriceRange | null; market: PriceRange | null}) {
  const change = priceChange(retail, market);
  const longest = Math.max(...[retail, market].map(range => (range ? midpoint(range) : 0)));
  const row = (label: string, range: PriceRange | null) => (
    <div><dt>{label}</dt><dd>{rangeText(range)}</dd>{change !== null && range && <dd className="compare-bar" aria-hidden="true"><i style={{width: `${(midpoint(range) / longest) * 100}%`}} /></dd>}</div>
  );
  return (
    <div className={`compare ${changeClass(change)}`}>
      {change !== null && <p>Giá chợ {changeVsRetail(change).toLowerCase()}</p>}
      <dl>{row('Retail', retail)}{row('Giá chợ', market)}</dl>
    </div>
  );
}
