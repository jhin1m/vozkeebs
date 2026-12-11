import {expect, test} from 'vitest';
import {KEYS} from './keyboard-keys.ts';
import type {Colorway} from './keycap-colors.ts';
import {keyGroup, renderKeyboard} from './keycap-render.ts';
import {LAYOUTS} from './layouts.ts';

// Mỗi nhóm một màu riêng để nhận ra phím nào được tô nhóm nào.
const COLORS: Colorway = {
  alpha: {bg: {code: null, hex: '#e1dbd1'}, fg: {code: null, hex: '#111111'}},
  mod: {bg: {code: null, hex: '#393b3b'}, fg: {code: null, hex: '#222222'}},
  accent: {bg: {code: null, hex: '#dd1126'}, fg: {code: null, hex: '#333333'}},
};
const FG = {alpha: '#111111', mod: '#222222', accent: '#333333'};

test('cả sáu layout vẽ đủ phím, thêm vỏ phía sau và phía trước', () => {
  for (const layout of LAYOUTS) {
    const drawing = renderKeyboard({layout, colors: COLORS, unit: 40});
    expect(drawing.parts).toHaveLength(KEYS[layout].length + 2);
    expect(drawing.width).toBeGreaterThan(0);
    expect(drawing.height).toBeGreaterThan(0);
    expect(drawing.parts.every(part => part.polygons.length > 0)).toBe(true);
    expect(drawing.parts.flatMap(part => part.polygons).every(p => /^[\d.,\s-]+$/.test(p.points))).toBe(true);
  }
});

test('nhóm màu theo keysim', () => {
  const group = (label: string) => keyGroup(KEYS.TKL.find(k => k.label === label)!);
  expect(['Esc', 'Enter', '\\', 'Space', '↑', 'Shift', 'F1', 'Q', '1'].map(group)).toEqual(['accent', 'accent', 'alpha', 'alpha', 'mod', 'mod', 'mod', 'alpha', 'alpha']);
  expect(keyGroup(KEYS['1800'].find(k => k.label === 'Ent')!)).toBe('accent');
  // Số của numpad là alpha, kể cả phím 0 rộng 2u; dấu phép tính là mod.
  const numpad = KEYS['1800'].filter(k => k.isNumpad);
  expect(numpad.filter(k => /^[0-9.]$/.test(k.label)).map(keyGroup)).toEqual(Array(11).fill('alpha'));
  expect(keyGroup(numpad.find(k => k.label === '+')!)).toBe('mod');
});

test('chữ trên phím: hai tầng ở hàng số, một tầng ở numpad, Space không chữ, mod có biểu tượng', () => {
  const drawing = renderKeyboard({layout: '1800', colors: COLORS, unit: 40});
  const texts = drawing.parts.map(part => part.legends.map(t => t.text));
  expect(texts).toContainEqual(['!', '1']);
  expect(texts).toContainEqual(['⇧ Shift']);
  expect(texts).toContainEqual(['← Backspace']);
  expect(texts).toContainEqual(['↵ Enter']);
  expect(texts).toContainEqual(['Tab ⇥']);
  expect(texts.filter(list => list.length === 1 && list[0] === '7')).toHaveLength(1);
  expect(texts.filter(list => list.length === 0)).toHaveLength(2 + 1);
});

test('chữ mang màu chữ của nhóm, mặt phím mang sắc độ của màu nền', () => {
  const drawing = renderKeyboard({layout: '60', colors: COLORS, unit: 40});
  const legends = drawing.parts.flatMap(part => part.legends);
  const fill = (text: string) => legends.find(t => t.text === text)?.fill;
  expect([fill('Esc'), fill('Q'), fill('⇧ Shift'), fill('↵ Enter')]).toEqual([FG.accent, FG.alpha, FG.mod, FG.accent]);
  const fills = new Set(drawing.parts.slice(1, -1).flatMap(part => part.polygons.map(p => p.fill)));
  expect([...fills].every(f => /^rgb\(\d+ \d+ \d+\)$/.test(f))).toBe(true);
});

test('vẽ hai lần ra cùng một hình, góc nghiêng đổi thì hình đổi', () => {
  const once = renderKeyboard({layout: 'Alice', colors: COLORS, unit: 40});
  expect(renderKeyboard({layout: 'Alice', colors: COLORS, unit: 40})).toEqual(once);
  expect(renderKeyboard({layout: 'Alice', colors: COLORS, unit: 40, tilt: 20}).height).not.toBe(once.height);
});
