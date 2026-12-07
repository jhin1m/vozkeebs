import express from 'express';
import {extname, join} from 'node:path';
import {IMAGE_BASE} from '../app/lib/image-url.ts';
import {NOT_FOUND_PATH} from '../app/lib/links.ts';
import {siteDir} from '../app/lib/paths.ts';

// Chỉ đọc file trong site/, để thử bản tĩnh khi app đã tắt. Server thật cần giữ đúng ba điều:
// cache dài cho file có mã băm, `/ic-gb` mở ic-gb.html dù có cả thư mục ic-gb/, và đường dẫn lạ trả 404.html.
const port = Number(process.env.SITE_PORT ?? 5291);
const server = express();
for (const base of [IMAGE_BASE, '/assets']) server.use(base, express.static(join(siteDir, base), {immutable: true, maxAge: '1y', index: false, redirect: false}));
server
  .use((request, _response, next) => {
    if (request.path !== '/' && !extname(request.path)) request.url = `${request.path}.html`;
    next();
  })
  .use(express.static(siteDir, {redirect: false}))
  .use((_request, response) => { response.status(404).sendFile(join(siteDir, NOT_FOUND_PATH)); })
  .listen(port, '127.0.0.1', error => {
    if (error) throw error;
    console.log(`Bản tĩnh: http://localhost:${port}`);
  });
