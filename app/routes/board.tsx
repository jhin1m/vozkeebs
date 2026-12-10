import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {Link} from '@astryxdesign/core/Link';
import {Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow} from '@astryxdesign/core/Table';
import {data} from 'react-router';
import '../components/article.css';
import {BoardInfo} from '../components/board-info';
import {BoardTile} from '../components/board-tile';
import {BoardVideos} from '../components/board-videos';
import {ArrowLeftIcon, type IconComponent, Titled, ArticleIcon, BookIcon, ChartIcon, FactoryIcon, KeyboardIcon, LayersIcon, ListIcon, SendIcon, TrendDownIcon, TrendFlatIcon, TrendUpIcon, TruckIcon} from '../components/icons';
import {changeClass} from '../components/price-compare';
import {Gallery} from '../components/photo';
import {articlesAbout} from '../db/articles';
import {findBoard, listBoardSummaries} from '../db/boards';
import {getDb} from '../db/client';
import type {PRICE_SOURCES} from '../db/schema';
import {toBoardDetails} from '../lib/board-details';
import type {BoardSummary} from '../lib/board-summary';
import {dayMonthYear} from '../lib/date-text';
import {FIELDS, SPEC_FIELDS} from '../lib/fields';
import {layoutLabel} from '../lib/layouts';
import {articlePath, boardPath, submitPath} from '../lib/links';
import {renderIntro} from '../lib/markdown';
import {changeText, changeVsRetail, rangeText} from '../lib/price';
import {relatedBoards} from '../lib/related-boards';
import {drawingForShare, photoForShare, seoTags, siteUrl} from '../lib/seo';
import type {Route} from './+types/board';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);

export const loader = ({params}: Route.LoaderArgs) => {
  const board = findBoard(getDb(), params.slug);
  if (!board) throw data(null, {status: 404});
  const {slug, name, maker, layout, mounting, retail, market, change, images, priceHistory} = board;
  const firstShip = board.shipYears?.match(/\b(?:19|20)\d{2}\b/)?.[0];
  const prices = [retail && `retail ${rangeText(retail)}`, market && `giá chợ ${rangeText(market)}`, change !== null && changeVsRetail(change).toLowerCase()].filter(Boolean).join(', ');
  return {
    board: toBoardDetails(board),
    specs: SPEC_FIELDS.flatMap(name => (board[name] ? [{name, label: FIELDS[name].label, text: board[name]}] : [])),
    intro: renderIntro(board.intro),
    facts: [
      ...(mounting ? [{kind: 'mounting' as const, label: 'Mounting', text: mounting, change: null}] : []),
      ...(firstShip ? [{kind: 'ship' as const, label: 'Trả hàng lần đầu', text: firstShip, change: null}] : []),
      ...(change !== null ? [{kind: 'change' as const, label: 'Giá chợ so retail', text: changeText(change), change}] : []),
    ],
    videos: board.videos,
    related: relatedBoards(slug, listBoardSummaries(getDb())),
    priceHistory: priceHistory.map(p => ({id: p.id, date: p.observedOn, market: rangeText([p.marketMin, p.marketMax]), source: p.source, url: p.evidenceUrl})).reverse(),
    articles: articlesAbout(getDb(), slug),
    seo: {
      title: `${name} của ${maker}`,
      description: `Phím ${layoutLabel[layout]}, ${prices || 'chưa có giá'}. Mounting: ${mounting ?? 'chưa rõ'}.`,
      url: siteUrl(boardPath(slug)),
      image: images[0] ? photoForShare(images[0]) : drawingForShare(layout),
    },
  };
};

const factIcon = (kind: 'mounting' | 'ship' | 'change', change: number | null) =>
  kind === 'mounting' ? LayersIcon : kind === 'ship' ? TruckIcon : change! > 0 ? TrendUpIcon : change! < 0 ? TrendDownIcon : TrendFlatIcon;

const sourceLabel: Record<(typeof PRICE_SOURCES)[number], string> = {sheet: 'Sheet Endgame', submission: 'Người xem gửi', admin: 'Admin cập nhật'};

