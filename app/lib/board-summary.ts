import type {Layout} from './layouts.ts';
import {type PriceRange, priceChange} from './price.ts';

/** Phần thông tin đủ để vẽ ô phím, dòng bảng giá và để tìm. `/api/boards.json` chứa danh sách này. */
export interface BoardSummary {
  slug: string;
  name: string;
  maker: string;
  layout: Layout;
  mounting: string | null;
  retail: PriceRange | null;
  market: PriceRange | null;
  /** File ảnh bìa bản nhỏ. */
  cover: string | null;
  /** Ảnh thứ hai bản nhỏ, hiện khi rê chuột vào thẻ. */
  secondPhoto: string | null;
}

/** Bỏ phần chú thích trong ngoặc cho gọn danh sách. */
export const shortName = (name: string) => name.replace(/\s*\(.*$/, '') || name;

export const boardChange = (b: Pick<BoardSummary, 'retail' | 'market'>) => priceChange(b.retail, b.market);
