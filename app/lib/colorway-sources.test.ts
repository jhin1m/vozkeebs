import {expect, test} from 'vitest';
import {parseKeysimColorway, parseMatrixzjPage} from './colorway-sources.ts';

const page = (title: string, table: string) => `---
title: ${title}
layout: default
---

# ${title}

* GB Time: 2017-04-01 ~ 2017-04-30
* ColorCodes:

| |Base Color     | Legend Color
| :-------------: | :-------------: | :------------:
${table}


## Pictures
`;

test('trang matrixzj có đủ mã GMK ra một bộ, tên lấy từ tiêu đề', () => {
  const result = parseMatrixzjPage('Aero.md', page('Aero', '|Alpha|TU1|GE1\n|Modifiers|TU2|GE1\n|various|V2|GE1'));
  expect(result).toEqual({entry: {
    name: 'GMK Aero', source: 'matrixzj',
    alpha: {bg: {code: 'GMK TU1', hex: '#00627a'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
    mod: {bg: {code: 'GMK TU2', hex: '#00a4a9'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
    accent: {bg: {code: 'GMK V2', hex: '#ee6900'}, fg: {code: 'GMK GE1', hex: '#ebd400'}},
  }});
});

test('mã RAL Design và lỗi gõ 0/O vẫn nhận, nhóm thứ hai cùng loại bị bỏ qua', () => {
  const result = parseMatrixzjPage('Agent-01.md', page('Agent 01 ', '|Alphas|GMK 2M|RAL 280 30 10\n|Modifiers|RAL 280 30 10|GMK 2M\n|Accent 1|RAL 240 70 10|RAL 280 30 10\n|Accent 2|RAL 240 70 10|GMK R01'));
  if (!('entry' in result)) throw new Error('Không đọc được trang');
  expect(result.entry.name).toBe('GMK Agent 01');
  expect(result.entry.alpha.fg.code).toBe('RAL 280 30 10');
  expect(result.entry.accent.bg.code).toBe('RAL 240 70 10');
  expect(parseMatrixzjPage('x.md', page('Carbon R1 大碳 R1', '|Alpha|CP|N9\n|Modifiers|N9|R01'))).toMatchObject({entry: {name: 'GMK Carbon R1', mod: {fg: {code: 'GMK RO1'}}}});
});

test('trang không dùng được thì nói rõ lý do', () => {
  expect(parseMatrixzjPage('Botanical.md', page('Botanical', '|Alpha|Pantone 656 C|Pantone 5575 C\n|Modifiers|Pantone 5477 C|Pantone 5575 C'))).toEqual({skipped: 'unreadable-code'});
  expect(parseMatrixzjPage('Empty.md', page('Empty', ''))).toEqual({skipped: 'no-table'});
  expect(parseMatrixzjPage('Nov.md', page('Nov', '|Novelties|CP|N9\n|Alpha|CP|N9'))).toEqual({skipped: 'missing-group'});
  // Accent có mà không đổi được thì bỏ cả bộ, không lặng lẽ thay bằng màu mod.
  expect(parseMatrixzjPage('Acc.md', page('Acc', '|Alpha|CP|N9\n|Modifiers|N9|CP\n|Accent|Pantone 186 C|CP'))).toEqual({skipped: 'unreadable-code'});
});

test('bảng chỉ có "Base" và accent: Base là màu của cả alpha lẫn mod', () => {
  const wasabi = parseMatrixzjPage('Wasabi.md', page('Wasabi', '|Base|WS1|N7\n|Accent|N7|WS1'));
  if (!('entry' in wasabi)) throw new Error('Không đọc được trang');
  expect(wasabi.entry.mod).toEqual(wasabi.entry.alpha);
  expect(wasabi.entry.accent.bg.code).toBe('GMK N7');
  expect(parseMatrixzjPage('WoB.md', page('White on Black', '|ALL|N9|WS1\n|Various|RO2|WS1'))).toMatchObject({entry: {alpha: {bg: {code: 'GMK N9'}}, mod: {bg: {code: 'GMK N9'}}, accent: {bg: {code: 'GMK RO2'}}}});
  // Có dòng Alpha mà không có mod thì không biết màu mod.
  expect(parseMatrixzjPage('9009.md', page('9009 R1', '|Alpha|L9|CR\n|ESC|3C|CR'))).toEqual({skipped: 'missing-group'});
});

test('không có accent thì accent lấy màu mod', () => {
  const result = parseMatrixzjPage('Two.md', page('Two', '|Alpha|CP|N9\n|Modifiers|N9|CP'));
  if (!('entry' in result)) throw new Error('Không đọc được trang');
  expect(result.entry.accent).toEqual(result.entry.mod);
});

test('colorway keysim: hex và rgb đều đọc được, mã lấy ngược từ bảng, file mẫu bị bỏ', () => {
  const olivia = parseKeysimColorway({label: 'Olivia', swatches: {
    base: {background: '#E1DBD1', color: '#2b2b2b'}, mods: {background: '#2b2b2b', color: 'rgb(241, 190, 176)'}, accent: {background: '#f1beb0', color: '#2b2b2b'},
  }});
  expect(olivia).toEqual({
    name: 'Olivia', source: 'keysim',
    alpha: {bg: {code: 'GMK CP', hex: '#e1dbd1'}, fg: {code: null, hex: '#2b2b2b'}},
    mod: {bg: {code: null, hex: '#2b2b2b'}, fg: {code: null, hex: '#f1beb0'}},
    accent: {bg: {code: null, hex: '#f1beb0'}, fg: {code: null, hex: '#2b2b2b'}},
  });
  expect(parseKeysimColorway({label: 'COLORWAY_LABEL', swatches: {}})).toBeNull();
  expect(parseKeysimColorway({label: 'Broken', swatches: {base: {background: 'red', color: '#000000'}}})).toBeNull();
});
