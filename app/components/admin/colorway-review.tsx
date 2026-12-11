import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Selector} from '@astryxdesign/core/Selector';
import {pixel, proportional, Table} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {
  buildColorway, codeLabel, type ColorCell, defaultGroups, GROUP_TEXT, type GroupChoice, KEY_GROUPS, type PaletteName, PALETTE_NAMES,
  type Part, PART_TEXT, readCode, readColorRows, type Swatch,
} from '../../lib/keycap-colors';
import type {ColorRowProposal} from '../../lib/proposals';
import {KeycapStage} from '../keycap-stage';
import {ColorChip, SwatchGrid} from '../swatch-grid';

type CellKey = `${number}:${Part}`;
const GROUP_OPTIONS = [...KEY_GROUPS.map(group => ({value: group, label: GROUP_TEXT[group].name})), {value: 'skip', label: 'Bỏ qua'}];
const CODE_OF: Record<Part, 'base' | 'legend'> = {bg: 'base', fg: 'legend'};

type Tone = Parameters<typeof Token>[0]['color'];
/** Mã trong bài đọc ra màu bằng cách nào, để admin biết ô nào cần xem lại. */
const statusOf = (written: string | null, override: Swatch | undefined): {label: string; color: Tone} => {
  if (override) return {label: 'Admin chọn tay', color: 'blue'};
  const {status, swatch} = readCode(written);
  switch (status) {
    case 'gmk': return {label: 'Mã GMK', color: 'green'};
    case 'sa': return {label: 'Mã SA', color: 'green'};
    case 'ral': return {label: 'RAL → hex', color: 'green'};
    case 'hex': return {label: 'Hex trong bài', color: 'green'};
    case 'guess': return {label: `Đoán là ${swatch ? codeLabel(swatch) : ''}`, color: 'yellow'};
    case 'bad': return {label: 'Không đổi được', color: 'red'};
    case 'missing': return {label: 'Bài không ghi', color: 'gray'};
  }
};

/**
 * Thẻ duyệt bảng màu crawler đọc được: chọn nhóm cho từng dòng, chọn tay màu cho mã không đổi được, xem trước trên bàn phím.
 * Bộ màu ghép xong gửi đi trong ô ẩn `colorway`; server kiểm lại bằng `colorwaySchema`.
 * `current` là màu trang đang có, dạng chữ: duyệt sẽ thay nó, nên admin phải thấy trước.
 */
