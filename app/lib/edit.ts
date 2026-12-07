import {asc, desc, eq} from 'drizzle-orm';
import type {Db} from '../db/client.ts';
import {articles, boards, images, type PRICE_SOURCES, pricePoints, projects} from '../db/schema.ts';
import {checkArticle} from './article-rules.ts';
import {type AuditAction, type Tx, writeAudit} from './audit.ts';
import {requestExport} from './export-scheduler.ts';
import type {Values} from './fields.ts';
import {vietnamToday} from './project-state.ts';
import {boardSchema, check, checkPairs, fillRange, pricePointSchema, projectSchema} from './records.ts';
import {UserError} from './user-error.ts';

// Mọi thay đổi phím, IC/GB, bài viết, giá và ảnh đi qua đây, để dữ liệu, mốc giá và nhật ký luôn ghi cùng nhau.

export type Editable = 'board' | 'project' | 'article';
type ImageRow = typeof images.$inferSelect;
export type ImageRef = Pick<ImageRow, 'largeFile' | 'smallFile' | 'width' | 'height' | 'author' | 'sourceUrl'>;
type PricePoint = Omit<typeof pricePoints.$inferInsert, 'id' | 'boardId' | 'createdAt'>;
interface By { actor: string; action: AuditAction }

const MISSING: Record<Editable, string> = {board: 'Không có phím này.', project: 'Không có IC/GB này.', article: 'Không có bài viết này.'};
const PRICE_PAIRS = [['retailMin', 'retailMax'], ['marketMin', 'marketMax']] as const;

const TABLES = {board: boards, project: projects, article: articles};
const OWNERS = {board: 'boardId', project: 'projectId', article: 'articleId'} as const;

const ownedBy = (type: Editable, id: number) => eq(images[OWNERS[type]], id);
export const imagesOf = (db: Db | Tx, type: Editable, id: number) =>
  db.select().from(images).where(ownedBy(type, id)).orderBy(asc(images.position), asc(images.id)).all();
const toRef = ({largeFile, smallFile, width, height, author, sourceUrl}: ImageRow): ImageRef => ({largeFile, smallFile, width, height, author, sourceUrl});

const findRow = (tx: Db | Tx, type: Editable, id: number) => {
  const table = TABLES[type];
  const row = tx.select().from(table).where(eq(table.id, id)).get();
  if (!row) throw new UserError(MISSING[type], {status: 404});
  return row;
};
export const readEntity = (tx: Db | Tx, type: Editable, id: number): Values & {images: ImageRef[]; updatedAt: string} =>
  ({...findRow(tx, type, id), images: imagesOf(tx, type, id).map(toRef)});

/** Giữ nguyên dòng của ảnh còn lại, chỉ thêm, xoá và xếp lại. File trên đĩa không bị xoá, để nhật ký còn khôi phục được. */
export const replaceImages = (tx: Tx, type: Editable, id: number, list: ImageRef[]) => {
  const existing = new Map(imagesOf(tx, type, id).map(row => [row.largeFile, row.id]));
  list.forEach((image, position) => {
    const rowId = existing.get(image.largeFile);
    existing.delete(image.largeFile);
    if (rowId !== undefined) tx.update(images).set({position}).where(eq(images.id, rowId)).run();
    else tx.insert(images).values({...image, position, [OWNERS[type]]: id}).run();
  });
  for (const rowId of existing.values()) tx.delete(images).where(eq(images.id, rowId)).run();
};

const pick = (values: Values, keys: string[]) => Object.fromEntries(keys.map(key => [key, values[key]]));

/**
 * Ghi các trường thật sự khác, kèm nhật ký. Giá chợ đổi thì thêm một mốc giá, trừ khi `point` là `null` vì nơi gọi đã tự thêm.
 * Trả về `false` khi không có gì khác.
 */
export const applyPatch = (tx: Tx, type: Editable, id: number, patch: Values & {images?: ImageRef[]}, {actor, action, point, detail}: By & {
  point?: Pick<PricePoint, 'source' | 'observedOn'> | null;
  /** Thông tin thêm cho nhật ký, không phải trường của mục. */
  detail?: Values;
}): boolean => {
  const current = readEntity(tx, type, id);
  const next = {...current, ...patch};
  const keys = new Set(Object.keys(patch).filter(key => JSON.stringify(current[key]) !== JSON.stringify(next[key])));
  if (!keys.size) return false;
  // Hai đầu khoảng giá ghi cùng nhau, để khôi phục không trả về nửa khoảng.
  for (const pair of PRICE_PAIRS) if (pair.some(key => keys.has(key))) pair.forEach(key => keys.add(key));
  checkPairs(next);
  if (type === 'article') checkArticle(tx, id, current, next);

  const changed = [...keys];
  const {images: list, ...fields} = pick(next, changed) as Values & {images?: ImageRef[]};
  const table = TABLES[type];
  tx.update(table).set({...fields, updatedAt: new Date().toISOString()}).where(eq(table.id, id)).run();
  if (list) replaceImages(tx, type, id, list);
  if (keys.has('marketMin') && next.marketMin !== null && point !== null) {
    tx.insert(pricePoints).values({
      boardId: id, marketMin: next.marketMin as number, marketMax: next.marketMax as number,
      ...(point ?? {source: 'admin', observedOn: vietnamToday()}),
    }).run();
  }
  writeAudit(tx, {actor, action, entityType: type, entityId: id, before: pick(current, changed), after: {...pick(next, changed), ...detail}});
  return true;
};

