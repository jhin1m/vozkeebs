import {fold} from './search.ts';

/** "Chọn plate: nhôm hay PC?" thành "chon-plate-nhom-hay-pc". */
export const toSlug = (text: string) => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
