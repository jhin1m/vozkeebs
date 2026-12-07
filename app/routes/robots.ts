import {siteUrl} from '../lib/seo';

export const loader = () => new Response(
  `User-agent: *\nDisallow: /admin\n\nSitemap: ${siteUrl('/sitemap.xml')}\n`,
  {headers: {'Content-Type': 'text/plain; charset=utf-8'}},
);
