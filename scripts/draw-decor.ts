import {mkdirSync, writeFileSync} from 'node:fs';
import {KEY_COLORS, type Key, KEYS, keyTone} from '../app/lib/keyboard-keys.ts';

/**
 * Hình trang trí của trang công khai. Ba file mạch là mask: CSS tô màu theo theme, nên ở đây chỉ có nét.
 * `signals.ts` là đường đi của các dây hàng, để tín hiệu chạy đúng trên nét mạch.
 * Mạch vẽ theo chân switch MX thật: phím cách nhau 19,05 mm, lỗ giữa 4 mm, hai chân hàn lệch nhau.
 */
const n = (v: number) => Number(v.toFixed(1));
type Point = [x: number, y: number];
const line = (points: Point[]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
const ring = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
const rect = (x: number, y: number, w: number, h: number) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;

/** Độ lệch của từng hàng phím, tính theo 1u. Đi ra rồi đi về để dây cột không phải chéo quá nửa phím. */
const STAGGER = [0, 0.5, 0.75, 1.25, 0.75, 0.5];
const stagger = (row: number) => STAGGER[row % STAGGER.length]!;

/** Nét đồng, vòng hàn (tô rỗng giữa) và nét in trắng của một tấm mạch. `mm` là số pixel của 1 mm. */
class Board {
  traces = ''; pads = ''; silk = '';
  readonly mm: number;
  constructor(mm: number) { this.mm = mm; }

  trace(...points: Point[]) { this.traces += line(points); }
  /** Đi ngang, chéo 45 độ rồi lại đi ngang; `bend` là chỗ bắt đầu chéo. */
  jog([x1, y1]: Point, [x2, y2]: Point, bend: number) {
    this.trace([x1, y1], [bend, y1], [bend + Math.abs(y2 - y1) * Math.sign(x2 - x1), y2], [x2, y2]);
  }
  via(x: number, y: number) { this.pads += ring(x, y, this.mm * 0.95) + ring(x, y, this.mm * 0.45); }

  /** Trả về hai chân hàn: chân cột và chân đi ra diode. */
  mxSwitch(x: number, y: number): {col: Point; diode: Point} {
    const {mm} = this;
    const col: Point = [x - 3.81 * mm, y - 2.54 * mm], diode: Point = [x + 2.54 * mm, y - 5.08 * mm];
    for (const [px, py] of [col, diode]) this.pads += ring(px, py, 1.35 * mm) + ring(px, py, 0.7 * mm);
    this.silk += ring(x, y, 2 * mm) + ring(x - 5.08 * mm, y, 0.85 * mm) + ring(x + 5.08 * mm, y, 0.85 * mm);
    const s = 7 * mm, c = 2.4 * mm;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      this.silk += line([[x + sx * s, y + sy * (s - c)], [x + sx * s, y + sy * s], [x + sx * (s - c), y + sy * s]]);
    }
    return {col, diode};
  }

  /** Một mảng phím lệch hàng: cột nối dọc, mỗi phím qua một diode xuống dây hàng. Trả về độ cao các dây hàng. */
  matrix(x0: number, y0: number, columns: number, rows: number, has: (c: number, r: number) => boolean = () => true): number[] {
    const {mm} = this, pitch = 19.05 * mm;
    const above: (Point | undefined)[] = [];
    return Array.from({length: rows}, (_, r) => {
      const y = y0 + r * pitch, rowY = y + 8.6 * mm;
      for (let c = 0; c < columns; c++) {
        if (!has(c, r)) { above[c] = undefined; continue; }
        const x = x0 + (c + stagger(r)) * pitch;
        const {col, diode} = this.mxSwitch(x, y);
        const from = above[c];
        if (from) {
          const dx = col[0] - from[0], turn = col[1] - 4 * mm - Math.abs(dx);
          this.trace(from, [from[0], turn], [col[0], turn + Math.abs(dx)], col);
        }
        above[c] = col;
        const dX = x + 8.5 * mm, dY = y + 0.5 * mm;
        this.pads += rect(dX - 0.8 * mm, dY - 2.6 * mm, 1.6 * mm, 1.6 * mm) + rect(dX - 0.8 * mm, dY + 1.4 * mm, 1.6 * mm, 1.6 * mm);
        this.trace(diode, [dX - (dY - 4.5 * mm - diode[1]), diode[1]], [dX, dY - 4.5 * mm], [dX, dY - 2 * mm]);
        this.trace([dX, dY + 2 * mm], [dX, rowY]);
      }
      return rowY;
    });
  }

  /** Chip vuông chân bốn phía. Trả về đầu chân ở mỗi phía. */
  chip(x: number, y: number, size: number, pins: number) {
    const {mm} = this, half = size / 2, step = size / (pins + 1), w = step * 0.5, l = 1.9 * mm;
    this.silk += rect(x - half, y - half, size, size) + ring(x - half + 2.2 * mm, y - half + 2.2 * mm, 0.7 * mm);
    const at = Array.from({length: pins}, (_, i) => -half + (i + 1) * step);
    for (const o of at) {
      this.pads += rect(x + o - w / 2, y - half - l - 2, w, l) + rect(x + o - w / 2, y + half + 2, w, l)
        + rect(x - half - l - 2, y + o - w / 2, l, w) + rect(x + half + 2, y + o - w / 2, l, w);
    }
    const out = half + l + 2;
    return {left: at.map((o): Point => [x - out, y + o]), right: at.map((o): Point => [x + out, y + o]), top: at.map((o): Point => [x + o, y - out]), bottom: at.map((o): Point => [x + o, y + out])};
  }

  lines = () => `<path fill="none" stroke="#000" stroke-width="${n(this.mm * 0.5)}" stroke-linejoin="round" d="${this.traces}"/><path fill="none" stroke="#000" stroke-width="${n(this.mm * 0.3)}" d="${this.silk}"/>`;
  solder = () => `<path fill-rule="evenodd" d="${this.pads}"/>`;
}

