import {useEffect, useState} from 'react';
import {prefersStill} from './view-transition.ts';

/** Chờ bàn phím ráp xong rồi mới gõ. */
const START_MS = 1100;
const KEY_MS = 170;
const HOLD_MS = 1100;
/** Chỉ gõ mẫu một lần cho mỗi lượt mở web, quay lại trang thì thôi. */
let hasPlayed = false;

/** Tự gõ mẫu một từ lên bàn phím ở đầu trang. Trả về phần đã gõ, hoặc `null` khi không gõ. Người xem chạm vào trang là dừng. */
export const useTypingDemo = (word: string, onKey: (key: string) => void) => {
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (hasPlayed || prefersStill() || location.search) return;
    const timers = [...word].map((key, i) => setTimeout(() => { hasPlayed = true; setTyped(word.slice(0, i + 1)); onKey(key); }, START_MS + i * KEY_MS));
    const stop = () => { hasPlayed = true; timers.forEach(clearTimeout); setTyped(null); events.forEach(e => removeEventListener(e, stop, true)); };
    const events = ['keydown', 'pointerdown', 'wheel', 'touchstart'];
    events.forEach(e => addEventListener(e, stop, {capture: true, passive: true}));
    timers.push(setTimeout(stop, START_MS + word.length * KEY_MS + HOLD_MS));
    return () => { timers.forEach(clearTimeout); events.forEach(e => removeEventListener(e, stop, true)); };
  }, []);
  return typed;
};
