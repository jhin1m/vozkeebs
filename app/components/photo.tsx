import {Lightbox, type LightboxMedia} from '@astryxdesign/core/Lightbox';
import {Link} from '@astryxdesign/core/Link';
import {type CSSProperties, useEffect, useMemo, useRef, useState} from 'react';
import {topicUrl} from '../lib/geekhack';
import {imageUrl} from '../lib/image-url';
import {type Layout, layoutClass, layoutDrawingUrl} from '../lib/layouts';
import {withTransition} from '../lib/view-transition';
import {onPlainClick} from './plain-click';

/** Bản nhỏ và bản lớn của cùng một ảnh chỉ khác đuôi tên. */
export const largeFileOf = (smallFile: string) => smallFile.replace(/-sm(\.\w+)$/, '-lg$1');

/** Ảnh bìa cho danh sách; chưa có ảnh thì vẽ layout. `file` là bản nhỏ, `isLarge` lấy bản lớn của cùng ảnh. */
export function Cover({file, alt, layout, isEager = false, isLarge = false, style}: {file: string | null; alt: string; layout: Layout; isEager?: boolean; isLarge?: boolean; style?: CSSProperties | undefined}) {
  return file
    ? <img className="cover" style={style} src={imageUrl(isLarge ? largeFileOf(file) : file)} alt={alt} loading={isEager ? 'eager' : 'lazy'} decoding="async" />
    : <NoPhoto layout={layout} style={style} />;
}

function NoPhoto({layout, style}: {layout: Layout; style?: CSSProperties | undefined}) {
  return <span className={`cover cover-none ${layoutClass(layout)}`} style={style}><img className="kbd" src={layoutDrawingUrl(layout)} alt="" loading="lazy" /><span>Chưa có ảnh</span></span>;
}

export interface GalleryPhoto { largeFile: string; smallFile: string; width: number; height: number; author: string | null; sourceUrl: string | null }
export const toGalleryPhoto = ({largeFile, smallFile, width, height, author, sourceUrl}: GalleryPhoto): GalleryPhoto =>
  ({largeFile, smallFile, width, height, author, sourceUrl});

const NEW_TAB = '(mở tab mới)';
/** Ảnh mãi chưa tải xong thì thôi chờ và đổi luôn, để bấm không mất tác dụng. */
const PHOTO_GIVE_UP_MS = 8000;
/** Ảnh có sẵn trong bộ nhớ thì đổi ngay; chờ quá chừng này mới đánh dấu ô đang tải, để lần đổi nhanh không bị nháy. */
const BUSY_DELAY_MS = 120;
/** Tải sẵn các ảnh lớn khác sau khi trang đã hiện, để bấm ô nhỏ là đổi được ngay. */
const PRELOAD_DELAY_MS = 1000;

const loaded = new Map<string, Promise<void>>();
/** Tải và giải mã ảnh lớn một lần cho cả phiên; lỗi cũng tính là xong, thẻ `img` sẽ tự báo. */
const loadPhoto = (file: string) => {
  let ready = loaded.get(file);
  if (!ready) {
    const image = new Image();
    image.src = imageUrl(file);
    ready = image.decode().catch(() => {});
    loaded.set(file, ready);
  }
  return ready;
};
const isSavingData = () => (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData === true;

/** Đổi sang mục khác thì truyền `key` mới để quay về ảnh đầu. Bấm ảnh lớn thì mở xem toàn màn hình. */
export function Gallery({photos, name, layout, topicId}: {photos: GalleryPhoto[]; name: string; layout: Layout; topicId: number | null}) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState<number | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const photo = photos[index];
  const wanted = useRef(0);
  const altOf = (i: number) => photos.length > 1 ? `${name}, ảnh ${i + 1}` : name;

  // Ảnh mới chỉ hiện khi đã giải mã xong: chuyển cảnh sang một ảnh còn đang tải thì chỉ thấy ảnh cũ rồi giật sang ảnh mới.
  const show = async (next: number) => {
    wanted.current = next;
    if (next === index) { setBusy(null); return; }
    const timer = setTimeout(() => { if (wanted.current === next) setBusy(next); }, BUSY_DELAY_MS);
    await Promise.race([loadPhoto(photos[next]!.largeFile), new Promise(done => setTimeout(done, PHOTO_GIVE_UP_MS))]);
    clearTimeout(timer);
    if (wanted.current === next) withTransition('fade', () => { setBusy(null); setIndex(next); });
  };

  // Hộp xem nhanh dựng mảng ảnh mới ở mỗi lần vẽ, nên chỉ tính lại khi danh sách file đổi.
  const files = photos.map(p => p.largeFile).join('\n');
  useEffect(() => {
    if (photos.length < 2 || isSavingData()) return;
    let isStopped = false;
    const timer = setTimeout(async () => {
      for (const p of photos) { if (isStopped) return; await loadPhoto(p.largeFile); }
    }, PRELOAD_DELAY_MS);
    return () => { isStopped = true; clearTimeout(timer); };
  }, [files]);

  const media = useMemo<LightboxMedia[]>(() => photos.map((p, i) => ({
    src: imageUrl(p.largeFile),
    alt: altOf(i),
    ...(p.author ? {caption: `Ảnh của ${p.author}`} : {}),
  })), [files, name]);
  const open = () => { if (photo) setViewing(index); };
  const close = () => { if (viewing !== null) { wanted.current = viewing; setIndex(viewing); } setViewing(null); };

  const source = photo?.sourceUrl ?? (topicId ? topicUrl(topicId) : null);
  return (
    <div className="gallery">
      {photo
        ? <img className="cover" src={imageUrl(photo.largeFile)} width={photo.width} height={photo.height} alt={altOf(index)}
            role="button" tabIndex={0} aria-haspopup="dialog" aria-label={`Phóng to: ${altOf(index)}`}
            onClick={open} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }} />
        : <NoPhoto layout={layout} />}
      {photos.length > 1 && (
        <div className="thumbs">{photos.map((p, i) => (
          <a key={p.smallFile} href={imageUrl(p.largeFile)} aria-label={`Xem ảnh ${i + 1}`} aria-current={i === index} aria-busy={i === busy || undefined}
            onPointerEnter={() => void loadPhoto(p.largeFile)} onFocus={() => void loadPhoto(p.largeFile)} onClick={onPlainClick(() => void show(i))}>
            <img src={imageUrl(p.smallFile)} alt="" />
          </a>))}</div>
      )}
      {(photo?.author || source) && (
        <p className="credit">
          {photo?.author && `Ảnh của ${photo.author}. `}
          {source && <Link href={source} isExternalLink newTabLabel={NEW_TAB}>{source.startsWith('https://geekhack.org/') ? 'Xem topic trên geekhack' : 'Xem nguồn ảnh'}</Link>}
        </p>
      )}
      {photo && <Lightbox isOpen={viewing !== null} onOpenChange={isOpen => { if (!isOpen) close(); }} media={media} index={viewing ?? index} onIndexChange={setViewing} hasZoom />}
    </div>
  );
}
