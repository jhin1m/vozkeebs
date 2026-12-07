import {createRequestHandler} from '@react-router/express';
import express from 'express';
import {createServer} from 'node:http';
import type {ServerBuild} from 'react-router';
import {getDb} from './app/db/client.ts';
import {assertSafeEnv} from './app/lib/access.ts';
import {startCleanUp} from './app/lib/clean-up.ts';
import {withSocketAddress} from './app/lib/client-address.ts';
import {exportApp} from './app/lib/export-app.ts';
import {createExportScheduler, requestExport, setExportScheduler} from './app/lib/export-scheduler.ts';
import {IMAGE_BASE} from './app/lib/image-url.ts';
import {startOutboxImport} from './app/lib/import-outbox.ts';
import {articleImagesDir, clientDir, imagesDir, serverBuildFile} from './app/lib/paths.ts';
import {publicArticleImageFiles, publicImageFiles} from './app/lib/public-paths.ts';

assertSafeEnv();
const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 5290);
const host = process.env.HOST ?? '127.0.0.1';

const getLoadContext = (request: express.Request) => withSocketAddress(request.socket.remoteAddress);

const app = express();
const server = createServer(app);
app.disable('x-powered-by');
// Hỏi database thay vì phục vụ cả thư mục: ảnh của phím đã ẩn và ảnh đã gỡ vẫn nằm trên đĩa để còn khôi phục.
app.use(IMAGE_BASE, (request, response) => {
  const file = request.path.slice(1);
  if (publicImageFiles(getDb()).includes(file)) response.sendFile(file, {root: imagesDir, immutable: true, maxAge: '1y'});
  else if (publicArticleImageFiles(getDb()).includes(file)) response.sendFile(file, {root: articleImagesDir, maxAge: '1h'});
  else response.sendStatus(404);
});

if (isProduction) {
  app.use('/assets', express.static(`${clientDir}/assets`, {immutable: true, maxAge: '1y'}));
  app.use(express.static(clientDir, {maxAge: '1h', redirect: false}));
  const build: ServerBuild = await import(serverBuildFile);
  // Cloudflare nhận https rồi chuyển vào bằng http, nên React Router tưởng form của chính trang này đến từ nơi khác.
  const publicHost = process.env.SITE_URL && new URL(process.env.SITE_URL).host;
  app.use(createRequestHandler({getLoadContext, build: {...build, allowedActionOrigins: [...(build.allowedActionOrigins || []), ...(publicHost ? [publicHost] : [])]}}));
  setExportScheduler(createExportScheduler(() => exportApp(build)));
  // Bản build mới, hoặc thay đổi chưa kịp xuất trước khi app tắt.
  requestExport();
} else {
  const vite = await import('vite');
  // HMR dùng chung cổng với app, không mở thêm cổng riêng.
  const dev = await vite.createServer({server: {middlewareMode: true, hmr: {server}}});
  app.use(dev.middlewares);
  app.use(createRequestHandler({getLoadContext, build: () => dev.ssrLoadModule('virtual:react-router/server-build') as Promise<ServerBuild>}));
}

startCleanUp();
server.on('error', error => { throw error; });
server.listen(port, host, () => {
  console.log(`vozkeebs: http://localhost:${port}`);
  startOutboxImport();
});
