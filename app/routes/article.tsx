import {Link} from '@astryxdesign/core/Link';
import {data} from 'react-router';
import {ArticleView} from '../components/article';
import {findArticle} from '../db/articles';
import {getDb} from '../db/client';
import {dayMonthYear} from '../lib/date-text';
import {articlePath} from '../lib/links';
import {vietnamToday} from '../lib/project-state';
import {drawingForShare, photoForShare, seoTags, siteUrl} from '../lib/seo';
import type {Route} from './+types/article';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);

export const loader = ({params}: Route.LoaderArgs) => {
  const article = findArticle(getDb(), params.slug);
  if (!article) throw data(null, {status: 404});
  const {slug, publishedAt, cover, ...content} = article;
  return {
    article: {...content, date: dayMonthYear(vietnamToday(new Date(publishedAt)))},
    seo: {title: content.title, description: content.summary, url: siteUrl(articlePath(slug)), image: cover ? photoForShare(cover) : drawingForShare(), publishedAt},
  };
};

export default function ArticlePage({loaderData: {article}}: Route.ComponentProps) {
  return (
    <main className="wide">
      <div className="article-page">
        <p className="back"><Link href="/bai-viet">Tất cả bài viết</Link></p>
        <ArticleView article={article} />
      </div>
    </main>
  );
}
