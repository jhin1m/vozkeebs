import {Button} from '@astryxdesign/core/Button';
import {Link} from '@astryxdesign/core/Link';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {TextInput} from '@astryxdesign/core/TextInput';
import {and, desc, eq, isNotNull} from 'drizzle-orm';
import {useEffect, useMemo, useRef, useState} from 'react';
import {KeyPicker} from '../components/key-picker';
import {KeycapStage} from '../components/keycap-stage';
import {LAYOUT_OPTIONS} from '../components/keycap-try-on';
import {ColorChip, SwatchGrid} from '../components/swatch-grid';
import {getDb} from '../db/client';
import {projects} from '../db/schema';
import {toParams} from '../lib/board-filters';
import {libraryPresets, type Preset} from '../lib/colorway-library';
import {
  codeLabel, decodeMix, encodeMix, GROUP_TEXT, KEY_GROUPS, type KeyGroup, KEYSIM_URL, MATRIXZJ_URL, type PaletteName, PALETTE_NAMES, type Part, PART_TEXT, PARTS,
} from '../lib/keycap-colors';
import {type Layout, LAYOUTS} from '../lib/layouts';
import {MIXER_PATH, mixerUrl} from '../lib/links';
import {fold} from '../lib/search';
import {drawingForShare, seoTags, siteUrl} from '../lib/seo';
import {useHydrated} from '../lib/use-hydrated';
import {keepDataOnFilter, useUrlFilters} from '../lib/use-url-filters';
import type {Route} from './+types/mixer';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);
export const shouldRevalidate = keepDataOnFilter;

export const loader = () => {
  // Bộ keycap trên web đứng trước thư viện, mới nhất trước.
  const onSite: Preset[] = getDb().select({name: projects.name, colorway: projects.colorway}).from(projects)
    .where(and(eq(projects.isHidden, false), isNotNull(projects.colorway))).orderBy(desc(projects.opensOn)).all()
    .map(p => ({name: p.name, source: 'IC / GB', mix: encodeMix(p.colorway!)}));
  return {
    presets: [...onSite, ...libraryPresets()],
    seo: {
      title: 'Tự phối màu keycap', description: 'Tô bàn phím 60%, 65%, 75%, TKL, 1800 và Alice bằng bảng màu GMK và SA, bắt đầu từ hơn trăm bộ keycap có sẵn, rồi gửi link cho bạn bè.',
      url: siteUrl(MIXER_PATH), image: drawingForShare('65'),
    },
  };
};

/** GMK Aero, bộ mở trang khi link không có phối màu. */
const DEFAULT_MIX = 'TU1.GE1-TU2.GE1-V2.GE1';
const DEFAULT_LAYOUT: Layout = '65';
const SOURCE_TEXT: Record<string, string> = {matrixzj: 'matrixzj', keysim: 'keysim'};

interface Filters { layout: Layout; mix: string }
const readFilters = (params: URLSearchParams): Filters => {
  const mix = params.get('mau') ?? '';
  return {
    layout: LAYOUTS.find(layout => layout.toLowerCase() === params.get('layout')?.toLowerCase()) ?? DEFAULT_LAYOUT,
    mix: decodeMix(mix) ? mix : DEFAULT_MIX,
  };
};
const writeFilters = ({layout, mix}: Filters) => toParams({layout: layout === DEFAULT_LAYOUT ? null : layout, mau: mix === DEFAULT_MIX ? null : mix});

const COPY_LABEL = {idle: 'Copy link', copied: 'Đã copy link', failed: 'Đã chọn link, hãy copy tay'} as const;

/**
 * Nút copy đổi chữ một lúc rồi trở lại. Trình duyệt chặn clipboard (trang không chạy https, hoặc người xem không cho phép)
 * thì chọn sẵn chữ của link để người xem tự copy.
 */
const useCopy = () => {
  const [state, setState] = useState<keyof typeof COPY_LABEL>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {label: COPY_LABEL[state], copy: async (text: string, shown: HTMLElement | null) => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      if (shown) window.getSelection()?.selectAllChildren(shown);
      setState('failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 4000);
  }};
};

