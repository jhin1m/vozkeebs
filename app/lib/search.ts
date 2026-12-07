import type {Layout} from './layouts.ts';

/** Bỏ dấu và viết thường, để "phim" tìm ra "phím" và "dong" tìm ra "đồng". */
export const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/đ/gi, 'd').toLowerCase();

export interface SearchableBoard {
  name: string;
  maker: string;
  mounting: string | null;
  layout: Layout;
}

export const searchBoards = <T extends SearchableBoard>(boards: T[], query: string, layout: Layout | 'all' = 'all'): T[] => {
  const key = fold(query.trim());
  return boards.filter(b =>
    (layout === 'all' || b.layout === layout) && (!key || fold(`${b.name} ${b.maker} ${b.mounting ?? ''}`).includes(key)));
};
