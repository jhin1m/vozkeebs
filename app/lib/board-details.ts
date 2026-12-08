import {toGalleryPhoto} from '../components/photo';
import type {findBoard} from '../db/boards';

/** Phần của một phím được đưa ra trình duyệt, dùng cho trang riêng và hộp xem nhanh. */
export const toBoardDetails = ({slug, name, maker, layout, mounting, shipYears, notes, isRare, retail, market, topicId, images}: NonNullable<ReturnType<typeof findBoard>>) => ({
  slug, name, maker, layout, mounting, shipYears, notes, isRare, retail, market, topicId,
  photos: images.map(toGalleryPhoto),
});
export type BoardDetails = ReturnType<typeof toBoardDetails>;
