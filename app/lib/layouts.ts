export const LAYOUTS = ['60', '65', '75', 'TKL', '1800', 'Alice'] as const;
export type Layout = (typeof LAYOUTS)[number];

export const layoutLabel: Record<Layout, string> = {
  '60': '60%', '65': '65%', '75': '75%', TKL: 'TKL', '1800': '1800 / Full', Alice: 'Alice / Ergo',
};

/** Nhãn ngắn trên keycap nhỏ. */
export const layoutShortLabel: Record<Layout, string> = {...layoutLabel, '1800': '1800', Alice: 'Alice'};
/** Class đặt màu keycap của layout, khai báo trong app/public.css. */
export const layoutClass = (layout: Layout) => `cap-${layout.toLowerCase()}`;

export const layoutDrawingUrl = (layout: Layout) => `/layouts/${layout.toLowerCase()}.svg`;
/** Bàn phím tách lớp, vẽ bằng scripts/draw-decor.ts. */
export const EXPLODED_DRAWING_URL = '/layouts/exploded.svg';
export const layoutShareImageUrl = (layout: Layout) => `/layouts/${layout.toLowerCase()}-share.png`;
