import {z} from 'zod';

// Màu keycap: bảng mã GMK và SA, cách đọc mã viết trong bài, và một bộ màu (colorway) gồm ba nhóm phím.
// Bảng mã chép từ keysim (github.com/crsnbrt/keysim, src/config/colors, giấy phép MIT); giá trị GMK trùng bảng ColorCodes
// của matrixzj. Màu trên màn hình chỉ gần đúng với nhựa thật. Module này không dùng `node:` vì trang và admin cùng dùng.

const table = (text: string) => {
  const parts = text.split(' ');
  const colors: Record<string, string> = {};
  for (let i = 0; i < parts.length; i += 2) colors[parts[i]!] = `#${parts[i + 1]}`;
  return colors;
};

export const PALETTES = {
  GMK: table('GE1 ebd400 CV f8c200 N6 e5a100 V2 ee6900 MG1 cb3d6e 3C c87e74 RO2 dd1126 V1 d02f1c P3 bc251e RO1 8d242f DY 5d437e TU2 00a4a9 TU1 00627a N5 0084c2 V4 00589f 3A 7fa580 3B 768e72 AE 689b34 N7 00773a BR1 653c25 WS4 eee2d0 WS1 f7f2ea CP e1dbd1 GR1 c5c7ca 2M c6c9c7 3K ccc6c0 T9 c3c3ba L9 d8d2c3 U9 aca693 CB 9b9284 BJ 91867a 2B 727474 CC 67635b N9 393b3b CR 171718'),
  SA: table('RAC a4211b RA ba1312 RAS 950013 RBC 733636 RCJ a698c5 RCR d37ba2 RCS dca2c8 RCU dd6151 RDA 6c3b7b RDD a40214 RDE 592254 RN a51b1b BBI 0a2040 BBJ 008fb0 BBQ 00a6b4 BDG 3690a1 BDH 005699 BED 003649 BE 006f9a BEY 4d8b92 BFJ 5991ae BFK 005190 BFL 579bad BFM abc6dc BFN 1a8ab7 BFO 9dc3cb BFP 0073a2 BFQ 66d0d0 BFR 293649 BFT 4b8599 BFU 00234e BGA 00466d BO 004c7f BX 37879d OAS ff6800 OAV ea4221 OBC e86700 OB d83712 ON e54e00 TAA 29211c TBN 483527 TBT beb098 TEA ccb18c TGG 95866f TGH 5b3314 TM d9c9a8 TN cab698 TU c8b290 NN 212224 YBP ffac00 YCB e1ba44 YCC f5d793 YCE ffdb58 YCF f7b03c YCH f2c700 YG c09541 YL d48600 YW c4852c YY f8cc2a GAA b3aea1 GAL c8c3b8 GA 94938f GAW aea38e GAY c9c5ba GBA a8a8a1 GB 30312e GCF beb6a7 GC 555657 GCS 8a806f GDC 6d6a64 GD 63696a GDV 938c83 GDX c3b39c GEA b0aea6 GE 5f5c52 GEQ 9d9682 GER c7c3b5 GEV 938778 GEW 3c4041 GEZ a19d93 GFD ccc4b3 GFE 9f9685 GFW 968e85 GGK c0b5aa GGM a7a7a2 GG 7b7873 GGT c2c1b9 GJV 887f77 GKH a8a8a6 GLK bdbfb8 GLY c5bdb2 GN a8a6a0 GO 75746e GPA 5d6060 GPR c6c0b8 GQM 464746 GRX cecabc GRY 979590 GSC 8b8e8e GSL c0c1bd GSM 455460 GSP 7d8181 GSU a39c94 GSX a9abaa GSY 817c74 GSZ 373738 GTA 4e5156 GTB b9b8ae GTC 95968d GTD 7d7c78 GTF c4bdac GTG 929289 GTH 989997 GTL afb0b1 GTM 959083 GTQ d7d1c1 GTR c7c7bf GTT a89f8d GTV 888477 GX 333430 GY 6e6d6b VAF 629990 VAG 249c78 VAT 93c247 VAV 7b9b48 VBQ 618a40 VBV 5dceba VCJ 007b45 VCK 008d52 VCM 008e43 VCO 69d0a5 VCS 00792c VF 5b7c5b VH 7c947d VV 005d35 WA e4dedd WAR aba18b WBO e3d5b9 WCK eee2d0 WEA ddd3c0 WFK e5e4df WFM e1d8cd WFO e4dbcc WQ dcd8cc WV dad4c4 WW e0d6c6'),
};
export type PaletteName = keyof typeof PALETTES;
/** Nguồn của bảng mã (keysim, MIT) và thư viện bộ GMK (matrixzj, CC BY-NC-ND 4.0), ghi công ở mọi chỗ dùng tới. */
export const KEYSIM_URL = 'https://github.com/crsnbrt/keysim';
export const MATRIXZJ_URL = 'https://matrixzj.github.io/docs/gmk-keycaps/';
export const PALETTE_NAMES = Object.keys(PALETTES) as PaletteName[];

