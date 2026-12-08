import {writeFileSync} from 'node:fs';
import sharp from 'sharp';
import {LOGO_CAPS, LOGO_STROKE, MARK_VIEW_BOX} from '../app/lib/logo.ts';

/** Icon trên tab và trên màn hình chính của điện thoại. Icon nằm ngoài trang nên không đọc được token, màu chép từ app/theme.ts. */
const COLORS = {red: {top: '#cf3418', lip: '#86200d'}, yellow: {top: '#f7c62f', lip: '#b48608'}};
const PCB = '#1f2023';

const caps = LOGO_CAPS.map(({color, lip, top}) => [[lip, COLORS[color].lip], [top, COLORS[color].top]].map(([d, fill]) => `<path fill="${fill}" stroke="${fill}" d="${d}"/>`).join('')).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="${MARK_VIEW_BOX}"><g stroke-width="${LOGO_STROKE.strokeWidth}" stroke-linejoin="${LOGO_STROKE.strokeLinejoin}">${caps}</g></svg>\n`;
const png = (size: number) => sharp(Buffer.from(svg), {density: 72 * size / 76}).resize(size, size).png().toBuffer();

writeFileSync('public/favicon.svg', svg);
writeFileSync('public/favicon.png', await png(96));
// iOS tô đen nền trong suốt và tự bo góc, nên icon này có nền kín.
await sharp({create: {width: 180, height: 180, channels: 3, background: PCB}}).composite([{input: await png(116)}]).png().toFile('public/apple-touch-icon.png');
