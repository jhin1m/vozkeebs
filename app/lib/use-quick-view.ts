import {useCallback, useRef, useState} from 'react';
import type {BoardSummary} from './board-summary.ts';
import {growFrom, shrinkTo} from './view-transition.ts';

/** `source` là thứ vừa bấm; ảnh bên trong nó phóng ra khi mở và là chỗ ảnh thu về khi đóng. */
export type OpenBoard = (board: BoardSummary, source: Element) => void;

/** Phím đang mở trong hộp xem nhanh. */
export const useQuickView = () => {
  const [board, setBoard] = useState<BoardSummary | null>(null);
  const source = useRef<Element | null>(null);
  const open = useCallback<OpenBoard>((next, from) => { source.current = from; growFrom(from, () => setBoard(next)); }, []);
  const close = useCallback((isScrolled: boolean) => shrinkTo(source.current, isScrolled, () => setBoard(null)), []);
  return {board, open, close};
};
