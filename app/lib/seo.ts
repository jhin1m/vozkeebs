import type {MetaDescriptor} from 'react-router';
import {imageUrl} from './image-url.ts';
import {type Layout, layoutShareImageUrl} from './layouts.ts';

/** Link trong sitemap và thẻ chia sẻ phải là URL đầy đủ. Chỉ gọi ở server. */
export const siteUrl = (path: string) => new URL(path, process.env.SITE_URL || 'http://localhost:5290').href;

export interface SeoImage { url: string; width: number; height: number }
export interface Seo {
  title: string; description: string; url: string; image: SeoImage;
  /** Chỉ có ở bài viết: thời điểm đăng, ISO 8601. */
  publishedAt?: string;
}

export const photoForShare = (image: {largeFile: string; width: number; height: number}): SeoImage =>
  ({url: siteUrl(imageUrl(image.largeFile)), width: image.width, height: image.height});
/** Mạng xã hội không đọc SVG, nên trang không có ảnh dùng hình layout bản PNG. */
export const drawingForShare = (layout: Layout = '65'): SeoImage => ({url: siteUrl(layoutShareImageUrl(layout)), width: 1200, height: 630});

export const seoTags = (seo: Seo | undefined): MetaDescriptor[] => {
  if (!seo) return [{title: 'vozkeebs'}];
  const {title, description, url, image, publishedAt} = seo;
  return [
    {title: title === 'vozkeebs' ? title : `${title} | vozkeebs`},
    {name: 'description', content: description},
    {tagName: 'link', rel: 'canonical', href: url},
    {property: 'og:site_name', content: 'vozkeebs'},
    {property: 'og:locale', content: 'vi_VN'},
    {property: 'og:type', content: publishedAt ? 'article' : 'website'},
    ...(publishedAt ? [{property: 'article:published_time', content: publishedAt}] : []),
    {property: 'og:title', content: title},
    {property: 'og:description', content: description},
    {property: 'og:url', content: url},
    {property: 'og:image', content: image.url},
    {property: 'og:image:width', content: String(image.width)},
    {property: 'og:image:height', content: String(image.height)},
    {name: 'twitter:card', content: 'summary_large_image'},
  ];
};
