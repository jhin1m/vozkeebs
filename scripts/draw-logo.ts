import {writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {MARK_LETTER, MARK_SKIRT, MARK_TOP, MARK_VIEW_BOX} from '../app/lib/logo.ts';

/** Icon trên tab và trên màn hình chính của điện thoại. Icon nằm ngoài trang nên không đọc được token, màu chép từ app/theme.ts. */
const ACCENT = '#d6361b', LIP = '#8a200e', LETTER = '#ffffff', INK = '#131417';

const rect = (r: {x?: number; y?: number; width: number; height: number; rx: number}, fill: string) => `<rect x="${r.x ?? 0}" y="${r.y ?? 0}" width="${r.width}" height="${r.height}" rx="${r.rx}" fill="${fill}"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="${MARK_VIEW_BOX}">${rect(MARK_SKIRT, LIP)}${rect(MARK_TOP, ACCENT)}<path fill="${LETTER}" d="${MARK_LETTER}"/></svg>\n`;
const png = (size: number) => sharp(Buffer.from(svg), {density: 72 * size / 32}).resize(size, size).png().toBuffer();

writeFileSync('public/favicon.svg', svg);
writeFileSync('public/favicon.png', await png(96));
// iOS tô đen nền trong suốt và tự bo góc, nên icon này có nền kín.
await sharp({create: {width: 180, height: 180, channels: 3, background: INK}}).composite([{input: await png(116)}]).png().toFile('public/apple-touch-icon.png');
