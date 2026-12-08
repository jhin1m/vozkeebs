import {useEffect, useState} from 'react';
import {SIGNAL_BOX, SIGNAL_PATHS} from '../decor/signals';
import {type Layout, layoutClass} from '../lib/layouts';

/** Một lần bấm phím. Mỗi lần là một object mới, nên bấm lại cùng phím vẫn tính. */
export interface KeyPress { key: string; row: number }

/** Đủ để gõ nhanh mà tín hiệu trước chưa mất; cái đã chạy xong thì trong suốt. */
const MAX_SHOTS = 12;
const FIRST = SIGNAL_PATHS.map((_, lane) => ({id: lane, lane, delay: 100 + (lane * 4 % 9) * 45}));

/** Tín hiệu chạy trên dây hàng của nền mạch: một lượt khi mở trang, rồi mỗi lần bấm phím thì chạy ở dây của hàng phím đó. Màu là màu của layout. */
export function Signals({press = null, layout = '60'}: {press?: KeyPress | null | undefined; layout?: Layout | undefined}) {
  const [shots, setShots] = useState(FIRST);
  useEffect(() => {
    if (press) setShots(before => [...before, {id: before.at(-1)!.id + 1, lane: press.row % SIGNAL_PATHS.length, delay: 0}].slice(-MAX_SHOTS));
  }, [press]);
  return (
    <span className={`signals ${layoutClass(layout)}`} aria-hidden="true">
      <svg viewBox={SIGNAL_BOX}>{shots.map(({id, lane, delay}) => <path key={id} d={SIGNAL_PATHS[lane]} pathLength={100} style={{animationDelay: `${delay}ms`}} />)}</svg>
    </span>
  );
}
