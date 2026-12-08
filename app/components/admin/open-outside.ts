import type {MouseEvent} from 'react';

/** Link trong bản xem trước mở tab mới, để không rời trang đang viết dở. */
export const openOutside = (event: MouseEvent) => {
  const link = (event.target as Element).closest('a');
  if (!link || link.target === '_blank' || link.getAttribute('href')?.startsWith('#')) return;
  event.preventDefault();
  event.stopPropagation();
  window.open(link.href, '_blank', 'noopener');
};
