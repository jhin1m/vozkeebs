import {Link} from '@astryxdesign/core/Link';
import type {ArticlePhoto, ArticleViewBlock} from '../db/articles';
import {boardChange, type BoardSummary, shortName} from '../lib/board-summary';
import {imageUrl} from '../lib/image-url';
import {boardPath} from '../lib/links';
import {changeVsRetail, rangeText} from '../lib/price';
import './article.css';
import {Cover} from './photo';

const Credit = ({photo: {author, sourceUrl}}: {photo: ArticlePhoto}) => (
  <span className="article-credit">
    {author && `Ảnh của ${author}. `}
    {sourceUrl && <Link href={sourceUrl} isExternalLink newTabLabel="(mở tab mới)">Xem nguồn ảnh</Link>}
  </span>
);

/** Thẻ phím giữa bài. Giá là giá lúc dựng trang, không phải lúc viết bài. */
function BoardCard({board: b}: {board: BoardSummary}) {
  const change = boardChange(b);
  return (
    <a className="article-board" href={boardPath(b.slug)}>
      <Cover file={b.cover} alt="" layout={b.layout} />
      <span>
        <b>{shortName(b.name)}</b>
        <small>{b.maker}</small>
        <span>{b.market ? `Giá chợ ${rangeText(b.market)}` : b.retail ? `Retail ${rangeText(b.retail)}` : 'Chưa có giá'}{change !== null && `, ${changeVsRetail(change).toLowerCase()}`}</span>
      </span>
    </a>
  );
}

export interface ArticleContent {
  title: string; summary: string; author: string;
  /** Ngày đăng đã viết thành chữ; bài nháp chưa có. */
  date: string | null;
  photos: ArticlePhoto[];
  blocks: ArticleViewBlock[];
  toc: {id: string; text: string}[];
}

/** Một bài hoàn chỉnh, dùng cho cả trang đọc và phần xem trước. `photoUrl` khác nhau vì ảnh của bài nháp chỉ admin mở được. */
export function ArticleView({article: a, heading: H = 'h1', photoUrl = imageUrl}: {article: ArticleContent; heading?: 'h1' | 'h2'; photoUrl?: (file: string) => string}) {
  const cover = a.photos[0];
  const isCoverInBody = a.blocks.some(b => b.type === 'photo' && b.photo.largeFile === cover?.largeFile);
  return (
    <article className="article">
      <header>
        <H>{a.title}</H>
        {a.summary && <p className="article-lead">{a.summary}</p>}
        <p className="article-meta">{[a.author, a.date].filter(Boolean).join(', ')}</p>
      </header>
      {a.toc.length > 1 && (
        <nav className="article-toc" aria-label="Mục lục">
          <b>Trong bài</b>
          <ol>{a.toc.map(({id, text}) => <li key={id}><a href={`#${id}`}>{text}</a></li>)}</ol>
        </nav>
      )}
      <div className="article-body">
        {cover && !isCoverInBody && (
          <figure>
            <img src={photoUrl(cover.largeFile)} width={cover.width} height={cover.height} alt="" />
            <figcaption><Credit photo={cover} /></figcaption>
          </figure>
        )}
        {a.blocks.map((block, i) => {
          if (block.type === 'board') return <BoardCard key={i} board={block.board} />;
          if (block.type === 'html') return <div key={i} className="article-text" dangerouslySetInnerHTML={{__html: block.html}} />;
          return (
            <figure key={i}>
              <img src={photoUrl(block.photo.largeFile)} width={block.photo.width} height={block.photo.height} alt={block.alt} loading="lazy" />
              <figcaption>{block.caption && `${block.caption} `}<Credit photo={block.photo} /></figcaption>
            </figure>
          );
        })}
      </div>
    </article>
  );
}
