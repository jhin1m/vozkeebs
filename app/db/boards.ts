import {and, asc, eq, isNotNull} from 'drizzle-orm';
import type {BoardSummary} from '../lib/board-summary.ts';
import {priceChange, toRange} from '../lib/price.ts';
import type {Db} from './client.ts';
import {boards, images, pricePoints} from './schema.ts';

type BoardRow = typeof boards.$inferSelect;

const withPrices = ({retailMin, retailMax, marketMin, marketMax, ...board}: BoardRow) => {
  const retail = toRange(retailMin, retailMax);
  const market = toRange(marketMin, marketMax);
  return {...board, retail, market, change: priceChange(retail, market)};
};

/** Phím đang hiện, kèm ảnh bìa và ảnh thứ hai, theo thứ tự trong sheet. */
export const listBoards = (db: Db) => {
  const photos = new Map<number, (typeof images.$inferSelect)[]>();
  for (const image of db.select().from(images).where(isNotNull(images.boardId)).orderBy(asc(images.position), asc(images.id)).all()) {
    const list = photos.get(image.boardId!);
    if (list) list.push(image); else photos.set(image.boardId!, [image]);
  }
  return db.select().from(boards).where(eq(boards.isHidden, false)).orderBy(asc(boards.id)).all()
    .map(board => ({...withPrices(board), cover: photos.get(board.id)?.[0] ?? null, secondPhoto: photos.get(board.id)?.[1] ?? null}));
};

/** Danh sách cho trang Phím, Bảng giá và `/api/boards.json`: phím có ảnh lên trước. */
export const listBoardSummaries = (db: Db): BoardSummary[] => listBoards(db)
  .map(({slug, name, maker, layout, mounting, retail, market, cover, secondPhoto}) => ({slug, name, maker, layout, mounting, retail, market, cover: cover?.smallFile ?? null, secondPhoto: secondPhoto?.smallFile ?? null}))
  .sort((a, b) => Number(!a.cover) - Number(!b.cover));

export const findBoard = (db: Db, slug: string) => {
  const board = db.select().from(boards).where(and(eq(boards.slug, slug), eq(boards.isHidden, false))).get();
  if (!board) return null;
  return {
    ...withPrices(board),
    images: db.select().from(images).where(eq(images.boardId, board.id)).orderBy(asc(images.position), asc(images.id)).all(),
    priceHistory: db.select().from(pricePoints).where(eq(pricePoints.boardId, board.id)).orderBy(asc(pricePoints.observedOn), asc(pricePoints.id)).all(),
  };
};
