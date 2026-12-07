import {useSyncExternalStore} from 'react';
import {vietnamToday} from './project-state.ts';

const onReturn = (update: () => void) => {
  document.addEventListener('visibilitychange', update);
  return () => document.removeEventListener('visibilitychange', update);
};

/** HTML có thể được xuất từ hôm trước, nên mở trang hoặc quay lại tab thì tính lại ngày. `exportedOn` là ngày trong HTML. */
export const useVietnamToday = (exportedOn: string) => useSyncExternalStore(onReturn, () => vietnamToday(), () => exportedOn);
