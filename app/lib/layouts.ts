export const LAYOUTS = ['60', '65', '75', 'TKL', '1800', 'Alice'] as const;
export type Layout = (typeof LAYOUTS)[number];

export const layoutLabel: Record<Layout, string> = {
  '60': '60%', '65': '65%', '75': '75%', TKL: 'TKL', '1800': '1800 / Full', Alice: 'Alice / Ergo',
};

export const layoutDrawingUrl = (layout: Layout) => `/layouts/${layout.toLowerCase()}.svg`;
export const layoutShareImageUrl = (layout: Layout) => `/layouts/${layout.toLowerCase()}-share.png`;
