import {Link} from '@astryxdesign/core/Link';
import {useState} from 'react';
import {codeLabel, type Colorway, encodeMix, GROUP_TEXT, KEY_GROUPS, KEYSIM_URL, MATRIXZJ_URL, type Swatch} from '../lib/keycap-colors';
import {type Layout, layoutClass, layoutLabel, LAYOUTS} from '../lib/layouts';
import {mixerUrl} from '../lib/links';
import {KeyPicker} from './key-picker';
import {KeycapStage} from './keycap-stage';
import {ColorChip} from './swatch-grid';

export const LAYOUT_OPTIONS = LAYOUTS.map(id => ({id, label: layoutLabel[id], className: layoutClass(id)}));

function SwatchText({swatch}: {swatch: Swatch}) {
  return (
    <span className="swatch-text">
      <ColorChip hex={swatch.hex} />
      <b>{codeLabel(swatch)}</b>
      {swatch.code && <code>{swatch.hex}</code>}
    </span>
  );
}

/** Bảng ba nhóm phím với màu nền và màu chữ, dùng ở trang IC / GB và trang phối màu. */
export function ColorwayTable({colors}: {colors: Colorway}) {
  return (
    <table className="colorway-table">
      <thead><tr><th scope="col">Nhóm phím</th><th scope="col">Màu nền</th><th scope="col">Màu chữ</th></tr></thead>
      <tbody>
        {KEY_GROUPS.map(group => (
          <tr key={group}>
            <th scope="row">{GROUP_TEXT[group].name}<small>{GROUP_TEXT[group].hint}</small></th>
            <td><SwatchText swatch={colors[group].bg} /></td>
            <td><SwatchText swatch={colors[group].fg} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Ghi công nguồn bảng mã, chung cho mọi chỗ hiện màu keycap. */
export const CodeSources = () => (
  <>Bảng mã GMK và SA sang hex theo <Link href={KEYSIM_URL} isExternalLink newTabLabel="(mở tab mới)">keysim</Link> và <Link href={MATRIXZJ_URL} isExternalLink newTabLabel="(mở tab mới)">matrixzj</Link>.</>
);

/** Mục "Thử trên layout" của một bộ keycap: bàn phím tô theo màu đã duyệt, đổi được sáu layout. */
export function KeycapTryOn({colorway}: {colorway: Colorway}) {
  const [layout, setLayout] = useState<Layout>('65');
  return (
    <section className="try-on" aria-labelledby="try-on-title">
      <header className="try-on-head">
        <hgroup>
          <h2 id="try-on-title">Thử trên layout</h2>
          <p>Bộ này lắp lên sáu layout, tô theo mã màu designer công bố. Bấm một layout để đổi.</p>
        </hgroup>
        <KeyPicker label="Chọn layout" options={LAYOUT_OPTIONS} value={layout} onChange={setLayout} />
      </header>
      <KeycapStage key={layout} layout={layout} colors={colorway} />
      <section className="try-on-body" aria-label="Màu của bộ">
        <section>
          <h3>Màu của bộ</h3>
          <ColorwayTable colors={colorway} />
        </section>
        <aside className="try-on-notes">
          <p>Màu trên màn hình chỉ gần đúng với nhựa thật. Xem ảnh render của designer trước khi chốt.</p>
          <p>Mã màu lấy từ bài GB trên geekhack, đã duyệt. <CodeSources /></p>
          <p><Link href={mixerUrl(layout, encodeMix(colorway))}>Tự phối từ bộ này</Link></p>
        </aside>
      </section>
    </section>
  );
}
