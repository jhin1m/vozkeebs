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

const uniqueId = (ids: Set<string>, text: string) => {
  const base = toSlug(text) || 'muc';
  let id = base;
  for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
  ids.add(id);
  return id;
};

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
      const id = uniqueId(ids, text);
      token.attrSet('id', id);
      if (token.tag === 'h2' && text) toc.push({id, text});
    }
    if (token.type === 'inline') problems.push(...problemsIn(token));
    pending.push(token);
  }
  flush();
  return {blocks, toc, problems: [...new Set(problems)]};
};

export interface IntroView {
  /** Phần trước tiêu đề `##` đầu tiên. */
  lead: string;
  /** Các mục `##`, rồi danh sách nguồn. */
  parts: string;
  /** Mục lục: các mục `##` và danh sách nguồn. */
  toc: {id: string; text: string}[];
}

const ROUNDS_HEADING = 'Các đợt khác nhau ra sao';
const VERDICT_HEADING = 'Hợp với ai';
const SOURCES_ID = 'nguon';

/** Link ra trang ngoài thành số nguồn nhỏ sau chữ, để đoạn văn không bị gạch chân khắp nơi. Link trong web giữ nguyên. */
const markSources = (children: Token[], sources: string[]) => {
  let open: Token | null = null;
  for (const token of children) {
    if (token.type === 'link_open' && /^https?:/i.test(String(token.attrGet('href')))) {
      open = token;
      token.type = 'text';
      token.content = '';
    } else if (token.type === 'link_close' && open) {
      const url = String(open.attrGet('href'));
      if (!sources.includes(url)) sources.push(url);
      const n = sources.indexOf(url) + 1;
      token.type = 'html_inline';
      token.content = `<sup class="src"><a href="${md.utils.escapeHtml(url)}" aria-label="Nguồn ${n}">${n}</a></sup>`;
      open = null;
    }
  }
};

/** `- **R1:** chữ`: mỗi mục là một đoạn bắt đầu bằng chữ đậm. Trả về nhãn và phần chữ còn lại của từng mục, hoặc null nếu danh sách không theo dạng đó. */
const roundsIn = (tokens: Token[]) => {
  const items: {label: string; rest: Token[]}[] = [];
  for (let i = 1; i < tokens.length - 1; i++) {
    if (tokens[i]!.type !== 'list_item_open') continue;
    const [open, inline, close, end] = tokens.slice(i + 1, i + 5);
    // markdown-it để một đoạn chữ rỗng trước chữ đậm đầu dòng.
    const [strong, label, strongEnd, ...rest] = (inline?.children ?? []).filter((t, j) => j > 0 || t.type !== 'text' || t.content);
    if (open?.type !== 'paragraph_open' || close?.type !== 'paragraph_close' || end?.type !== 'list_item_close'
      || strong?.type !== 'strong_open' || label?.type !== 'text' || strongEnd?.type !== 'strong_close') return null;
    items.push({label: label.content.trim().replace(/:$/, ''), rest});
    i += 4;
  }
  if (!items.length) return null;
  // Bỏ dấu hai chấm nằm ngoài chữ đậm, và viết hoa chữ đầu vì phần chữ giờ đứng riêng một đoạn.
  for (const {rest: [first]} of items) {
    if (first?.type === 'text') first.content = first.content.replace(/^\s*:?\s*/, '').replace(/^\p{Ll}/u, c => c.toUpperCase());
  }
  return items;
};

const readableUrl = (text: string) => {
  try {
    return decodeURI(text);
  } catch {
    return text;
  }
};