function PriceHistory({points}: {points: Route.ComponentProps['loaderData']['priceHistory']}) {
  return (
    <section className="history">
      <Titled icon={ChartIcon}>Lịch sử giá chợ</Titled>
      <div className="panel pt">
        <Table density="compact">
          <TableHeader><TableRow><TableHeaderCell className="num">Ngày</TableHeaderCell><TableHeaderCell className="num">Giá chợ</TableHeaderCell><TableHeaderCell>Nguồn</TableHeaderCell></TableRow></TableHeader>
          <TableBody>{points.map(p => (
            <TableRow key={p.id}>
              <TableCell className="num">{dayMonthYear(p.date)}</TableCell>
              <TableCell className="num">{p.market}</TableCell>
              <TableCell>{p.url ? <Link href={p.url} isExternalLink newTabLabel="(mở tab mới)">{sourceLabel[p.source]}</Link> : sourceLabel[p.source]}</TableCell>
            </TableRow>))}</TableBody>
        </Table>
      </div>
    </section>
  );
}

function BoardRow({title, icon, boards}: {title: string; icon: IconComponent; boards: BoardSummary[]}) {
  return <section className="history"><Titled icon={icon}>{title}</Titled><div className="tiles">{boards.map(b => <BoardTile key={b.slug} board={b} />)}</div></section>;
}

export default function BoardPage({loaderData: {board, specs, intro, facts, videos, related, priceHistory, articles}}: Route.ComponentProps) {
  return (
    <main className="wide">
      <p className="back"><Link href="/"><Icon icon={ArrowLeftIcon} size="sm" />Tất cả phím</Link></p>
      <div className="board-page">
        <article className="board">
          <Gallery key={board.slug} photos={board.photos} name={board.name} layout={board.layout} topicId={board.topicId} />
          <div className="board-side"><BoardInfo board={board} heading="h1" specs={specs} /><div><Button label="Gửi ảnh hoặc báo giá" variant="primary" icon={<Icon icon={SendIcon} />} href={submitPath(board.slug)} /></div></div>
        </article>
        {(intro.lead || intro.parts || videos.length > 0) && (
          <div className="about">
            {(intro.lead || intro.parts) && (
              <article className="intro" aria-label={`Giới thiệu ${board.name}`}>
                <p className="intro-label" id="gioi-thieu"><Icon icon={BookIcon} size="sm" />Giới thiệu</p>
                {intro.lead && <div className="article-text intro-lead" dangerouslySetInnerHTML={{__html: intro.lead}} />}
                {facts.length > 0 && (
                  <dl className="intro-facts">{facts.map(f => <div key={f.kind} className={changeClass(f.change)}><dt><Icon icon={factIcon(f.kind, f.change)} size="sm" />{f.label}</dt><dd>{f.text}</dd></div>)}</dl>
                )}
                {intro.parts && <div className="article-text intro-parts" dangerouslySetInnerHTML={{__html: intro.parts}} />}
              </article>
            )}
            {(intro.toc.length > 0 || videos.length > 0) && (
              <div className="about-side">
                {intro.toc.length > 0 && (
                  <nav className="intro-toc" aria-label="Trên trang này">
                    <p><Icon icon={ListIcon} size="sm" />Trên trang này</p>
                    <ol>{[{id: 'gioi-thieu', text: 'Giới thiệu'}, ...intro.toc].map(t => <li key={t.id}><a href={`#${t.id}`}>{t.text}</a></li>)}</ol>
                  </nav>
                )}
                {videos.length > 0 && <BoardVideos key={board.slug} videos={videos} />}
              </div>
            )}
          </div>
        )}
      </div>
      {priceHistory.length > 1 && <PriceHistory points={priceHistory} />}
      {articles.length > 0 && (
        <section className="history">
          <Titled icon={ArticleIcon}>Bài viết có nhắc tới phím này</Titled>
          <ul className="notes">{articles.map(a => <li key={a.slug}><Link href={articlePath(a.slug)} hasUnderline>{a.title}</Link></li>)}</ul>
        </section>
      )}
      {related.alternatives.length > 0 && <BoardRow icon={KeyboardIcon} title={related.isSamePrice ? `Phím ${layoutLabel[board.layout]} cùng tầm giá` : `Phím ${layoutLabel[board.layout]} khác`} boards={related.alternatives} />}
      {related.sameMaker.length > 0 && <BoardRow icon={FactoryIcon} title="Phím khác cùng maker" boards={related.sameMaker} />}
    </main>
  );
}
