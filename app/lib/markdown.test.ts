import {expect, test} from 'vitest';
import {introHtml, isSafeLink, parseArticle, renderIntro} from './markdown.ts';

const htmlOf = (body: string) => parseArticle(body).blocks.map(b => (b.type === 'html' ? b.html : '')).join('');

test('HTML thô hiện thành chữ, không thành thẻ', () => {
  const html = htmlOf('<script>alert(1)</script>\n\nChữ <img src=x onerror=alert(1)> và <b onclick=x>đậm</b>\n\n<!-- x -->\n\n- <svg onload=alert(1)>\n\n> <iframe src="https://x.test"></iframe>\n\n|a|\n|-|\n|<style>*{}</style>|');
  expect(html).not.toMatch(/<(script|img|b|svg|iframe|style|!--)\b/i);
  expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
});

const BAD = [
  'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:x', 'data:text/html,<script>', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AAAA', 'file:///etc/passwd', 'blob:https://x.test/1',
  '\u0001javascript:alert(1)', 'java\tscript:alert(1)', '&#106;avascript:alert(1)', '&#x6A;avascript&colon;alert(1)', 'javascript&#58;alert(1)', 'java&Tab;script:alert(1)', 'java&NewLine;script:alert(1)', '&#1;javascript:alert(1)', 'java\\script:alert(1)', 'javascript\\:alert(1)',
  '%6Aavascript:alert(1)', '//x.test/a', '///x.test', '/\\x.test', '\\\\x.test', 'https:x.test', 'http:///x', 'ftp://x.test', 'tel:113', 'phim/60-unikorn', '?a=1', '',
];

/** Trình duyệt bỏ tab, xuống dòng và ký tự điều khiển ở đầu URL, nên hỏi chính bộ đọc URL xem link đi đâu. */
const targets = (html: string) => [...html.matchAll(/\s(?:href|src|srcset|action|formaction|xlink:href)="([^"]*)"/gi)]
  .map(([, url]) => new URL(url!.replaceAll('&amp;', '&'), 'https://vozkeebs.test/bai-viet/a'));

test('link và ảnh chỉ đi tới http, https, mailto và trang trong web', () => {
  for (const url of BAD) {
    for (const body of [`[x](${url})`, `[x](<${url}>)`, `<${url}>`, `![x](${url})`, `chữ ![x](<${url}>) chữ`, `[x][a]\n\n[a]: ${url}`, `[x][a]\n\n[a]: <${url}>`, `![x][a]\n\n[a]: ${url}`, `[![x](${url})](${url})`, `# [x](${url})`]) {
      const html = htmlOf(body);
      expect(html, body).not.toContain('<img');
      for (const target of targets(html)) {
        expect(['https:', 'http:', 'mailto:'], `${body} ra ${target}`).toContain(target.protocol);
        expect(target.host === 'vozkeebs.test' || target.protocol === 'mailto:', `${body} ra ${target}`).toBe(true);
      }
    }
  }
  for (const url of BAD) expect(isSafeLink(url), url).toBe(false);
  for (const url of ['https://geekhack.org/index.php?topic=1.0', 'HTTP://x.test', 'mailto:a@x.test', '/phim/60-unikorn', '/', '#plate']) {
    expect(isSafeLink(url), url).toBe(true);
    expect(htmlOf(`[x](${url})`)).toContain('<a href=');
  }
});

test('thuộc tính của link không thoát ra ngoài được', () => {
  const html = htmlOf('[x](https://x.test/"onmouseover="alert(1) "a\\" onclick=\\"alert(1)")\n\n[y](https://x.test/%22onclick=1)\n\n[z](https://x.test "\\" onclick=\\"alert(1)")\n\n```js" onclick="alert(1)\nx\n```');
  expect(html).not.toMatch(/<[^>]*"\s*on\w+="/i);
});

test('ảnh đứng riêng thành khối ảnh, ảnh giữa câu bị báo lỗi', () => {
  expect(parseArticle('![Mặt sau](/anh/abc-lg.webp "Bản R2")').blocks).toEqual([{type: 'photo', file: 'abc-lg.webp', alt: 'Mặt sau', caption: 'Bản R2'}]);
  expect(parseArticle('Chữ ![a](/anh/abc-lg.webp)').problems).toEqual([expect.stringContaining('đứng riêng')]);
  expect(parseArticle('![a](javascript:x)').blocks).toMatchObject([{type: 'html'}]);
});

