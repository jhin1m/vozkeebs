import {getDb} from '../db/client';
import {publicPagePaths} from '../lib/public-paths';
import {siteUrl} from '../lib/seo';

const escapeXml = (text: string) => text.replace(/[<>&'"]/g, c => `&#${c.charCodeAt(0)};`);

export const loader = () => new Response(
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    publicPagePaths(getDb()).map(path => `<url><loc>${escapeXml(siteUrl(path))}</loc></url>`).join('\n')}\n</urlset>\n`,
  {headers: {'Content-Type': 'application/xml; charset=utf-8'}},
);