const svg = (width: number, height: number, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>\n`;
const save = (file: string, text: string) => { writeFileSync(file, text); console.log(file, `${Math.round(text.length / 1024)} KB`); };
mkdirSync('app/decor', {recursive: true});

/** Cả hai tấm mạch rộng 2560 và đặt giữa trang. Nội dung chiếm 660 đến 1900, nên phần dày nằm ngoài khoảng đó. */
const WIDTH = 2560;

{
  const height = 720, b = new Board(4);
  const rows = b.matrix(-60, 38, 9, 9, (c, r) => c + stagger(r) < 8.9);
  // Dây hàng gom thành một bó, chạy chéo qua giữa trang tới chip bên phải.
  const chip = b.chip(2090, 300, 88, 9);
  const signals = rows.map((y, i) => {
    const lane = 250 + i * 11, before = b.traces.length;
    b.trace([0, y], [660, y]);
    b.jog([660, y], [1100, lane], 672 + Math.abs(i - 3) * 6);
    b.trace([1100, lane], [1480 - i * 4.6, lane], [1480 - i * 4.6 + Math.abs(chip.left[i]![1] - lane), chip.left[i]![1]], chip.left[i]!);
    // Ba đoạn nối đuôi nhau, nên bỏ các lệnh nhấc bút ở giữa để thành một nét liền.
    return b.traces.slice(before).replaceAll(/(?!^)M/g, 'L');
  });
  const right = b.matrix(2235, 38, 5, 9);
  right.forEach((y, i) => {
    const pin = chip.right[i]!, x = 2150 + Math.abs(i - 4) * 5;
    if (Math.abs(y - pin[1]) < 70) b.jog(pin, [WIDTH, y], x);
    else { b.trace([2196, y], [WIDTH, y]); b.via(2192, y); }
  });
  chip.top.forEach(([x, y], i) => { const end = 150 - i * 13; b.trace([x, y], [x, end + 20], [x - 20, end], [x - 20, end - 24]); b.via(x - 20, end - 24); });
  chip.bottom.forEach(([x, y], i) => { const end = 420 + i * 22; b.trace([x, y], [x, end], [x - 30, end + 30]); b.via(x - 30, end + 30); });
  save('app/decor/pcb-lines.svg', svg(WIDTH, height, b.lines()));
  save('app/decor/pcb-pads.svg', svg(WIDTH, height, b.solder()));
  save('app/decor/signals.ts', `// Tạo bằng scripts/draw-decor.ts, đừng sửa tay.\nexport const SIGNAL_BOX = '0 0 ${WIDTH} ${height}';\nexport const SIGNAL_PATHS = [\n${signals.map(d => `  '${d}',\n`).join('')}];\n`);
}

{
  // Cùng mạch đó nhìn gần, cho phần nền hai bên.
  const height = 1600, b = new Board(9);
  /** Dây hàng dừng ở một lỗ via, so le nhau để không thành một mép thẳng. */
  const end = (y: number, from: number, to: number) => { b.trace([from, y], [to - Math.sign(to - from) * 8, y]); b.via(to, y); };
  b.matrix(-120, 100, 5, 9, (c, r) => c + stagger(r) < 4).forEach((y, i) => end(y, 0, 606 - (i * 2 % 5) * 34));
  b.matrix(1990, 100, 4, 9).forEach((y, i) => end(y, WIDTH, 1954 + (i * 3 % 5) * 30));
  save('app/decor/pcb-close.svg', svg(WIDTH, height, b.lines() + b.solder()));
}