export const KEY_GROUPS = ['alpha', 'mod', 'accent'] as const;
export type KeyGroup = (typeof KEY_GROUPS)[number];
export const GROUP_TEXT: Record<KeyGroup, {name: string; hint: string}> = {
  alpha: {name: 'Alpha', hint: 'Chữ cái, số'},
  mod: {name: 'Modifiers', hint: 'Phím chức năng'},
  accent: {name: 'Accent', hint: 'Esc, Enter'},
};
/** Nền của keycap và màu chữ in trên nó. */
export const PARTS = ['bg', 'fg'] as const;
export type Part = (typeof PARTS)[number];
export const PART_TEXT: Record<Part, string> = {bg: 'Nền', fg: 'Chữ'};

/** `code` ghi kèm tên bảng (`GMK CP`, `SA GDE`, `RAL 280 30 10`); `null` khi chỉ biết hex. */
const MISSING_COLOR = 'Cần đủ màu nền và màu chữ cho Alpha, Modifiers và Accent';
export const swatchSchema = z.strictObject({
  code: z.string().trim().min(1).max(40).nullable(),
  hex: z.string().regex(/^#[0-9a-f]{6}$/, 'Màu phải ở dạng #rrggbb'),
}, {error: MISSING_COLOR});
const pairSchema = z.strictObject({bg: swatchSchema, fg: swatchSchema}, {error: MISSING_COLOR});
export const colorwaySchema = z.strictObject({alpha: pairSchema, mod: pairSchema, accent: pairSchema}, {error: MISSING_COLOR});
export type Swatch = z.infer<typeof swatchSchema>;
export type Colorway = z.infer<typeof colorwaySchema>;

/** Màu của một mã trong bảng. Chỉ xét mã của chính bảng, để chuỗi như `constructor` trong link không thành màu. */
export const paletteHex = (name: PaletteName, code: string): string | undefined =>
  Object.hasOwn(PALETTES[name], code) ? PALETTES[name][code] : undefined;

/** Mã trong bảng có màu này, ưu tiên GMK. */
export const codeForHex = (hex: string): string | null => {
  for (const name of PALETTE_NAMES) {
    const code = Object.keys(PALETTES[name]).find(c => PALETTES[name][c] === hex.toLowerCase());
    if (code) return `${name} ${code}`;
  }
  return null;
};

/** Chữ ngắn hiện cạnh ô màu: mã GMK và SA bỏ tên bảng, RAL giữ nguyên, không có mã thì là hex. */
export const codeLabel = ({code, hex}: Swatch) => (code ? code.replace(/^(GMK|SA) /, '') : hex);

/** RAL Design `HHH LL CC` là Hue, Lightness, Chroma trong CIELCh; đổi sang sRGB theo D65. */
export const ralToHex = (h: number, l: number, c: number) => {
  const hr = (h * Math.PI) / 180;
  const fy = (l + 16) / 116;
  const fx = fy + (c * Math.cos(hr)) / 500;
  const fz = fy - (c * Math.sin(hr)) / 200;
  const f = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const [x, y, z] = [0.95047 * f(fx), f(fy), 1.08883 * f(fz)];
  const linear = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z];
  return `#${linear.map(v => {
    const gamma = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(gamma * 255))).toString(16).padStart(2, '0');
  }).join('')}`;
};