export default function Mixer({loaderData}: Route.ComponentProps) {
  const {presets} = loaderData;
  const {filters: {layout, mix}, choose, type} = useUrlFilters(readFilters, writeFilters);
  // Giữ nguyên object khi phối màu không đổi, để gõ ô tìm không vẽ lại bàn phím.
  const colors = useMemo(() => decodeMix(mix)!, [mix]);
  const [active, setActive] = useState<{group: KeyGroup; part: Part}>({group: 'alpha', part: 'bg'});
  const [palette, setPalette] = useState<PaletteName>('GMK');
  const [query, setQuery] = useState('');
  const isHydrated = useHydrated();
  const {label: copyLabel, copy} = useCopy();
  const shareText = useRef<HTMLElement>(null);

  const slotName = `${GROUP_TEXT[active.group].name} · ${PART_TEXT[active.part].toLowerCase()}`;
  const key = fold(query.trim());
  // Tên bộ có thể trùng (mục IC và mục GB của cùng một bộ), nên khoá của dòng là vị trí trong cả danh sách.
  const shown = presets.map((preset, i) => ({...preset, i})).filter(preset => !key || fold(preset.name).includes(key));
  // Bản tĩnh chưa biết tên miền lúc vẽ ở server, nên link đầy đủ chỉ có sau khi trang chạy.
  const sharePath = mixerUrl(layout, mix);
  const shareUrl = isHydrated ? new URL(sharePath, window.location.origin).href : sharePath;

  return (
    <main className="wide mixer">
      <header className="hero">
        <h1>Tự phối màu keycap</h1>
        <p>Chọn nhóm phím, rồi bấm một mẫu màu GMK hoặc SA. Muốn bắt đầu nhanh thì lấy một bộ có sẵn ở cột phải.</p>
      </header>
      <KeyPicker label="Chọn layout" options={LAYOUT_OPTIONS} value={layout} onChange={id => choose({layout: id})} />
      <KeycapStage key={layout} layout={layout} colors={colors} />
      <section className="mixer-columns">
        <section aria-labelledby="mixer-slots">
          <h2 id="mixer-slots">Đang tô</h2>
          <ul className="mixer-slots">
            {KEY_GROUPS.map(group => (
              <li key={group}>
                <p>{GROUP_TEXT[group].name}<small>{GROUP_TEXT[group].hint}</small></p>
                {PARTS.map(part => (
                  <button key={part} type="button" className="color-cell" aria-pressed={active.group === group && active.part === part}
                    onClick={() => setActive({group, part})}>
                    <ColorChip hex={colors[group][part].hex} />
                    <span>{PART_TEXT[part]} · {codeLabel(colors[group][part])}</span>
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="mixer-palette">
          <header className="mixer-palette-head">
            <h2 id="mixer-palette">Mẫu màu · {slotName}</h2>
            <SegmentedControl label="Bảng mã" value={palette} onChange={value => setPalette(value as PaletteName)} size="sm">
              {PALETTE_NAMES.map(name => <SegmentedControlItem key={name} value={name} label={name} />)}
            </SegmentedControl>
          </header>
          <SwatchGrid palette={palette} value={colors[active.group][active.part].hex} label={`Mẫu màu ${palette} cho ${slotName}`}
            onPick={swatch => type({mix: encodeMix({...colors, [active.group]: {...colors[active.group], [active.part]: swatch}})})} />
          <p className="mixer-note">Màu trên màn hình chỉ gần đúng với nhựa thật.</p>
        </section>
        <section aria-labelledby="mixer-presets">
          <h2 id="mixer-presets">Bắt đầu từ bộ có sẵn</h2>
          <TextInput label="Tìm bộ" type="search" value={query} onChange={setQuery} placeholder="Olivia, Dolch, Miami…" width="100%" />
          <ul className="mixer-presets">
            {shown.map(preset => {
              const preview = decodeMix(preset.mix)!;
              return (
                <li key={preset.i}>
                  <button type="button" aria-pressed={preset.mix === mix} onClick={() => choose({mix: preset.mix})}>
                    <span className="mixer-preset-chips">{KEY_GROUPS.map(group => <ColorChip key={group} hex={preview[group].bg.hex} />)}</span>
                    <span>{preset.name}</span>
                    <small>{SOURCE_TEXT[preset.source] ?? preset.source}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          {shown.length === 0 && <p className="mixer-note">Chưa có bộ nào tên như vậy.</p>}
        </section>
      </section>
      <section className="mixer-share" aria-labelledby="mixer-share">
        <h2 id="mixer-share">Link phối màu</h2>
        <code ref={shareText}>{shareUrl}</code>
        <Button label={copyLabel} onClick={() => void copy(shareUrl, shareText.current)} isDisabled={!isHydrated} />
      </section>
      <p className="mixer-note">
        Bộ có sẵn lấy từ <Link href={MATRIXZJ_URL} isExternalLink newTabLabel="(mở tab mới)">matrixzj</Link> (CC BY-NC-ND 4.0)
        và <Link href={KEYSIM_URL} isExternalLink newTabLabel="(mở tab mới)">keysim</Link> (MIT), cùng các bộ keycap đã có màu trên web.
        Bảng mã GMK và SA sang hex theo keysim.
      </p>
    </main>
  );
}