/** Bàn phím 60% tách lớp, nhìn chéo. Mỗi lớp một file cùng khung hình, để CSS ráp vào và tách ra: case, PCB, plate kèm switch, keycap. */
{
  const U = 30, cos = 0.9, sinX = 0.2, sinY = 0.46, skew = 0.52;
  const at = (x: number, y: number, z: number): Point => [(x * cos - y * skew) * U, (x * sinX + y * sinY) * U - z];
  const quad = (x: number, y: number, w: number, h: number, z: number) => `${line([at(x, y, z), at(x + w, y, z), at(x + w, y + h, z), at(x, y + h, z)])}z`;
  /** Hai mặt bên nhìn thấy được: trước và phải. */
  const front = (x: number, y: number, w: number, h: number, z0: number, z1: number, i = 0) => `${line([at(x, y + h, z0), at(x + w, y + h, z0), at(x + w - i, y + h - i, z1), at(x + i, y + h - i, z1)])}z`;
  const side = (x: number, y: number, w: number, h: number, z0: number, z1: number, i = 0) => `${line([at(x + w, y, z0), at(x + w, y + h, z0), at(x + w - i, y + h - i, z1), at(x + w - i, y + i, z1)])}z`;
  const fill = (color: string, d: string) => `<path fill="${color}" d="${d}"/>`;
  const slab = (z: number, thick: number, pad: number, top: string, edge: string, dark: string, holes = '') => {
    const box = [-pad, -pad, 15 + 2 * pad, 5 + 2 * pad] as const;
    return fill(edge, front(...box, z - thick, z)) + fill(dark, side(...box, z - thick, z)) + `<path fill="${top}" fill-rule="evenodd" d="${quad(...box, z)}${holes}"/>`;
  };
  const keys = [...KEYS['60']].sort((a, b) => a.y - b.y || a.x - b.x);
  const middle = (k: Key) => [k.x + k.w / 2, k.y + 0.5] as const;
  const holes = (size: number, z: number) => keys.map(k => { const [x, y] = middle(k); return quad(x - size / 2, y - size / 2, size, size, z); }).join('');

  const caseZ = 0, pcbZ = 62, plateZ = 124, switchZ = 132, capZ = 206;
  const caseLayer = fill('#b6b7ba', front(-0.5, -0.5, 16, 6, -34, caseZ)) + fill('#999a9e', side(-0.5, -0.5, 16, 6, -34, caseZ))
    + `<path fill="#f6f6f4" fill-rule="evenodd" d="${quad(-0.5, -0.5, 16, 6, caseZ)}${quad(0, 0, 15, 5, caseZ)}"/>` + fill('#999a9e', quad(0, 0, 15, 5, caseZ)) + fill('#6c6e75', quad(0.25, 0.45, 14.75, 4.55, caseZ));
  const pcbLayer = slab(pcbZ, 5, 0, '#4a4c52', '#35373c', '#27292d') + fill('#f7c62f', keys.map(k => { const [x, y] = middle(k); return quad(x - 0.3, y - 0.25, 0.16, 0.16, pcbZ) + quad(x + 0.12, y - 0.34, 0.16, 0.16, pcbZ); }).join('')) + fill('#121315', holes(0.2, pcbZ));
  const plateLayer = slab(plateZ, 4, 0, '#f7c62f', '#b48608', '#8f6a05')
    + keys.map(k => {
      const [x, y] = middle(k), s = 0.68;
      const box = [x - s / 2, y - s / 2, s, s] as const;
      return fill('#18191b', front(...box, plateZ, switchZ, 0.08) + side(...box, plateZ, switchZ, 0.08)) + fill('#36383d', quad(x - s / 2 + 0.08, y - s / 2 + 0.08, s - 0.16, s - 0.16, switchZ)) + fill('#cf3418', quad(x - 0.12, y - 0.12, 0.24, 0.24, switchZ + 4));
    }).join('');
  const capsLayer = keys.map(k => {
    const {base, top} = KEY_COLORS[keyTone(k)], g = 0.04, i = 0.12;
    const box = [k.x + g, k.y + g, k.w - 2 * g, 1 - 2 * g] as const;
    return fill(base, front(...box, capZ, capZ + 13, i) + side(...box, capZ, capZ + 13, i)) + fill(top, quad(k.x + g + i, k.y + g + i, k.w - 2 * (g + i), 1 - 2 * (g + i), capZ + 13));
  }).join('');
  const corners = [at(-0.5, 5.5, 0), at(15.5, -0.5, 0), at(0, 0, capZ + 13), at(15.5, 5.5, -34)];
  const x0 = corners[0]![0] - 2, x1 = corners[1]![0] + 2, y0 = corners[2]![1] - 2, y1 = corners[3]![1] + 2;
  for (const [name, body] of Object.entries({case: caseLayer, pcb: pcbLayer, plate: plateLayer, caps: capsLayer})) {
    save(`public/layouts/exploded-${name}.svg`, svg(Math.ceil(x1 - x0), Math.ceil(y1 - y0), `<g transform="translate(${n(-x0)} ${n(-y0)})">${body}</g>`));
  }
}