/**
 * Cách đọc được một mã viết trong bài. `hex`: bài ghi thẳng `#rrggbb`. `guess`: mã gõ nhầm 0 và O (`R01` là RO1).
 * `bad`: mã không đổi ra hex được, như Pantone hay mã GMK ngoài bảng. `missing`: bài không ghi mã cho ô này.
 */
export type CodeStatus = 'gmk' | 'sa' | 'ral' | 'hex' | 'guess' | 'bad' | 'missing';
export interface ReadCode { status: CodeStatus; swatch: Swatch | null; written: string }

const RAL_CODE = /^RAL\s*(\d{3})\s+(\d{2})\s+(\d{2})$/i;

export const readCode = (raw: string | null): ReadCode => {
  const written = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!written) return {status: 'missing', swatch: null, written};
  const bare = written.replace(/^GMK\s*/i, '').toUpperCase();
  const gmk = (code: string) => ({code: `GMK ${code}`, hex: paletteHex('GMK', code)!});
  if (paletteHex('GMK', bare)) return {status: 'gmk', swatch: gmk(bare), written};
  const sa = /^SA\s+(\S+)$/i.exec(written)?.[1]?.toUpperCase();
  const saHex = sa && paletteHex('SA', sa);
  if (saHex) return {status: 'sa', swatch: {code: `SA ${sa}`, hex: saHex}, written};
  if (/^#[0-9a-f]{6}$/i.test(written)) return {status: 'hex', swatch: {code: codeForHex(written), hex: written.toLowerCase()}, written};
  const ral = RAL_CODE.exec(written);
  if (ral) return {status: 'ral', swatch: {code: `RAL ${ral[1]} ${ral[2]} ${ral[3]}`, hex: ralToHex(Number(ral[1]), Number(ral[2]), Number(ral[3]))}, written};
  const guess = [bare.replaceAll('0', 'O'), bare.replaceAll('O', '0')].find(code => code !== bare && paletteHex('GMK', code));
  if (guess) return {status: 'guess', swatch: gmk(guess), written};
  return {status: 'bad', swatch: null, written};
};

/** Quy tên nhóm trong bảng màu của designer về nhóm phím trên web; `null` khi không rõ. Tên có thể kèm số: "Modifiers 2". */
export const groupOf = (name: string): KeyGroup | null => {
  const text = name.trim().toLowerCase().replace(/\s*\d+$/, '');
  if (/^(base )?(alphas?|base|all)$/.test(text)) return 'alpha';
  if (/^(modifiers?|mods?)$/.test(text)) return 'mod';
  if (text.startsWith('various') || /(^|\s)accents?$/.test(text) || text.startsWith('accent')) return 'accent';
  return null;
};

export type GroupChoice = KeyGroup | 'skip';

const BASE_ROW = /^(base|all)$/i;
const isBaseRow = (name: string | undefined) => BASE_ROW.test(name?.trim() ?? '');

/**
 * Nhóm mặc định của từng dòng. Dòng có tên rõ nhóm chọn trước, dòng sau trùng nhóm với dòng trước thì bỏ qua.
 * Dòng "Base" hay "ALL" chỉ lấy alpha, rồi tới mod, khi chưa dòng nào giữ nhóm đó, dù nó đứng trước dòng "Alphas".
 */
export const defaultGroups = (names: string[]): GroupChoice[] => {
  const taken = new Set<KeyGroup>();
  const choices: GroupChoice[] = names.map(() => 'skip');
  const claim = (i: number, group: KeyGroup | undefined) => {
    if (!group || taken.has(group)) return;
    taken.add(group);
    choices[i] = group;
  };
  names.forEach((name, i) => { if (!isBaseRow(name)) claim(i, groupOf(name) ?? undefined); });
  names.forEach((name, i) => { if (isBaseRow(name)) claim(i, (['alpha', 'mod'] as const).find(group => !taken.has(group))); });
  return choices;
};

/** Một dòng bảng màu như bài viết: tên nhóm, mã màu nền, mã màu chữ. */
export interface ColorRow { group: string; base: string | null; legend: string | null }

export interface ColorCell {
  group: GroupChoice;
  bg: Swatch | null;
  fg: Swatch | null;
  /** Tên nhóm như bài viết, để nhận ra dòng "Base". */
  name?: string;
}
export interface BuiltColorway {
  colorway: Colorway | null;
  /** Nhóm chưa đủ màu nền và màu chữ. */
  missing: KeyGroup[];
  /** Không có dòng nào là accent, nên accent lấy màu của mod. */
  accentFromMod: boolean;
}