export function ColorwayReview({rows, current, error}: {rows: ColorRowProposal[]; current: string | null; error?: string | undefined}) {
  const [groups, setGroups] = useState<GroupChoice[]>(() => defaultGroups(rows.map(row => row.group)));
  const [overrides, setOverrides] = useState<Partial<Record<CellKey, Swatch>>>({});
  const [picking, setPicking] = useState<CellKey | null>(null);
  const [palette, setPalette] = useState<PaletteName>('GMK');

  const cells: ColorCell[] = readColorRows(rows, groups).map((cell, i) => ({
    ...cell, bg: overrides[`${i}:bg`] ?? cell.bg, fg: overrides[`${i}:fg`] ?? cell.fg,
  }));
  const {colorway, missing, accentFromMod} = buildColorway(cells);
  const blocking = missing.filter(group => group !== 'accent' || !accentFromMod);

  const pick = (key: CellKey, swatch: Swatch | null) => {
    setOverrides(({[key]: _, ...rest}) => (swatch ? {...rest, [key]: swatch} : rest));
    if (swatch) setPicking(null);
  };
  const cellButton = (i: number, part: Part) => {
    const key: CellKey = `${i}:${part}`;
    const written = rows[i]![CODE_OF[part]];
    const swatch = cells[i]![part];
    const status = statusOf(written, overrides[key]);
    return (
      <button type="button" className="color-cell" aria-expanded={picking === key} onClick={() => setPicking(picking === key ? null : key)}
        aria-label={`${PART_TEXT[part]} dòng ${i + 1}: ${swatch ? codeLabel(swatch) : written ?? 'chưa có'}. ${status.label}. Bấm để chọn màu khác.`}>
        <ColorChip hex={swatch?.hex ?? null} />
        <span>{swatch ? codeLabel(swatch) : written ?? '—'}</span>
        <span className="color-cell-status"><Token size="sm" color={status.color} label={status.label} /></span>
      </button>
    );
  };

  const pickingRow = picking ? Number(picking.split(':')[0]) : null;
  const pickingPart = picking ? (picking.split(':')[1] as Part) : null;
  const columns = [
    {key: 'quote', header: 'Dòng trong bài', width: proportional(3, {minWidth: 140}), renderCell: ({i}: {i: number}) => (
      <VStack gap={1}>
        <Text weight="semibold">{rows[i]!.group}</Text>
        <Text type="supporting">{rows[i]!.quote}</Text>
      </VStack>
    )},
    {key: 'group', header: 'Nhóm trên web', width: pixel(150), renderCell: ({i}: {i: number}) => (
      <Selector label={`Nhóm trên web của dòng ${i + 1}`} isLabelHidden options={GROUP_OPTIONS} value={groups[i]!} width="100%"
        onChange={value => setGroups(all => all.map((group, j) => (j === i ? value as GroupChoice : group)))} />
    )},
    {key: 'bg', header: 'Màu nền', width: proportional(2, {minWidth: 130}), renderCell: ({i}: {i: number}) => cellButton(i, 'bg')},
    {key: 'fg', header: 'Màu chữ', width: proportional(2, {minWidth: 130}), renderCell: ({i}: {i: number}) => cellButton(i, 'fg')},
  ];

  return (
    <VStack gap={5}>
      <Table data={rows.map((_, i) => ({i}))} idKey="i" columns={columns} verticalAlign="top" />
      {picking && pickingRow !== null && pickingPart && (
        <VStack gap={3}>
          <HStack gap={3} wrap="wrap" vAlign="center">
            <Heading level={3}>Chọn {PART_TEXT[pickingPart].toLowerCase()} cho dòng “{rows[pickingRow]!.group}”</Heading>
            <SegmentedControl label="Bảng mã" value={palette} onChange={value => setPalette(value as PaletteName)} size="sm">
              {PALETTE_NAMES.map(name => <SegmentedControlItem key={name} value={name} label={name} />)}
            </SegmentedControl>
          </HStack>
          <SwatchGrid palette={palette} value={cells[pickingRow]![pickingPart]?.hex ?? null} label="Mẫu màu" onPick={swatch => pick(picking, swatch)} />
          <HStack gap={2} wrap="wrap">
            {overrides[picking] && <Button label="Dùng lại mã trong bài" onClick={() => pick(picking, null)} />}
            <Button variant="ghost" label="Đóng bảng màu" onClick={() => setPicking(null)} />
          </HStack>
        </VStack>
      )}
      {blocking.length > 0 && (
        <Banner status={error ? 'error' : 'warning'} title={error ?? 'Chưa duyệt được'}
          description={`Cần màu nền và màu chữ cho ${blocking.map(group => GROUP_TEXT[group].name).join(', ')}: chọn nhóm cho một dòng khác, hoặc bấm vào ô màu để chọn tay.`} />
      )}
      {current && <Banner status="warning" title="Trang này đang có màu" description={`${current}. Duyệt sẽ thay bằng bộ màu ở trên, kể cả màu admin đã sửa tay.`} />}
      {colorway && accentFromMod && <Banner status="info" title="Không có dòng Accent" description="Trang sẽ dùng màu Modifiers cho Esc và Enter." />}
      {colorway && error && <Banner status="error" title={error} />}
      {colorway && <KeycapStage layout="65" colors={colorway} label="Xem trước bộ màu này trên layout 65%" />}
      <input type="hidden" name="colorway" value={colorway ? JSON.stringify(colorway) : ''} />
    </VStack>
  );
}