/**
 * Thêm một mốc giá. Mốc mới nhất theo ngày là giá hiện tại; mốc cũ hơn chỉ vào lịch sử.
 * Trả về `true` khi mốc này thành giá hiện tại.
 */
export const recordPrice = (tx: Tx, boardId: number, point: PricePoint, by: By): boolean => {
  const board = readEntity(tx, 'board', boardId);
  checkPairs(point);
  const latest = tx.select({observedOn: pricePoints.observedOn}).from(pricePoints).where(eq(pricePoints.boardId, boardId))
    .orderBy(desc(pricePoints.observedOn)).limit(1).get();
  const isCurrent = board.marketMin === null || !latest || point.observedOn >= latest.observedOn;
  tx.insert(pricePoints).values({...point, boardId}).run();

  const {marketMin, marketMax, observedOn, evidenceUrl = null} = point;
  const isChanged = isCurrent && applyPatch(tx, 'board', boardId, {marketMin, marketMax}, {...by, point: null, detail: {observedOn, evidenceUrl}});
  if (!isChanged) writeAudit(tx, {...by, entityType: 'board', entityId: boardId, before: null, after: {marketMin, marketMax, observedOn, evidenceUrl}});
  return isCurrent;
};

/** Chạy trong một transaction giữ quyền ghi từ đầu, xong thì báo xuất lại trang công khai. */
export const commit = <T>(db: Db, work: (tx: Tx) => T): T => {
  const result = db.transaction(work, {behavior: 'immediate'});
  if (result !== false) requestExport();
  return result;
};

const SCHEMAS = {board: boardSchema.omit({marketMin: true, marketMax: true}).partial(), project: projectSchema.partial()};

/** Lưu form sửa. `updatedAt` là bản admin đang nhìn; đã có người sửa sau đó thì từ chối thay vì ghi đè. */
export const saveEntity = (db: Db, type: keyof typeof SCHEMAS, id: number, values: Values, {updatedAt, actor}: {updatedAt: string; actor: string}) => {
  const patch = check(SCHEMAS[type], fillRange(values, 'retailMin', 'retailMax'));
  return commit(db, tx => {
    if (readEntity(tx, type, id).updatedAt !== updatedAt) {
      throw new UserError('Chưa lưu: có người vừa sửa mục này. Tải lại trang để xem bản mới rồi sửa tiếp.', {status: 409});
    }
    return applyPatch(tx, type, id, patch, {actor, action: 'edit'});
  });
};

export const addPrice = (db: Db, boardId: number, values: Values, actor: string, source: (typeof PRICE_SOURCES)[number] = 'admin') => {
  const point = check(pricePointSchema, fillRange(values, 'marketMin', 'marketMax'));
  return commit(db, tx => ({isCurrent: recordPrice(tx, boardId, {...point, marketMin: point.marketMin!, marketMax: point.marketMax!, source}, {actor, action: 'price'})}));
};

/** Tên file tính từ nội dung, nên ảnh đã có sẵn trong mục hoặc tải lên hai lần chỉ giữ một. */
export const appendImages = (current: ImageRef[], added: ImageRef[]): ImageRef[] =>
  [...current, ...added].filter((image, i, all) => all.findIndex(other => other.largeFile === image.largeFile) === i);

export const addImages = (db: Db, type: Editable, id: number, added: ImageRef[], actor: string) =>
  commit(db, tx => applyPatch(tx, type, id, {images: appendImages(readEntity(tx, type, id).images, added)}, {actor, action: 'photos'}));

export const IMAGE_MOVES = ['cover', 'earlier', 'later', 'delete'] as const;
export type ImageMove = (typeof IMAGE_MOVES)[number];

export const arrangeImages = (db: Db, type: Editable, id: number, largeFile: string, move: ImageMove, actor: string) =>
  commit(db, tx => {
    const list = readEntity(tx, type, id).images;
    const from = list.findIndex(image => image.largeFile === largeFile);
    if (from === -1) throw new UserError('Ảnh này không còn trong mục.', {status: 409});
    const [image] = list.splice(from, 1);
    const to = {cover: 0, earlier: Math.max(0, from - 1), later: from + 1, delete: -1}[move];
    if (to !== -1) list.splice(to, 0, image!);
    return applyPatch(tx, type, id, {images: list}, {actor, action: 'photos'});
  });
