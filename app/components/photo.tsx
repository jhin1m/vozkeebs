import {Link} from '@astryxdesign/core/Link';
import {type CSSProperties, useRef, useState} from 'react';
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
/** Chờ ảnh mới lâu nhất chừng này, để hiệu ứng không chuyển sang một ô trống. */
const PHOTO_WAIT_MS = 400;
const photoReady = (file: string) => {
  const image = new Image();
  image.src = imageUrl(file);
  return Promise.race([image.decode().catch(() => {}), new Promise(done => setTimeout(done, PHOTO_WAIT_MS))]);
};

/** Đổi sang mục khác thì truyền `key` mới để quay về ảnh đầu. */
export function Gallery({photos, name, layout, topicId}: {photos: GalleryPhoto[]; name: string; layout: Layout; topicId: number | null}) {
  const [index, setIndex] = useState(0);
  const photo = photos[index];
  const wanted = useRef(0);
  const show = async (next: number) => {
    wanted.current = next;
    await photoReady(photos[next]!.largeFile);
    if (wanted.current === next) withTransition('fade', () => setIndex(next));
  };
  const source = photo?.sourceUrl ?? (topicId ? topicUrl(topicId) : null);
  return (
    <div className="gallery">
      {photo
        ? <img className="cover" src={imageUrl(photo.largeFile)} width={photo.width} height={photo.height} alt={photos.length > 1 ? `${name}, ảnh ${index + 1}` : name} />
        : <NoPhoto layout={layout} />}
      {photos.length > 1 && (
        <div className="thumbs">{photos.map((p, i) => (
          <a key={p.smallFile} href={imageUrl(p.largeFile)} aria-label={`Xem ảnh ${i + 1}`} aria-current={i === index} onClick={onPlainClick(() => void show(i))}>
            <img src={imageUrl(p.smallFile)} alt="" />
          </a>))}</div>
      )}
      {(photo?.author || source) && (
        <p className="credit">
          {photo?.author && `Ảnh của ${photo.author}. `}
          {source && <Link href={source} isExternalLink newTabLabel={NEW_TAB}>{source.startsWith('https://geekhack.org/') ? 'Xem topic trên geekhack' : 'Xem nguồn ảnh'}</Link>}
        </p>
      )}
    </div>
  );
}