/**
 * Ghép bộ màu từ các dòng đã chọn nhóm. Dòng đầu tiên của mỗi nhóm thắng; không có accent thì dùng màu mod.
 * Dòng "Base" hay "ALL" là màu của cả phần phím cơ bản: không dòng nào là alpha hoặc mod thì nhóm đó lấy màu dòng này.
 */
export const buildColorway = (cells: ColorCell[]): BuiltColorway => {
  const base = cells.find(cell => cell.group !== 'skip' && isBaseRow(cell.name));
  const first = (group: KeyGroup) => cells.find(cell => cell.group === group) ?? (group === 'accent' ? undefined : base);
  const pairOf = (group: KeyGroup) => {
    const cell = first(group);
    return cell?.bg && cell.fg ? {bg: cell.bg, fg: cell.fg} : null;
  };
  const accentFromMod = !first('accent');
  const pairs = {alpha: pairOf('alpha'), mod: pairOf('mod'), accent: accentFromMod ? pairOf('mod') : pairOf('accent')};
  const missing = KEY_GROUPS.filter(group => !pairs[group] && !(group === 'accent' && accentFromMod));
  if (missing.length || !pairs.alpha || !pairs.mod || !pairs.accent) return {colorway: null, missing, accentFromMod};
  return {colorway: {alpha: pairs.alpha, mod: pairs.mod, accent: pairs.accent}, missing, accentFromMod};
};

/** Đọc mã của từng dòng; nhóm lấy theo tên dòng, trừ khi admin đã chọn lại. */
export const readColorRows = (rows: ColorRow[], groups: GroupChoice[] = defaultGroups(rows.map(row => row.group))): ColorCell[] =>
  rows.map((row, i) => ({group: groups[i] ?? 'skip', name: row.group, bg: readCode(row.base).swatch, fg: readCode(row.legend).swatch}));

// Phối màu trong link chia sẻ: `nền.chữ-nền.chữ-nền.chữ` theo thứ tự alpha, mod, accent. Mã GMK và SA ghi trơn
// (hai bảng không trùng mã nào), màu khác ghi 6 chữ số hex.

const HEX_TOKEN = /^[0-9a-f]{6}$/;
/** Mã GMK hay SA của chính ô màu được giữ, vì vài mã SA trùng màu với mã GMK (SA WCK và GMK WS4). */
const tokenOf = ({code, hex}: Swatch) => {
  const own = /^(GMK|SA) (\S+)$/.exec(code ?? '');
  if (own && paletteHex(own[1] as PaletteName, own[2]!) === hex) return own[2]!;
  return codeForHex(hex)?.replace(/^(GMK|SA) /, '') ?? hex.slice(1);
};

const swatchOfToken = (token: string): Swatch | null => {
  if (HEX_TOKEN.test(token)) return {code: codeForHex(`#${token}`), hex: `#${token}`};
  for (const name of PALETTE_NAMES) {
    const hex = paletteHex(name, token);
    if (hex) return {code: `${name} ${token}`, hex};
  }
  return null;
};

export const encodeMix = (colors: Colorway) => KEY_GROUPS.map(group => PARTS.map(part => tokenOf(colors[group][part])).join('.')).join('-');

/** `null` khi chuỗi sai dạng hoặc có mã lạ. */
export const decodeMix = (text: string): Colorway | null => {
  const groups = text.split('-');
  if (groups.length !== KEY_GROUPS.length) return null;
  const pairs = groups.map(group => group.split('.').map(swatchOfToken));
  if (pairs.some(pair => pair.length !== 2 || pair.some(swatch => !swatch))) return null;
  const pair = (i: number) => ({bg: pairs[i]![0]!, fg: pairs[i]![1]!});
  return {alpha: pair(0), mod: pair(1), accent: pair(2)};
};

/** Pha màu với trắng; `amount` là phần trắng, từ 0 tới 1. Dùng cho nền sân khấu sau bàn phím. */
export const mixWhite = (hex: string, amount: number) =>
  `#${[1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(value + (255 - value) * amount).toString(16).padStart(2, '0');
  }).join('')}`;
