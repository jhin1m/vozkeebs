import {keyRects, UNIT} from '../lib/keyboard-keys';
import {EXPLODED_LAYERS, explodedLayerUrl} from '../lib/layouts';

const NAME: [letter: string, color: string][] = [
  ['V', 'accent'], ['O', 'cap-60'], ['Z', 'cap-65'], ['K', 'cap-75'], ['E', 'cap-tkl'], ['E', 'cap-1800'], ['B', 'cap-alice'], ['S', 'alpha'],
];

/** Một keycap 1u ở góc toạ độ. `color` là `accent`, `alpha` hoặc class màu của layout. */
function Keycap({letter, color}: {letter: string; color: string}) {
  const {base, top} = keyRects({x: 0, y: 0, w: 1, h: 1, label: letter, isModifier: false});
  return (
    <g className={`kc ${color.startsWith('cap-') ? `kc-modifier ${color}` : `kc-${color}`}`}>
      <rect className="kc-base" {...base} rx={4} />
      <rect className="kc-top" {...top} rx={4} />
      <text className="kc-leg" x={10} y={22} fontSize={18}>{letter}</text>
    </g>
  );
}

/** Tên web bằng keycap ở chân trang, mỗi phím một màu của theme. */
export const NameKeys = () => (
  <svg className="kbd" viewBox={`0 0 ${NAME.length * UNIT} ${UNIT}`} aria-hidden="true">
    {NAME.map(([letter, color], i) => <g key={i} transform={`translate(${i * UNIT} 0)`}><Keycap letter={letter} color={color} /></g>)}
  </svg>
);

/** Bàn phím tách lớp: mở trang thì các lớp tách ra, rê chuột vào thì ráp lại. */
export const ExplodedBoard = () => (
  <span className="deck-art exploded">{EXPLODED_LAYERS.map(layer => <img key={layer} className={`layer-${layer}`} src={explodedLayerUrl(layer)} width={530} height={426} alt="" />)}</span>
);

/** Trang 404: phím 0 bung ra, để lộ switch bên dưới. */
export const MissingKey = () => (
  <svg className="deck-art" viewBox="0 0 140 84" aria-hidden="true">
    <rect className="art-case" y={30} width={140} height={54} rx={8} />
    <g transform="translate(10 37)"><Keycap letter="4" color="cap-60" /></g>
    <g transform="translate(90 37)"><Keycap letter="4" color="cap-60" /></g>
    <g transform="translate(50 37)">
      <rect className="art-switch" x={6} y={6} width={28} height={28} rx={3} />
      <rect className="art-switch-top" x={10} y={9} width={20} height={20} rx={2} />
      <path className="art-stem" d="M18 13h4v4h4v4h-4v4h-4v-4h-4v-4h4z" />
    </g>
    <g transform="translate(64 -1) rotate(16)"><g className="popped"><Keycap letter="0" color="accent" /></g></g>
  </svg>
);
