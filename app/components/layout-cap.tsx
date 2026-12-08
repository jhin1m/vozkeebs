import {type Layout, layoutClass, layoutShortLabel} from '../lib/layouts';

/** Keycap nhỏ ghi layout. Mỗi layout một màu, luôn kèm chữ. */
export const LayoutCap = ({layout}: {layout: Layout}) => <span className={`cap ${layoutClass(layout)}`}>{layoutShortLabel[layout]}</span>;
