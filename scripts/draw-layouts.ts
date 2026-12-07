import {mkdirSync, writeFileSync} from 'node:fs';
import {basename} from 'node:path';
import sharp from 'sharp';
import {HALF_TRANSFORM, KEY_COLORS, type Key, keyRects, KEYS, keyTone, type KeyTone, viewBox} from '../app/lib/keyboard-keys.ts';
import {layoutDrawingUrl, LAYOUTS, layoutShareImageUrl} from '../app/lib/layouts.ts';

/** Gộp các phím cùng màu thành một path cho file nhỏ. */
const path = (keys: Key[], part: 'base' | 'top') => keys.map(k => {
  const {x, y, width, height} = keyRects(k)[part];
  const n = (v: number) => Number(v.toFixed(2));
  const r = 4;
  return `M${n(x + r)} ${n(y)}h${n(width - 2 * r)}q${r} 0 ${r} ${r}v${n(height - 2 * r)}q0 ${r}-${r} ${r}h${n(2 * r - width)}q-${r} 0-${r}-${r}v${n(2 * r - height)}q0-${r} ${r}-${r}z`;
}).join('');

const draw = (keys: Key[]) => (Object.keys(KEY_COLORS) as KeyTone[]).map(tone => {
  const same = keys.filter(k => keyTone(k) === tone);
  return same.length ? `<path fill="${KEY_COLORS[tone].base}" d="${path(same, 'base')}"/><path fill="${KEY_COLORS[tone].top}" d="${path(same, 'top')}"/>` : '';
}).join('');

mkdirSync('public/layouts', {recursive: true});
for (const layout of LAYOUTS) {
  const keys = KEYS[layout];
  const halves = (['left', 'right'] as const).map(half => {
    const part = keys.filter(k => k.half === half);
    return part.length ? `<g transform="${HALF_TRANSFORM[half]}">${draw(part)}</g>` : '';
  }).join('');
  const file = `public/layouts/${basename(layoutDrawingUrl(layout))}`;
  const [, , width, height] = viewBox(layout).split(' ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox(layout)}">${draw(keys.filter(k => !k.half))}${halves}</svg>\n`;
  writeFileSync(file, svg);
  const shareFile = `public/layouts/${basename(layoutShareImageUrl(layout))}`;
  const drawing = await sharp(Buffer.from(svg), {density: 144}).resize({width: 960}).toBuffer();
  await sharp({create: {width: 1200, height: 630, channels: 3, background: '#c3c5c4'}}).composite([{input: drawing}]).png({palette: true}).toFile(shareFile);
  console.log(file, shareFile);
}