/** Bài giới thiệu ở trang phím: mỗi mục `##` một khối, các đợt thành dòng thời gian, mục "Hợp với ai" thành ô kết luận, nguồn gom xuống cuối. Ảnh và `[[slug]]` không dùng ở đây. */
export const renderIntro = (body: string): IntroView => {
  const env = {};
  const tokens = md.parse(body, env).filter(t => t.type !== 'board');
  const sources: string[] = [];
  for (const token of tokens) if (token.type === 'inline' && token.children) markSources(token.children, sources);

  const ids = new Set([SOURCES_ID]);
  const toc: IntroView['toc'] = [];
  const render = (part: Token[]) => md.renderer.render(part, md.options, env);
  const inline = (part: Token[]) => md.renderer.renderInline(part, md.options, env);
  let lead: Token[] = [];
  const sections: {title: string; id: string; heading: Token; body: Token[]}[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.type === 'heading_open' && token.level === 0 && (token.tag === 'h1' || token.tag === 'h2')) {
      const heading = tokens[i + 1]!;
      const title = plainText(heading.children ?? []).trim();
      const id = uniqueId(ids, title);
      toc.push({id, text: title});
      sections.push({title, id, heading, body: []});
      i += 2;
      continue;
    }
    if (token.type === 'heading_open' && token.tag === 'h1') token.tag = 'h2';
    if (token.type === 'heading_close' && token.tag === 'h1') token.tag = 'h2';
    (sections.at(-1)?.body ?? lead).push(token);
  }

  const parts = sections.map(({title, id, heading, body: part}, index) => {
    let html = '';
    let isRounds = false;
    let start = 0;
    for (let i = 0; i < part.length; i++) {
      if (title !== ROUNDS_HEADING || part[i]!.type !== 'bullet_list_open' || part[i]!.level !== 0) continue;
      const end = part.findIndex((t, j) => j > i && t.type === 'bullet_list_close' && t.level === 0);
      const items = roundsIn(part.slice(i, end + 1));
      if (!items) continue;
      isRounds = true;
      html += render(part.slice(start, i));
      html += `<ol class="rounds">${items.map(({label, rest}) => `<li><div><h3>${md.utils.escapeHtml(label)}</h3><p>${inline(rest)}</p></div></li>`).join('')}</ol>\n`;
      start = end + 1;
      i = end;
    }
    html += render(part.slice(start));
    const kind = title === VERDICT_HEADING ? ' intro-verdict' : isRounds ? ' intro-rounds' : '';
    const no = String(index + 1).padStart(2, '0');
    return `<section class="intro-part${kind}"><h2 id="${id}"><span class="intro-no" aria-hidden="true">${no}</span>${inline(heading.children ?? [])}</h2><div class="intro-body">${html}</div></section>`;
  });

  if (sources.length) {
    toc.push({id: SOURCES_ID, text: `Nguồn (${sources.length})`});
    parts.push(`<section class="intro-sources"><h2 id="${SOURCES_ID}">Nguồn</h2><ol>${sources.map(url => {
      const {host, pathname, search} = new URL(url);
      const rest = `${pathname === '/' ? '' : pathname}${search}`;
      return `<li><a href="${md.utils.escapeHtml(url)}">${md.utils.escapeHtml(host.replace(/^www\./, ''))}</a>${rest ? `<span>${md.utils.escapeHtml(readableUrl(rest))}</span>` : ''}</li>`;
    }).join('')}</ol></section>`);
  }
  return {lead: render(lead), parts: parts.join('\n'), toc};
};

/** Bài giới thiệu như trên trang phím, dùng cho phần xem trước trong quản trị. */
export const introHtml = (body: string) => {
  const {lead, parts} = renderIntro(body);
  return `${lead && `<div class="intro-lead">${lead}</div>`}${parts}`;
};
export const introProblems = (body: string) => {
  const {blocks, problems} = parseArticle(body);
  return [...problems, ...(blocks.some(b => b.type !== 'html') ? ['Bài giới thiệu không dùng được ảnh và [[thẻ phím]].'] : [])];
};
/** Các link trang ngoài trong bài, để người duyệt mở từng nguồn. */
export const linksIn = (body: string) => [...new Set(md.parse(body, {})
  .flatMap(token => token.children ?? []).filter(t => t.type === 'link_open').map(t => String(t.attrGet('href'))).filter(href => /^https?:/i.test(href)))];

export const boardSlugsIn = ({blocks}: Pick<ParsedArticle, 'blocks'>) => blocks.flatMap(b => (b.type === 'board' ? [b.slug] : []));
