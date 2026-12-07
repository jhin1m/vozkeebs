import type {boards} from '../db/schema.ts';
import {type Layout, LAYOUTS} from './layouts.ts';
import type {PriceRange} from './price.ts';

/** Một dòng do `scripts/parse-sheet.py` tách từ file xlsx. */
export interface SheetRow {
  id: string;
  layout: Layout;
  name: string;
  maker: string;
  mount: string;
  ship: string;
  retail: PriceRange | null;
  market: PriceRange | null;
  notes: string[];
  rare: boolean;
}

export type SheetBoard = Pick<typeof boards.$inferSelect,
  'slug' | 'name' | 'maker' | 'layout' | 'mounting' | 'shipYears' | 'notes' | 'isRare' | 'retailMin' | 'retailMax' | 'marketMin' | 'marketMax'>;

const known = (text: string) => (text === '' || text === '~' ? null : text);

export const toSheetBoard = (row: SheetRow): SheetBoard => ({
  slug: row.id,
  name: row.name,
  maker: row.maker,
  layout: row.layout,
  mounting: known(row.mount),
  shipYears: known(row.ship),
  notes: row.notes,
  isRare: row.rare,
  retailMin: row.retail?.[0] ?? null,
  retailMax: row.retail?.[1] ?? null,
  marketMin: row.market?.[0] ?? null,
  marketMax: row.market?.[1] ?? null,
});

const isRange = (value: unknown) =>
  value === null || (Array.isArray(value) && value.length === 2 && value.every(Number.isInteger) && value[0] <= value[1]);

/** Chặn file hỏng từ đầu, vì file rỗng sẽ báo mọi phím đã biến mất khỏi sheet. */
export const readSheet = (data: unknown): SheetBoard[] => {
  if (!Array.isArray(data) || !data.length) throw new Error('File sheet không có dòng nào');
  const seen = new Set<string>();
  return (data as SheetRow[]).map((row, i) => {
    const where = `Dòng ${i + 1} (${row?.name ?? 'không tên'})`;
    if (!row?.id || !row.name || !LAYOUTS.includes(row.layout)) throw new Error(`${where}: thiếu id, tên hoặc layout lạ`);
    if (!isRange(row.retail) || !isRange(row.market)) throw new Error(`${where}: khoảng giá không phải hai số nguyên`);
    if (seen.has(row.id)) throw new Error(`${where}: trùng id ${row.id}`);
    seen.add(row.id);
    return toSheetBoard(row);
  });
};

export type SheetProposal =
  | {change: 'new'; board: SheetBoard}
  | {change: 'update'; slug: string; fields: Partial<SheetBoard>}
  | {change: 'missing'; slug: string};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Ô trống trong sheet nghĩa là chưa biết, không phải đề nghị xoá thứ đang có. */
const changedFields = (sheet: SheetBoard, current: SheetBoard): Partial<SheetBoard> => {
  const fields: Partial<SheetBoard> = {};
  if (sheet.name !== current.name) fields.name = sheet.name;
  if (sheet.maker && sheet.maker !== current.maker) fields.maker = sheet.maker;
  if (sheet.mounting && sheet.mounting !== current.mounting) fields.mounting = sheet.mounting;
  if (sheet.shipYears && sheet.shipYears !== current.shipYears) fields.shipYears = sheet.shipYears;
  if (sheet.notes.length && !same(sheet.notes, current.notes)) fields.notes = sheet.notes;
  if (sheet.isRare !== current.isRare) fields.isRare = sheet.isRare;
  // Hai đầu khoảng giá luôn đi cùng nhau, để người duyệt không nhận nửa khoảng.
  if (sheet.retailMin !== null && (sheet.retailMin !== current.retailMin || sheet.retailMax !== current.retailMax)) {
    Object.assign(fields, {retailMin: sheet.retailMin, retailMax: sheet.retailMax});
  }
  if (sheet.marketMin !== null && (sheet.marketMin !== current.marketMin || sheet.marketMax !== current.marketMax)) {
    Object.assign(fields, {marketMin: sheet.marketMin, marketMax: sheet.marketMax});
  }
  return fields;
};

export const diffSheet = (sheet: SheetBoard[], current: SheetBoard[]): SheetProposal[] => {
  const bySlug = new Map(current.map(b => [b.slug, b]));
  const inSheet = new Set(sheet.map(b => b.slug));
  const changes = sheet.flatMap((row): SheetProposal[] => {
    const board = bySlug.get(row.slug);
    if (!board) return [{change: 'new', board: row}];
    const fields = changedFields(row, board);
    return Object.keys(fields).length ? [{change: 'update', slug: row.slug, fields}] : [];
  });
  const missing = current.filter(b => !inSheet.has(b.slug)).map((b): SheetProposal => ({change: 'missing', slug: b.slug}));
  return [...changes, ...missing];
};
