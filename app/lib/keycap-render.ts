import {HALF_TURN, type Key, KEY_BOX, KEYS} from './keyboard-keys.ts';
import type {Colorway, KeyGroup} from './keycap-colors.ts';
import type {Layout} from './layouts.ts';

// Bàn phím tô theo một bộ keycap, dựng hình như keysim (github.com/crsnbrt/keysim, src/components/keyboard/geometry.js):
// mỗi keycap là một khối có mặt trên thu nhỏ và nghiêng theo hàng, chiếu phối cảnh nhẹ từ phía trước rồi đổ bóng bằng hai đèn.
// Hàm thuần, không dùng `node:`: trang công khai và admin vẽ SVG từ kết quả này.

type Vec = [number, number, number];
/** Điểm trên màn hình: x, y theo pixel, và độ sâu để xếp thứ tự vẽ. */
type Projected = [number, number, number];

export interface BoardPolygon { points: string; fill: string; blur?: number }
export interface BoardLegend { text: string; transform: string; x: number; y: number; size: number; fill: string; isCentered: boolean }
/** Một keycap, hoặc một phần vỏ. Vẽ theo thứ tự trong mảng: xa trước, gần sau. */
export interface BoardPart { polygons: BoardPolygon[]; legends: BoardLegend[] }
export interface BoardDrawing { width: number; height: number; parts: BoardPart[] }

export interface BoardOptions {
  layout: Layout;
  colors: Colorway;
  /** Pixel của 1u. */
  unit: number;
  /** Góc nghiêng của camera so với nhìn thẳng từ trên xuống. */
  tilt?: number;
  caseColor?: string;
}

/** Vỏ nhôm xám sáng. */
export const CASE_COLOR = '#cfd0d3';

const SHIFTED: Record<string, string> = {
  '`': '~', '1': '!', '2': '@', '3': '#', '4': '$', '5': '%', '6': '^', '7': '&', '8': '*', '9': '(', '0': ')', '-': '_', '=': '+',
  '[': '{', ']': '}', '\\': '|', ';': ':', "'": '"', ',': '<', '.': '>', '/': '?',
};
const MOD_LEGEND: Record<string, string> = {
  Back: '← Backspace', Tab: 'Tab ⇥', Caps: 'Caps Lock', Enter: '↵ Enter', Shift: '⇧ Shift', Esc: 'Esc', Ent: 'Enter', Prt: 'PrtSc', Scr: 'ScrLk', Pau: 'Pause',
};
/** Chữ của các phím này nằm giữa theo chiều dọc, như trên bộ GMK. */
const CENTERED = new Set(['Back', 'Tab', 'Caps', 'Enter', 'Shift']);
const ARROWS = new Set(['↑', '←', '↓', '→']);

/** Số và dấu chấm của numpad là alpha như bộ GMK, kể cả phím 0 rộng 2u mà `isModifier` coi là phím chức năng. */
const isNumpadAlpha = (k: Key) => k.isNumpad === true && /^[0-9.]$/.test(k.label);
/** Nhóm màu theo keysim: Esc và Enter là accent, `\` và Space là alpha, mũi tên là mod. */
export const keyGroup = (k: Key): KeyGroup =>
  k.label === 'Esc' || k.label === 'Enter' || k.label === 'Ent' ? 'accent' : k.label === '\\' || isNumpadAlpha(k) ? 'alpha' : k.isModifier ? 'mod' : 'alpha';
const hasModLegend = (k: Key) => k.label === 'Esc' || (k.isModifier && k.label !== '\\' && !isNumpadAlpha(k));

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
const average = (points: Vec[]): Vec => [0, 1, 2].map(j => points.reduce((sum, p) => sum + p[j]!, 0) / points.length) as Vec;

const L1 = norm([4, 20, 8]);
const L2 = norm([-4, 3, -10]);
const light = (n: Vec) => 0.42 + 0.6 * Math.max(0, dot(n, L1)) + 0.15 * Math.max(0, dot(n, L2));
const shade = (hex: string, k: number) =>
  `rgb(${[1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))).join(' ')})`;

