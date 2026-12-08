import {flushSync} from 'react-dom';

/** Tên chung của ảnh đang được mở to; ảnh trong `.gallery` mang sẵn tên này (app/motion.css). */
const COVER = 'cover';

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `zoom`: ảnh bay giữa thẻ và hộp xem nhanh. `fade`: mọi thứ đứng yên, chỉ chỗ khác nhau mờ dần sang nhau. */
type Scene = 'zoom' | 'fade';
let latest: ViewTransition | null = null;

/**
 * Đổi trạng thái tại chỗ kèm hiệu ứng chuyển cảnh của trình duyệt. Trình duyệt chưa có, hoặc máy bật giảm chuyển động, thì đổi ngay.
 * `data-scene` phải có trước khi trình duyệt chụp cảnh cũ: phần tử có tên riêng được vẽ đè lên hộp xem nhanh và không bị khung cuộn cắt.
 */
export const withTransition = (scene: Scene, update: () => void) => {
  if (!document.startViewTransition || prefersStill()) { update(); return null; }
  const root = document.documentElement;
  root.dataset.scene = scene;
  const transition = document.startViewTransition(() => flushSync(update));
  latest = transition;
  // Chuyển cảnh bị bỏ giữa chừng (bấm nhanh, ẩn tab) thì trạng thái vẫn đã đổi.
  transition.ready.catch(() => {});
  void transition.finished.finally(() => { if (latest === transition) delete root.dataset.scene; });
  return transition;
};

const coverIn = (source: Element | null) => source?.querySelector<HTMLElement>('.cover') ?? null;

/** Mở: ảnh trong `source` phóng ra thành ảnh trong hộp xem nhanh. */
export const growFrom = (source: Element, update: () => void) => {
  const cover = coverIn(source);
  if (cover) cover.style.viewTransitionName = COVER;
  withTransition('zoom', () => { if (cover) cover.style.viewTransitionName = ''; update(); });
};

/** Đóng: ảnh thu về đúng chỗ đã bấm. `isFade` khi ảnh trong hộp đã bị cuộn khuất, không còn gì để thu về. */
export const shrinkTo = (source: Element | null, isFade: boolean, update: () => void) => {
  if (isFade) { withTransition('fade', update); return; }
  const cover = coverIn(source);
  const transition = withTransition('zoom', () => { update(); if (cover?.isConnected) cover.style.viewTransitionName = COVER; });
  const clear = () => { if (cover) cover.style.viewTransitionName = ''; };
  if (transition) void transition.finished.finally(clear); else clear();
};
