import type {MouseEvent} from 'react';

/** Bấm thường thì xử lý tại chỗ; mở tab mới hoặc tắt JavaScript thì link vẫn dẫn tới trang riêng. */
export const onPlainClick = (action: (source: Element) => void) => (event: MouseEvent) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  action(event.currentTarget);
};