/**
 * Các đỉnh của một keycap kiểu Cherry: chân rộng w×d, cao 0.5u, mặt trên thu 0.15u hai bên và phía trước, 0.05u phía sau,
 * góc vát 0.05u. Mỗi hàng R1–R4 nghiêng một kiểu; phím cao 2u (numpad) không nghiêng.
 */
const capVertices = (w: number, d: number, row: number, isTall: boolean): Vec[] => {
  const [inset, insetBack, bevel, height] = [0.15, 0.05, 0.05, 0.5];
  let v: Vec[] = [
    [0, 0, 0], [w, 0, 0], [w, 0, d], [0, 0, d],
    [inset, height, insetBack + bevel], [inset + bevel, height, insetBack], [w - inset - bevel, height, insetBack], [w - inset, height, insetBack + bevel],
    [w - inset, height, d - inset - bevel], [w - inset - bevel, height, d - inset], [inset + bevel, height, d - inset], [inset, height, d - inset - bevel],
    [inset, height, insetBack], [w - inset, height, insetBack], [inset, height, d - inset],
  ];
  const back = [4, 5, 6, 7, 12, 13];
  const front = [8, 9, 10, 11, 14];
  const lower = (distance: number) => {
    for (const j of [...back, ...front]) v[j]![1] -= distance;
  };
  const rotateX = (t: number) => { v = v.map(p => [p[0], p[1] * Math.cos(t) - p[2] * Math.sin(t), p[1] * Math.sin(t) + p[2] * Math.cos(t)]); };
  const lift = (t: number) => { for (const p of v) p[1] += t; };
  if (isTall && w < 1.25) lower(0.1);
  if (row === 1) lower(-0.05);
  if (row === 2 && !isTall) lower(0.1);
  if (row === 3 && !isTall) { lower(0.1); rotateX(-0.1); lift(-0.1); }
  if (row === 4 && !isTall) { rotateX(-0.2); lift(-0.19); }
  return v;
};

/** Bốn mặt bên, bốn góc vát, rồi mặt trên. */
const WALLS = [[0, 1, 6, 5], [1, 2, 8, 7], [2, 3, 10, 9], [3, 0, 4, 11], [1, 7, 6], [2, 9, 8], [3, 11, 10], [0, 5, 4]];
const TOP = [4, 5, 6, 7, 8, 9, 10, 11];

