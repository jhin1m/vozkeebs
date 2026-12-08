import {Button} from '@astryxdesign/core/Button';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Link} from 'react-router';
import '../components/article.css';
import {ExplodedBoard} from '../components/decor';
import {Cover} from '../components/photo';
import {Signals} from '../components/signals';
import {listArticles} from '../db/articles';
import {getDb} from '../db/client';
import {dayMonthYear} from '../lib/date-text';
import {articlePath} from '../lib/links';
import {vietnamToday} from '../lib/project-state';
import {drawingForShare, photoForShare, seoTags, siteUrl} from '../lib/seo';
import type {Route} from './+types/articles';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);

export const loader = () => {
  const articles = listArticles(getDb());
  const cover = articles.find(a => a.cover)?.cover;
  return {
    articles: articles.map(a => ({slug: a.slug, title: a.title, summary: a.summary, author: a.author, date: dayMonthYear(vietnamToday(new Date(a.publishedAt))), cover: a.cover?.smallFile ?? null})),
    seo: {
      title: 'Bài viết', description: 'Bài viết tiếng Việt về phím cơ custom: mounting, plate, layout và cách tham gia group buy.',
      url: siteUrl('/bai-viet'), image: cover ? photoForShare(cover) : drawingForShare(),
    },
  };
};

export default function Articles({loaderData: {articles}}: Route.ComponentProps) {
  return (
    <main className="wide">
      <section className="band deck">
        <Signals />
        <div className="deck-text"><h1>Bài viết</h1></div>
        <ExplodedBoard />
      </section>
      {articles.length === 0 && (
        <EmptyState title="Chưa có bài nào" description="Bài đầu tiên đang được viết. Trong lúc chờ, bạn xem phím và giá trước nhé."
          actions={<><Button label="Xem phím" href="/" variant="primary" /><Button label="Xem bảng giá" href="/bang-gia" /></>} />
      )}
      <div className="posts">{articles.map(a => (
        <article key={a.slug} className="post">
          <Cover file={a.cover} alt="" layout="TKL" />
          <div>
            <h2><Link viewTransition to={articlePath(a.slug)}>{a.title}</Link></h2>
            <p>{a.summary}</p>
            <p className="article-meta">{a.author}, {a.date}</p>
          </div>
        </article>))}</div>
    </main>
  );
}
