import {useState} from 'react';
import {type BoardVideo, videoEmbedUrl, videoThumbUrl, videoUrl} from '../lib/videos';
import {PlayIcon, Titled} from './icons';
import {onPlainClick} from './plain-click';

/** Bấm mới tải khung phát của YouTube, và mỗi lúc chỉ phát một video. Tắt JavaScript thì link mở YouTube. */
export function BoardVideos({videos}: {videos: BoardVideo[]}) {
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <section className="videos">
      <Titled icon={PlayIcon}>Video gõ thử và review</Titled>
      <ul>{videos.map(({id, title, channel}) => (
        <li key={id}>
          {playing === id
            ? <iframe ref={frame => frame?.focus()} src={videoEmbedUrl(id)} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
            : <a href={videoUrl(id)} aria-label={`Phát video: ${title}`} onClick={onPlainClick(() => setPlaying(id))}><img src={videoThumbUrl(id)} alt="" loading="lazy" decoding="async" /><i aria-hidden="true" /></a>}
          <p><b>{title}</b><span>{channel}</span></p>
        </li>))}</ul>
    </section>
  );
}
