/** Năm nhóm của `priceSpread`, cùng thứ tự. `tone` đặt màu thanh: xanh là rẻ hơn, đỏ đậm dần theo mức đắt hơn. */
const BANDS = [
  {label: 'Rẻ hơn retail', range: 'dưới 95% giá retail', tone: 'down'},
  {label: 'Gần bằng retail', range: '95% – 105% giá retail', tone: 'flat'},
  {label: 'Đắt hơn tới 50%', range: '105% – 150% giá retail', tone: 'up-1'},
  {label: 'Đắt hơn 50% tới gấp đôi', range: '150% – 200% giá retail', tone: 'up-2'},
  {label: 'Gấp đôi trở lên', range: 'từ 200% giá retail', tone: 'up-3'},
] as const;

/** Phím đủ giá chia theo mức giá chợ so với retail, mỗi nhóm một thanh dài theo số phím. */
export function PriceSpread({counts}: {counts: number[]}) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (!total) return null;
  const most = Math.max(...counts);
  const up = counts[2]! + counts[3]! + counts[4]!;
  const title = up * 2 > total ? 'Hơn nửa số phím bán lại đắt hơn giá retail' : `${Math.round((up / total) * 100)}% số phím bán lại đắt hơn giá retail`;
  return (
    <section className="spread" aria-labelledby="spread-title">
      <div className="spread-head">
        <h2 id="spread-title">{title}</h2>
        <p>{counts[4]} chiếc bị đẩy lên gấp đôi trở lên, còn {counts[0]} chiếc rẻ hơn lúc mở bán. Tính trên {total} phím có đủ cả hai giá.</p>
      </div>
      <ul>{BANDS.map(({label, range, tone}, i) => (
        <li key={label} className={`spread-${tone}`}>
          <span><b>{label}</b><small>{range}</small></span>
          <span className="spread-bar" aria-hidden="true"><i style={{width: `${(counts[i]! / most) * 100}%`}} /></span>
          <span className="spread-count"><b>{counts[i]}</b><small>{Math.round((counts[i]! / total) * 100)}%</small></span>
        </li>))}</ul>
    </section>
  );
}
