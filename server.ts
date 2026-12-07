import {createRequestHandler} from '@react-router/express';
import express from 'express';
import {createServer} from 'node:http';
import type {ServerBuild} from 'react-router';
import {IMAGE_BASE} from './app/lib/image-url.ts';
import {clientDir, imagesDir, serverBuildFile} from './app/lib/paths.ts';

const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT ?? 5290);
const host = process.env.HOST ?? '127.0.0.1';

const app = express();
const server = createServer(app);
app.disable('x-powered-by');
app.use(IMAGE_BASE, express.static(imagesDir, {immutable: true, maxAge: '1y', index: false, redirect: false}), (_request, response) => { response.sendStatus(404); });

if (isProduction) {
  app.use('/assets', express.static(`${clientDir}/assets`, {immutable: true, maxAge: '1y'}));
  app.use(express.static(clientDir, {maxAge: '1h', redirect: false}));
  app.use(createRequestHandler({build: await import(serverBuildFile) as ServerBuild}));
} else {
  const vite = await import('vite');
  // HMR dùng chung cổng với app, không mở thêm cổng riêng.
  const dev = await vite.createServer({server: {middlewareMode: true, hmr: {server}}});
  app.use(dev.middlewares);
  app.use(createRequestHandler({build: () => dev.ssrLoadModule('virtual:react-router/server-build') as Promise<ServerBuild>}));
}

server.on('error', error => { throw error; });
server.listen(port, host, () => console.log(`vozkeebs: http://localhost:${port}`));
