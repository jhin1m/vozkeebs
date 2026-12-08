import {Link} from '@astryxdesign/core/Link';
import {useState} from 'react';
import {topicUrl} from '../lib/geekhack';
import {imageUrl} from '../lib/image-url';
import {type Layout, layoutClass, layoutDrawingUrl} from '../lib/layouts';
import {onPlainClick} from './plain-click';

/** Ảnh bìa cho danh sách; chưa có ảnh thì vẽ layout. `file` là bản nhỏ, `isLarge` lấy bản lớn của cùng ảnh. */
export function Cover({file, alt, layout, isEager = false, isLarge = false}: {file: string | null; alt: string; layout: Layout; isEager?: boolean; isLarge?: boolean}) {
  return file
    ? <img className="cover" src={imageUrl(isLarge ? file.replace(/-sm(\.\w+)$/, '-lg$1') : file)} alt={alt} loading={isEager ? 'eager' : 'lazy'} decoding="async" />
    : <NoPhoto layout={layout} />;
}

function NoPhoto({layout}: {layout: Layout}) {
  return <span className={`cover cover-none ${layoutClass(layout)}`}><img className="kbd" src={layoutDrawingUrl(layout)} alt="" loading="lazy" /><span>Chưa có ảnh</span></span>;
}

export interface GalleryPhoto { largeFile: string; smallFile: string; width: number; height: number; author: string | null; sourceUrl: string | null }
export const toGalleryPhoto = ({largeFile, smallFile, width, height, author, sourceUrl}: GalleryPhoto): GalleryPhoto =>
  ({largeFile, smallFile, width, height, author, sourceUrl});

const NEW_TAB = '(mở tab mới)';

/** Đổi sang mục khác thì truyền `key` mới để quay về ảnh đầu. */
export function Gallery({photos, name, layout, topicId}: {photos: GalleryPhoto[]; name: string; layout: Layout; topicId: number | null}) {
  const [index, setIndex] = useState(0);
  const photo = photos[index];
  const source = photo?.sourceUrl ?? (topicId ? topicUrl(topicId) : null);
  return (
    <div className="gallery">
      {photo
        ? <img className="cover" src={imageUrl(photo.largeFile)} width={photo.width} height={photo.height} alt={photos.length > 1 ? `${name}, ảnh ${index + 1}` : name} />
        : <NoPhoto layout={layout} />}
      {photos.length > 1 && (
        <div className="thumbs">{photos.map((p, i) => (
          <a key={p.largeFile} href={imageUrl(p.largeFile)} aria-label={`Xem ảnh ${i + 1}`} aria-current={i === index} onClick={onPlainClick(() => setIndex(i))}>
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
