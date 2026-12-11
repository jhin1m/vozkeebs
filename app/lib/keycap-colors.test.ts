import {expect, test} from 'vitest';
import {buildColorway, type Colorway, colorwaySchema, decodeMix, defaultGroups, encodeMix, groupOf, mixWhite, PALETTES, ralToHex, readCode, readColorRows} from './keycap-colors.ts';

const AERO: Colorway = {
  alpha: {bg: {code: 'GMK TU1', hex: '#00627a'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
  mod: {bg: {code: 'GMK TU2', hex: '#00a4a9'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
  accent: {bg: {code: 'GMK V2', hex: '#ee6900'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
};

test('bảng mã đủ như keysim, hai bảng không trùng mã nào', () => {
  expect(Object.keys(PALETTES.GMK)).toHaveLength(35);
  expect(Object.keys(PALETTES.SA)).toHaveLength(146);
  expect(Object.keys(PALETTES.GMK).filter(code => code in PALETTES.SA)).toEqual([]);
  expect(PALETTES.GMK.CP).toBe('#e1dbd1');
});

test('đọc mã viết trong bài', () => {
  const read = (raw: string | null) => {
    const {status, swatch} = readCode(raw);
    return [status, swatch?.code ?? null, swatch?.hex ?? null];
  };
  expect(read('GMK CP')).toEqual(['gmk', 'GMK CP', '#e1dbd1']);
  expect(read(' 2m ')).toEqual(['gmk', 'GMK 2M', '#c6c9c7']);
  expect(read('R01')).toEqual(['guess', 'GMK RO1', '#8d242f']);
  expect(read('SA GDE')).toEqual(['bad', null, null]);
  expect(read('SA GD')).toEqual(['sa', 'SA GD', '#63696a']);
  expect(read('Pantone 656 C')).toEqual(['bad', null, null]);
  expect(read('RAL 9010')).toEqual(['bad', null, null]);
  expect(read('#170B19')).toEqual(['hex', null, '#170b19']);
  expect(read('#E1DBD1')).toEqual(['hex', 'GMK CP', '#e1dbd1']);
  expect(read(null)).toEqual(['missing', null, null]);
  const [status, code, hex] = read('RAL 240 40 30');
  expect([status, code]).toEqual(['ral', 'RAL 240 40 30']);
  expect(hex).toMatch(/^#[0-9a-f]{6}$/);
});

test('RAL Design đổi ra sRGB', () => {
  expect(ralToHex(0, 100, 0)).toBe('#ffffff');
  expect(ralToHex(0, 0, 0)).toBe('#000000');
  // Xanh dương đậm: kênh xanh dương phải lớn nhất.
  const [r, g, b] = [1, 3, 5].map(i => parseInt(ralToHex(270, 40, 40).slice(i, i + 2), 16));
  expect(b).toBeGreaterThan(r!);
  expect(b).toBeGreaterThan(g!);
});

test('tên nhóm trong bảng màu quy về nhóm phím', () => {
  expect(['Alpha', 'Alphas', 'Base', 'Base Alphas', 'Alpha 1', 'Modifiers', 'Mods', 'Modifiers 2', 'various', 'Various 1', 'Accent 1', 'Accents', 'Red Accent', 'Novelties', 'Numpad', 'Geek Hack'].map(groupOf))
    .toEqual(['alpha', 'alpha', 'alpha', 'alpha', 'alpha', 'mod', 'mod', 'mod', 'accent', 'accent', 'accent', 'accent', 'accent', null, null, null]);
  expect(defaultGroups(['Alphas', 'Modifiers', 'Accent 1', 'Accent 2'])).toEqual(['alpha', 'mod', 'accent', 'skip']);
  // Dòng Base chỉ lấp nhóm chưa có dòng riêng, dù đứng trước.
  expect(defaultGroups(['Base', 'Alphas', 'Modifiers'])).toEqual(['skip', 'alpha', 'mod']);
  expect(defaultGroups(['Base', 'Alphas'])).toEqual(['mod', 'alpha']);
  expect(defaultGroups(['ALL', 'Accents'])).toEqual(['alpha', 'accent']);
});

test('ghép bộ màu: thiếu accent thì lấy mod, thiếu alpha thì báo', () => {
  const sw = (code: string) => readCode(code).swatch;
  const built = buildColorway([{group: 'alpha', bg: sw('TU1'), fg: sw('GE1')}, {group: 'mod', bg: sw('TU2'), fg: sw('GE1')}]);
  expect(built.accentFromMod).toBe(true);
  expect(built.colorway?.accent).toEqual(built.colorway?.mod);
  expect(colorwaySchema.parse(built.colorway)).toEqual(built.colorway);

  const noAlpha = buildColorway([{group: 'skip', bg: sw('TU1'), fg: sw('GE1')}, {group: 'mod', bg: sw('TU2'), fg: null}]);
  expect(noAlpha).toEqual({colorway: null, missing: ['alpha', 'mod'], accentFromMod: true});
  const badAccent = buildColorway([{group: 'alpha', bg: sw('TU1'), fg: sw('GE1')}, {group: 'mod', bg: sw('TU2'), fg: sw('GE1')}, {group: 'accent', bg: null, fg: sw('GE1')}]);
  expect(badAccent.missing).toEqual(['accent']);
});

test('dòng Base phủ nhóm alpha hoặc mod còn thiếu, trừ khi admin bỏ qua dòng đó', () => {
  const rows = [{group: 'Base', base: 'WS1', legend: 'N7'}, {group: 'Accent', base: 'N7', legend: 'WS1'}];
  const built = buildColorway(readColorRows(rows));
  expect(built.colorway?.mod).toEqual(built.colorway?.alpha);
  expect(built.colorway?.accent.bg.code).toBe('GMK N7');
  expect(buildColorway(readColorRows(rows, ['skip', 'accent'])).missing).toEqual(['alpha', 'mod']);
  // Có dòng mod riêng thì dòng Base không lấn sang.
  const withMods = buildColorway(readColorRows([...rows, {group: 'Mods', base: 'N9', legend: 'WS1'}]));
  expect(withMods.colorway?.mod.bg.code).toBe('GMK N9');
});

test('link phối màu ghi bằng mã, màu ngoài bảng ghi hex', () => {
  expect(encodeMix(AERO)).toBe('TU1.GE1-TU2.GE1-V2.GE1');
  expect(decodeMix('TU1.GE1-TU2.GE1-V2.GE1')).toEqual(AERO);
  const custom = {...AERO, accent: {bg: {code: 'RAL 240 40 30', hex: '#123abc'}, fg: {code: 'SA GD', hex: '#63696a'}}};
  expect(encodeMix(custom)).toBe('TU1.GE1-TU2.GE1-123abc.GD');
  expect(decodeMix('TU1.GE1-TU2.GE1-123abc.GD')?.accent).toEqual({bg: {code: null, hex: '#123abc'}, fg: {code: 'SA GD', hex: '#63696a'}});
  // Hex trùng một mã trong bảng thì hiện mã đó.
  expect(decodeMix('e1dbd1.N9-N9.CP-RO2.CP')?.alpha.bg).toEqual({code: 'GMK CP', hex: '#e1dbd1'});
  // Mã SA trùng màu với một mã GMK vẫn giữ là mã SA.
  const wck = {code: 'SA WCK', hex: PALETTES.SA.WCK!};
  expect(decodeMix(encodeMix({...AERO, alpha: {bg: wck, fg: AERO.alpha.fg}}))?.alpha.bg).toEqual(wck);
  for (const broken of ['', 'TU1.GE1-TU2.GE1', 'TU1.GE1-TU2.GE1-V2', 'TU1.XX-TU2.GE1-V2.GE1', 'TU1.GE1-TU2.GE1-V2.GE1-CP.N9', '12345g.GE1-TU2.GE1-V2.GE1',
    'constructor.N9-N9.CP-toString.CP', '__proto__.N9-N9.CP-N9.CP', 'valueOf.N9-N9.CP-N9.CP']) {
    expect(decodeMix(broken)).toBeNull();
  }
});

test('pha với trắng cho nền sân khấu', () => {
  expect(mixWhite('#000000', 0.5)).toBe('#808080');
  expect(mixWhite('#ee6900', 0)).toBe('#ee6900');
  expect(mixWhite('#ee6900', 1)).toBe('#ffffff');
});
