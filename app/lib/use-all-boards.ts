import {useEffect, useSyncExternalStore} from 'react';
import type {BoardSummary} from './board-summary.ts';
import {BOARDS_JSON} from './links.ts';

interface State { boards: BoardSummary[] | null; hasFailed: boolean }
const EMPTY: State = {boards: null, hasFailed: false};

let state = EMPTY;
let isLoading = false;
const listeners = new Set<() => void>();
const set = (next: State) => { state = next; listeners.forEach(f => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };

const load = async () => {
  if (isLoading || state.boards) return;
  isLoading = true;
  if (state.hasFailed) set(EMPTY);
  try {
    // Hỏi lại server mỗi lần mở trang, để danh sách không cũ hơn HTML.
    const response = await fetch(BOARDS_JSON, {cache: 'no-cache'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    set({boards: await response.json() as BoardSummary[], hasFailed: false});
  } catch {
    set({boards: null, hasFailed: true});
  } finally {
    isLoading = false;
  }
};

/** HTML chỉ có phần đầu danh sách; phần còn lại tải một lần rồi dùng chung cho mọi trang. */
export const useAllBoards = () => {
  useEffect(() => { void load(); }, []);
  return {...useSyncExternalStore(subscribe, () => state, () => EMPTY), retry: load};
};