export const renderKeyboard = ({layout, colors, unit: U, tilt = 38, caseColor = CASE_COLOR}: BoardOptions): BoardDrawing => {
  const box = KEY_BOX[layout];
  const keys = KEYS[layout];

  // Camera nhìn từ phía trước, nghiêng `tilt` độ so với nhìn thẳng từ trên xuống.
  const phi = ((90 - tilt) * Math.PI) / 180;
  const [sinP, cosP] = [Math.sin(phi), Math.cos(phi)];
  const [cx, cz] = [box[0] + box[2] / 2, box[1] + box[3] / 2];
  const distance = 2.6 * Math.max(box[2], 12);
  const camera: Vec = [0, sinP * distance, cosP * distance];
  const relative = (p: Vec): Vec => [p[0] - cx, p[1], p[2] - cz];
  const project = (p: Vec): Projected => {
    const q = relative(p);
    const depth = distance - q[1] * sinP - q[2] * cosP;
    const k = distance / depth;
    return [q[0] * k * U, -(q[1] * cosP - q[2] * sinP) * k * U, depth];
  };

  const seen: Projected[] = [];
  type RawPolygon = {points: Projected[]; fill: string; blur?: number};
  const polygon = (points: Vec[], fill: string, blur?: number): RawPolygon => {
    const projected = points.map(project);
    seen.push(...projected);
    return blur === undefined ? {points: projected, fill} : {points: projected, fill, blur};
  };
  const facing = (points: Vec[], inside: Vec) => {
    let n = norm(cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!)));
    const center = average(points);
    if (dot(n, sub(center, inside)) < 0) n = [-n[0], -n[1], -n[2]];
    return {n, isVisible: dot(n, sub(camera, relative(center))) > 0.0001};
  };

  // Hàng của keycap theo keysim: bàn 5 hàng thì hàng trên cùng là R1, bàn có hàng F thì hàng F và hàng số cùng là R1.
  const isTallBoard = new Set(keys.map(k => Math.floor(k.y + 1e-6))).size > 5;
  const rowOf = (k: Key) => {
    const floor = Math.floor(k.y + 1e-6);
    return Math.min(4, Math.max(1, isTallBoard ? Math.max(1, floor) : floor + 1));
  };
  const toWorld = (k: Key, p: Vec): Vec => {
    let [x, z] = [k.x + p[0], k.y + p[2]];
    if (k.half) {
      const turn = HALF_TURN[k.half];
      const a = (turn.deg * Math.PI) / 180;
      const [dx, dz] = [x - turn.x, z - turn.y];
      [x, z] = [turn.x + dx * Math.cos(a) - dz * Math.sin(a) + turn.shift, turn.y + dx * Math.sin(a) + dz * Math.cos(a)];
    }
    return [x, p[1] - 0.05, z];
  };

  type RawLegend = Omit<BoardLegend, 'transform'> & {matrix: number[]};
  const caps = keys.map(k => {
    const tone = colors[keyGroup(k)];
    const [w, d] = [k.w - 0.05, k.h - 0.05];
    const v = capVertices(w, d, rowOf(k), k.h >= 2).map(p => toWorld(k, p));
    const inside = average(v.slice(0, 4));
    inside[1] += 0.2;
    const polygons: RawPolygon[] = [];
    for (const face of [...WALLS, TOP]) {
      const points = face.map(j => v[j]!);
      const {n, isVisible} = facing(points, inside);
      if (isVisible) polygons.push(polygon(points, shade(tone.bg.hex, light(n))));
    }

    // Chữ in trên mặt phím: vẽ trong khung phẳng của mặt trên rồi đổi sang màn hình bằng ma trận affine.
    const [a, b, c] = [project(v[12]!), project(v[13]!), project(v[14]!)];
    const [tw, td] = [(w - 0.3) * U, (d - 0.2) * U];
    const matrix = [(b[0] - a[0]) / tw, (b[1] - a[1]) / tw, (c[0] - a[0]) / td, (c[1] - a[1]) / td, a[0], a[1]];
    const legend = (text: string, x: number, y: number, size: number, isCentered = false): RawLegend =>
      ({text, x, y, size, isCentered, fill: tone.fg.hex, matrix});
    const pad = 0.07 * U;
    let legends: RawLegend[] = [];
    if (k.label === 'Space') legends = [];
    else if (ARROWS.has(k.label)) legends = [legend(k.label, tw / 2, td / 2 + 0.11 * U, 0.32 * U, true)];
    else if (hasModLegend(k)) {
      const size = 0.19 * U;
      legends = [legend(MOD_LEGEND[k.label] ?? k.label, pad, CENTERED.has(k.label) ? td / 2 + size * 0.36 : 0.06 * U + size, size)];
    } else if (!k.isNumpad && SHIFTED[k.label]) {
      legends = [legend(SHIFTED[k.label]!, pad, 0.29 * U, 0.26 * U), legend(k.label, pad, 0.6 * U, 0.26 * U)];
    } else legends = [legend(k.label, pad, 0.42 * U, 0.4 * U)];
    return {depth: project(average(v.slice(0, 4)))[2], polygons, legends};
  });
  caps.sort((p, q) => q.depth - p.depth);

  // Vỏ nhôm: lòng chứa phím, mép trên, mặt trước có độ dày, bóng đổ mờ bên dưới.
  const [top, bottom, floor, bezel] = [0.1, -0.75, -0.05, 0.42];
  const [xi0, xi1, zi0, zi1] = [box[0] - 0.1, box[0] + box[2] + 0.05, box[1] - 0.1, box[1] + box[3] + 0.05];
  const [xo0, xo1, zo0, zo1] = [xi0 - bezel, xi1 + bezel, zi0 - bezel, zi1 + bezel + 0.08];
  const caseShade = (n: Vec, k = 1) => shade(caseColor, light(n) * k);
  const behind = [
    polygon([[xo0 + 0.5, bottom, zo0 + 0.6], [xo1 - 0.5, bottom, zo0 + 0.6], [xo1 + 0.3, bottom, zo1 + 0.9], [xo0 - 0.3, bottom, zo1 + 0.9]], 'rgb(0 0 0 / .32)', Math.round(0.45 * U)),
    polygon([[xo0, top, zo0], [xo1, top, zo0], [xo1, top, zo1], [xo0, top, zo1]], caseShade([0, 1, 0])),
    polygon([[xi0, floor, zi0], [xi1, floor, zi0], [xi1, floor, zi1], [xi0, floor, zi1]], shade(caseColor, 0.32)),
    polygon([[xi0, floor, zi0], [xi1, floor, zi0], [xi1, top, zi0], [xi0, top, zi0]], caseShade([0, 0, 1], 0.7)),
    polygon([[xi0, floor, zi0], [xi0, top, zi0], [xi0, top, zi1], [xi0, floor, zi1]], caseShade([1, 0, 0], 0.75)),
    polygon([[xi1, floor, zi0], [xi1, top, zi0], [xi1, top, zi1], [xi1, floor, zi1]], caseShade([-1, 0, 0], 0.75)),
  ];
  const front = [
    polygon([[xo0, top, zi1], [xo1, top, zi1], [xo1, top, zo1], [xo0, top, zo1]], caseShade([0, 1, 0])),
    polygon([[xo0, top, zo1], [xo1, top, zo1], [xo1, bottom, zo1], [xo0, bottom, zo1]], caseShade([0, 0, 1], 0.78)),
  ];

  // Dời mọi thứ để hình nằm gọn trong khung, chừa lề nửa phím.
  const margin = 0.5 * U;
  const minX = Math.min(...seen.map(p => p[0]));
  const minY = Math.min(...seen.map(p => p[1]));
  const [ox, oy] = [margin - minX, margin - minY];
  const fixed = (n: number, digits = 1) => Number(n.toFixed(digits));
  const toPolygon = ({points, fill, blur}: RawPolygon): BoardPolygon => ({
    points: points.map(p => `${(p[0] + ox).toFixed(1)},${(p[1] + oy).toFixed(1)}`).join(' '), fill, ...(blur === undefined ? {} : {blur}),
  });
  const toLegend = ({matrix, ...rest}: RawLegend): BoardLegend => {
    const [m0, m1, m2, m3, m4, m5] = matrix as [number, number, number, number, number, number];
    return {...rest, x: fixed(rest.x), y: fixed(rest.y), size: fixed(rest.size), transform: `matrix(${[m0, m1, m2, m3, m4 + ox, m5 + oy].map(n => n.toFixed(4)).join(' ')})`};
  };
  const parts = [{polygons: behind, legends: []}, ...caps, {polygons: front, legends: []}]
    .map(part => ({polygons: part.polygons.map(toPolygon), legends: part.legends.map(toLegend)}));
  return {
    parts,
    width: Math.ceil(Math.max(...seen.map(p => p[0])) - minX + 2 * margin),
    height: Math.ceil(Math.max(...seen.map(p => p[1])) - minY + 2 * margin),
  };
};

/** Cỡ 1u để bàn phím rộng khoảng 1000px như bản mẫu; khung nhỏ hơn thì SVG tự co. */
export const unitFor = (layout: Layout, max = 48) => Math.min(max, Math.floor(1000 / (KEY_BOX[layout][2] + 4.2)));