test('[[slug]] trên dòng riêng thành thẻ phím, kể cả khi dính vào đoạn văn', () => {
  expect(parseArticle('Trước\n[[60-unikorn]]\n[[tkl-jane]]\nSau').blocks).toEqual([
    {type: 'html', html: '<p>Trước</p>\n'}, {type: 'board', slug: '60-unikorn'}, {type: 'board', slug: 'tkl-jane'}, {type: 'html', html: '<p>Sau</p>\n'}]);
  for (const body of ['Chiếc [[60-unikorn]] này', '- [[60-unikorn]]', '> [[60-unikorn]]']) {
    const {blocks, problems} = parseArticle(body);
    expect(blocks.map(b => b.type), body).toEqual(['html']);
    expect(problems, body).toEqual([expect.stringContaining('[[60-unikorn]] phải đứng riêng')]);
  }
  expect(parseArticle('`[[a]]`\n\n```\n[[b]]\n```')).toMatchObject({blocks: [{type: 'html'}], problems: []});
});

test('mục lục lấy từ đề mục cấp hai, id không dấu và không trùng', () => {
  const {toc, blocks} = parseArticle('# Đề mục lớn\n\n## Chọn `PC` & *nhôm*\n\n### Nhỏ\n\n## Nhỏ\n\n## !!!');
  expect(toc).toEqual([{id: 'de-muc-lon', text: 'Đề mục lớn'}, {id: 'chon-pc-nhom', text: 'Chọn PC & nhôm'}, {id: 'nho-2', text: 'Nhỏ'}, {id: 'muc', text: '!!!'}]);
  expect(blocks).toMatchObject([{html: expect.stringContaining('<h3 id="nho">')}]);
  expect(htmlOf('# a')).not.toContain('<h1');
});

test('link sai báo rõ để người viết sửa', () => {
  expect(parseArticle('[x](javascript:alert)').problems).toEqual([expect.stringContaining('"javascript:alert" không dùng được')]);
  expect(parseArticle('[x](https://x.test)').problems).toEqual([]);
});

test('bài giới thiệu: link ngoài thành số nguồn, trùng link thì trùng số, link trong web giữ nguyên', () => {
  const {lead, parts, toc} = renderIntro('Mở GB [12/2018](https://a.test/1), xem [trang](/phim/x).\n\n## Có gì đặc biệt\n\nVòng [cao su](https://a.test/1) và [plate](https://b.test/p?q=1).');
  expect(lead).toContain('12/2018<sup class="src"><a href="https://a.test/1" aria-label="Nguồn 1">1</a></sup>');
  expect(lead).toContain('<a href="/phim/x">trang</a>');
  expect(parts).toContain('cao su<sup class="src"><a href="https://a.test/1" aria-label="Nguồn 1">1</a></sup>');
  expect(parts).toContain('aria-label="Nguồn 2"');
  expect(parts).toContain('<section class="intro-sources"><h2 id="nguon">Nguồn</h2><ol><li><a href="https://a.test/1">a.test</a><span>/1</span></li><li><a href="https://b.test/p?q=1">b.test</a><span>/p?q=1</span></li></ol>');
  expect(toc).toEqual([{id: 'co-gi-dac-biet', text: 'Có gì đặc biệt'}, {id: 'nguon', text: 'Nguồn (2)'}]);
});

test('bài giới thiệu: các đợt dạng **nhãn:** thành dòng thời gian, mục "Hợp với ai" thành ô kết luận', () => {
  const {parts} = renderIntro('## Các đợt khác nhau ra sao\n\n- **R1 (2019):** weight đồng thau.\n- **R2**: nhôm.\n\nGhi chú.\n\n## Hợp với ai\n\nHợp nếu bạn thích.');
  expect(parts).toContain('<section class="intro-part intro-rounds"><h2 id="cac-dot-khac-nhau-ra-sao"><span class="intro-no" aria-hidden="true">01</span>');
  expect(parts).toContain('<ol class="rounds"><li><div><h3>R1 (2019)</h3><p>Weight đồng thau.</p></div></li><li><div><h3>R2</h3><p>Nhôm.</p></div></li></ol>');
  expect(parts).toContain('<p>Ghi chú.</p>');
  expect(parts).toContain('<section class="intro-part intro-verdict">');
});

test('bài giới thiệu: danh sách không đúng dạng giữ nguyên, mục "Nguồn" viết tay không trùng id', () => {
  const {parts} = renderIntro('## Các đợt khác nhau ra sao\n\n- **R1:** a\n- R2 không đậm\n\n## Nguồn\n\n[x](https://a.test)');
  expect(parts).not.toContain('class="rounds"');
  expect(parts).toContain('<li><strong>R1:</strong> a</li>');
  expect(parts).toContain('<h2 id="nguon-2">');
  expect(introHtml('Chỉ có mở bài.')).toBe('<div class="intro-lead"><p>Chỉ có mở bài.</p>\n</div>');
});

