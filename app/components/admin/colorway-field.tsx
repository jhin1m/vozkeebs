import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {codeLabel, type Colorway, GROUP_TEXT, KEY_GROUPS, type KeyGroup, type PaletteName, PALETTE_NAMES, type Part, PART_TEXT, PARTS, type Swatch} from '../../lib/keycap-colors';
import {KeycapStage} from '../keycap-stage';
import {ColorChip, SwatchGrid} from '../swatch-grid';

type Slots = Record<KeyGroup, Record<Part, Swatch | null>>;
const EMPTY: Slots = {alpha: {bg: null, fg: null}, mod: {bg: null, fg: null}, accent: {bg: null, fg: null}};
/** Ô chưa chọn màu thì bản xem trước tô xám, để vẫn thấy các ô đã chọn nằm ở đâu. */
const PLACEHOLDER: Record<Part, Swatch> = {bg: {code: null, hex: '#c8c8c8'}, fg: {code: null, hex: '#4a4a4a'}};

const isComplete = (slots: Slots): slots is Colorway => KEY_GROUPS.every(group => PARTS.every(part => slots[group][part]));
const isEmpty = (slots: Slots) => KEY_GROUPS.every(group => PARTS.every(part => !slots[group][part]));

/**
 * Ô sửa màu keycap của IC/GB: sáu màu (nền và chữ của ba nhóm phím) chọn từ bảng GMK hoặc SA.
 * Gửi JSON trong ô ẩn; chọn chưa đủ sáu màu thì vẫn gửi để server báo lỗi, xoá hết thì gửi trống.
 */
export function ColorwayField({name, label, description, value, error}: {name: string; label: string; description?: string | undefined; value: unknown; error?: string | undefined}) {
  const [slots, setSlots] = useState<Slots>(() => (value as Slots | null) ?? EMPTY);
  const [active, setActive] = useState<{group: KeyGroup; part: Part}>({group: 'alpha', part: 'bg'});
  const [palette, setPalette] = useState<PaletteName>(() => (slots[active.group][active.part]?.code?.startsWith('SA ') ? 'SA' : 'GMK'));
  const preview = Object.fromEntries(KEY_GROUPS.map(group => [group, Object.fromEntries(PARTS.map(part => [part, slots[group][part] ?? PLACEHOLDER[part]]))])) as Colorway;
  const current = slots[active.group][active.part];

  const choose = (swatch: Swatch) => setSlots(all => ({...all, [active.group]: {...all[active.group], [active.part]: swatch}}));

  return (
    <fieldset className="colorway-field">
      <legend>{label}</legend>
      <VStack gap={4}>
        {description && <Text type="supporting">{description}</Text>}
        <ul className="colorway-slots">
          {KEY_GROUPS.map(group => (
            <li key={group}>
              <Text weight="semibold">{GROUP_TEXT[group].name}</Text>
              <Text type="supporting">{GROUP_TEXT[group].hint}</Text>
              <HStack gap={2} wrap="wrap">
                {PARTS.map(part => {
                  const swatch = slots[group][part];
                  const isActive = active.group === group && active.part === part;
                  return (
                    <button key={part} type="button" className="color-cell" aria-pressed={isActive} onClick={() => setActive({group, part})}
                      aria-label={`${GROUP_TEXT[group].name}, ${PART_TEXT[part].toLowerCase()}: ${swatch ? codeLabel(swatch) : 'chưa chọn'}`}>
                      <ColorChip hex={swatch?.hex ?? null} />
                      <span>{PART_TEXT[part]} · {swatch ? codeLabel(swatch) : 'Chưa chọn'}</span>
                    </button>
                  );
                })}
              </HStack>
            </li>
          ))}
        </ul>
        <HStack gap={3} wrap="wrap" vAlign="center">
          <Text weight="semibold">Chọn {PART_TEXT[active.part].toLowerCase()} cho {GROUP_TEXT[active.group].name}</Text>
          <SegmentedControl label="Bảng mã" value={palette} onChange={next => setPalette(next as PaletteName)} size="sm">
            {PALETTE_NAMES.map(palette => <SegmentedControlItem key={palette} value={palette} label={palette} />)}
          </SegmentedControl>
        </HStack>
        <SwatchGrid palette={palette} value={current?.hex ?? null} onPick={choose}
          label={`Mẫu màu ${palette} cho ${PART_TEXT[active.part].toLowerCase()} của ${GROUP_TEXT[active.group].name}`} />
        {!isEmpty(slots) && <KeycapStage layout="65" colors={preview} label="Xem trước màu keycap trên layout 65%" />}
        {!isEmpty(slots) && !isComplete(slots) && <Text type="supporting">Chọn đủ sáu màu rồi mới lưu được.</Text>}
        {error && <Banner status="error" title={error} />}
        {!isEmpty(slots) && <Button variant="ghost" label="Xoá màu" onClick={() => setSlots(EMPTY)} />}
      </VStack>
      <input type="hidden" name={name} value={isEmpty(slots) ? '' : JSON.stringify(slots)} />
    </fieldset>
  );
}
