import MarkdownIt, {type Token} from 'markdown-it';
import {IMAGE_BASE} from './image-url.ts';
import {toSlug} from './slug.ts';

// Nơi duy nhất đổi Markdown của bài viết và bài giới thiệu phím thành HTML, dùng cho trang đọc, xem trước và kiểm tra khi lưu.

export type ArticleBlock =
  | {type: 'html'; html: string}
  | {type: 'board'; slug: string}
  | {type: 'photo'; file: string; alt: string; caption: string};

export interface ParsedArticle {
  blocks: ArticleBlock[];
  /** Mục lục, lấy từ các tiêu đề `##`. */
  toc: {id: string; text: string}[];
  /** Lỗi trong cách viết mà người viết cần sửa. HTML vẫn an toàn dù có lỗi. */
  problems: string[];
}

/** Danh sách được phép thay vì danh sách cấm: scheme lạ, `//trang-khac`, ký tự điều khiển và dấu \ đều bị loại. */
export const isSafeLink = (url: string) =>
  !/[\u0000- \u007f-\u009f\\]/.test(url) && /^(https?:\/\/[^/]|mailto:[^/]|\/(?!\/)|#)/i.test(url);

const md = new MarkdownIt({html: false, linkify: false});
md.validateLink = isSafeLink;
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>\n';
md.renderer.rules.table_close = () => '</table></div>\n';
// Ảnh chỉ ra ngoài qua khối `photo`, nơi có tên tác giả và nguồn. Ảnh đặt sai chỗ còn lại mô tả dạng chữ.
md.renderer.rules.image = (tokens, i) => md.utils.escapeHtml(tokens[i]!.content);

/** Một dòng chỉ có `[[slug]]`. */
md.block.ruler.before('fence', 'board', (state, startLine, _endLine, silent) => {
  if (state.level !== 0 || state.sCount[startLine]! - state.blkIndent >= 4) return false;
  const line = state.src.slice(state.bMarks[startLine]! + state.tShift[startLine]!, state.eMarks[startLine]!);
  const slug = /^\[\[([^[\]]+)\]\]\s*$/.exec(line)?.[1]?.trim();
  if (!slug) return false;
  if (silent) return true;
  state.push('board', '', 0).content = slug;
  state.line = startLine + 1;
  return true;
}, {alt: ['paragraph', 'blockquote', 'list']});

const plainText = (tokens: Token[]): string => tokens.map(t => (t.type === 'softbreak' || t.type === 'hardbreak' ? ' ' : t.content)).join('');

const photoIn = (inline: Token): ArticleBlock | null => {
  const [image, ...rest] = (inline.children ?? []).filter(t => t.type !== 'text' || t.content.trim());
  if (image?.type !== 'image' || rest.length) return null;
  const src = String(image.attrGet('src'));
  return {type: 'photo', file: src.startsWith(`${IMAGE_BASE}/`) ? src.slice(IMAGE_BASE.length + 1) : src, alt: image.content.trim(), caption: String(image.attrGet('title') ?? '')};
};

const problemsIn = (inline: Token): string[] => {
  const children = inline.children ?? [];
  const text = children.filter(t => t.type === 'text').map(t => t.content).join('\n');
  return [
    ...(children.some(t => t.type === 'image') ? ['Mỗi ảnh phải đứng riêng một đoạn, cách chữ một dòng trống.'] : []),
    ...[...text.matchAll(/\[\[[^\]]*\]\]/g)].map(([code]) => `${code} phải đứng riêng một dòng, không nằm trong câu hay danh sách.`),
    ...[...text.matchAll(/\]\(([^)]*)\)?/g)].map(([, url]) => `Link "${url}" không dùng được. Link phải bắt đầu bằng https://, http://, mailto: hoặc /.`),
  ];
};

export const parseArticle = (body: string): ParsedArticle => {
  const env = {};
  const tokens = md.parse(body, env);
  const blocks: ArticleBlock[] = [];
  const toc: ParsedArticle['toc'] = [];
  const problems: string[] = [];
  const ids = new Set<string>();
  let pending: Token[] = [];
  const flush = () => {
    if (pending.length) blocks.push({type: 'html', html: md.renderer.render(pending, md.options, env)});
    pending = [];
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const next = tokens[i + 1];
    if (token.type === 'board') {
      flush();
      blocks.push({type: 'board', slug: token.content});
      continue;
    }
    if (token.type === 'paragraph_open' && token.level === 0) {
      const photo = photoIn(next!);
      if (photo) {
        flush();
        blocks.push(photo);
        i += 2;
        continue;
      }
    }
    // Trang đã có h1 là tên bài.
    if (token.tag === 'h1') token.tag = 'h2';
    if (token.type === 'heading_open' && token.level === 0) {
      const text = plainText(next!.children ?? []).trim();
      const base = toSlug(text) || 'muc';
      let id = base;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      ids.add(id);
      token.attrSet('id', id);
      if (token.tag === 'h2' && text) toc.push({id, text});
    }
    if (token.type === 'inline') problems.push(...problemsIn(token));
    pending.push(token);
  }
  flush();
  return {blocks, toc, problems: [...new Set(problems)]};
};

/** Bài giới thiệu ở trang phím chỉ có chữ: ảnh và phím liên quan đã có chỗ riêng trên trang. */
export const introHtml = (body: string) => parseArticle(body).blocks.flatMap(b => (b.type === 'html' ? [b.html] : [])).join('');
export const introProblems = (body: string) => {
  const {blocks, problems} = parseArticle(body);
  return [...problems, ...(blocks.some(b => b.type !== 'html') ? ['Bài giới thiệu không dùng được ảnh và [[thẻ phím]].'] : [])];
};
/** Các link trang ngoài trong bài, để người duyệt mở từng nguồn. */
export const linksIn = (body: string) => [...new Set(md.parse(body, {})
  .flatMap(token => token.children ?? []).filter(t => t.type === 'link_open').map(t => String(t.attrGet('href'))).filter(href => /^https?:/i.test(href)))];

export const boardSlugsIn = ({blocks}: Pick<ParsedArticle, 'blocks'>) => blocks.flatMap(b => (b.type === 'board' ? [b.slug] : []));
