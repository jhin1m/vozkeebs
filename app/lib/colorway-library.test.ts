import {expect, test} from 'vitest';
import {LIBRARY, libraryPresets} from './colorway-library.ts';
import {colorwaySchema, decodeMix, KEY_GROUPS, PARTS} from './keycap-colors.ts';

test('mọi bộ trong thư viện đúng dạng colorway', () => {
  for (const {name, source, ...colors} of LIBRARY) {
    expect(name.trim()).not.toBe('');
    expect(['matrixzj', 'keysim']).toContain(source);
    expect(colorwaySchema.safeParse(colors).success).toBe(true);
  }
});

test('đủ bộ GMK của matrixzj và mọi colorway thật của keysim, không trùng tên trong một nguồn', () => {
  const gmkOnly = LIBRARY.filter(e => e.source === 'matrixzj' && KEY_GROUPS.every(g => PARTS.every(p => e[g][p].code?.startsWith('GMK '))));
  expect(gmkOnly.length).toBeGreaterThanOrEqual(59);
  expect(LIBRARY.filter(e => e.source === 'keysim')).toHaveLength(71);
  expect(new Set(LIBRARY.map(e => `${e.source}:${e.name}`)).size).toBe(LIBRARY.length);
});

test('bộ có sẵn gửi cho trang ghi màu như link chia sẻ, đọc lại ra đúng hex', () => {
  const presets = libraryPresets();
  expect(presets).toHaveLength(LIBRARY.length);
  presets.forEach((preset, i) => {
    const colors = decodeMix(preset.mix);
    expect(colors).not.toBeNull();
    for (const g of KEY_GROUPS) for (const p of PARTS) expect(colors![g][p].hex).toBe(LIBRARY[i]![g][p].hex);
  });
});
