import library from '../../seed/colorways.json' with {type: 'json'};
import type {LibraryEntry} from './colorway-sources.ts';
import {encodeMix} from './keycap-colors.ts';

/** Thư viện bộ keycap có sẵn, ghi bằng `npm run colorways` từ matrixzj và keysim. */
export const LIBRARY = library as LibraryEntry[];

/** Một bộ để bắt đầu phối màu. `mix` ghi màu như trong link chia sẻ, gọn hơn gửi cả mã lẫn hex. */
export interface Preset { name: string; source: string; mix: string }

export const libraryPresets = (): Preset[] => LIBRARY.map(entry => ({name: entry.name, source: entry.source, mix: encodeMix(entry)}));
