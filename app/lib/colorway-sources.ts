import {buildColorway, codeForHex, type Colorway, readColorRows, type Swatch} from './keycap-colors.ts';

// Đọc bộ màu từ hai nguồn của thư viện `seed/colorways.json`. Hàm thuần nhận chữ, phần đọc file nằm ở scripts/import-colorways.ts.
// matrixzj (github.com/matrixzj/matrixzj.github.io, CC BY-NC-ND 4.0): mỗi bộ GMK một trang, mục "Color Codes" là bảng
// `| nhóm | màu nền | màu chữ |`. keysim (github.com/crsnbrt/keysim, MIT): mỗi colorway một file JSON ghi hex.

export const LIBRARY_SOURCES = ['matrixzj', 'keysim'] as const;
export type LibrarySource = (typeof LIBRARY_SOURCES)[number];
export type LibraryEntry = {name: string; source: LibrarySource} & Colorway;

/** Lý do bỏ một trang matrixzj: không có bảng, có mã không đổi ra hex được (Pantone, mã GMK hiếm), hoặc thiếu nhóm. */
export type SkipReason = 'no-table' | 'unreadable-code' | 'missing-group';

const SEPARATOR = /^:?-{3,}:?$/;
const cellsOf = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());

/** Các dòng của bảng ngay sau chữ "Color Codes:" (có trang viết liền "ColorCodes:"), bỏ dòng tiêu đề và dòng kẻ. */
const colorTable = (markdown: string): string[][] => {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(line => /^\s*\*?\s*colou?r\s*codes?\s*:/i.test(line));
  if (start < 0) return [];
  const table: string[][] = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) {
      if (table.length) break;
      continue;
    }
    if (!line.trim().startsWith('|')) break;
    table.push(cellsOf(line));
  }
  const separator = table.findIndex(cells => cells.length > 1 && cells.every(cell => SEPARATOR.test(cell)));
  return table.slice(separator + 1).filter(cells => cells.length >= 3 && cells[0]);
};

/** Tiêu đề trang, bỏ tên tiếng Trung ghi sau tên gốc ("Bingsu R2 红豆刨冰R2"). */
const titleOf = (fileName: string, markdown: string) =>
  (/^title:\s*(.+?)\s*$/m.exec(markdown)?.[1]?.replace(/^["']|["']$/g, '') ?? fileName.replace(/\.md$/, '').replaceAll('-', ' '))
    .replace(/[\u3000-\u9fff\uff00-\uffef].*$/u, '').trim();

/** Một trang bộ GMK của matrixzj. Mã đọc bằng `readCode`: mã GMK, RAL Design, hex và lỗi gõ 0/O đều nhận. */
export const parseMatrixzjPage = (fileName: string, markdown: string): {entry: LibraryEntry} | {skipped: SkipReason} => {
  const rows = colorTable(markdown);
  if (!rows.length) return {skipped: 'no-table'};
  const cells = readColorRows(rows.map(([group, base, legend]) => ({group: group!, base: base ?? null, legend: legend ?? null})));
  const {colorway, missing} = buildColorway(cells);
  if (!colorway) return {skipped: missing.some(group => cells.some(cell => cell.group === group)) ? 'unreadable-code' : 'missing-group'};
  return {entry: {name: `GMK ${titleOf(fileName, markdown)}`, source: 'matrixzj', ...colorway}};
};

const HEX = /^#[0-9a-f]{6}$/i;
const RGB = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i;
/** keysim ghi màu bằng `#rrggbb`, vài file ghi `rgb(r, g, b)`. */
const hexOf = (value: unknown) => {
  if (typeof value !== 'string') return null;
  if (HEX.test(value)) return value.toLowerCase();
  const rgb = RGB.exec(value)?.slice(1).map(Number);
  return rgb?.every(n => n <= 255) ? `#${rgb.map(n => n.toString(16).padStart(2, '0')).join('')}` : null;
};

/** Một colorway của keysim. `null` với file mẫu của repo (`COLORWAY_LABEL`) hoặc file thiếu màu. */
export const parseKeysimColorway = (json: unknown): LibraryEntry | null => {
  const {label, swatches} = (json ?? {}) as {label?: unknown; swatches?: Record<string, {background?: unknown; color?: unknown}>};
  if (typeof label !== 'string' || !label.trim() || label === 'COLORWAY_LABEL' || !swatches) return null;
  const swatch = (value: unknown): Swatch | null => {
    const hex = hexOf(value);
    return hex ? {code: codeForHex(hex), hex} : null;
  };
  const pair = (key: string) => {
    const [bg, fg] = [swatch(swatches[key]?.background), swatch(swatches[key]?.color)];
    return bg && fg ? {bg, fg} : null;
  };
  const [alpha, mod, accent] = [pair('base'), pair('mods'), pair('accent')];
  if (!alpha || !mod || !accent) return null;
  return {name: label.trim(), source: 'keysim', alpha, mod, accent};
};
