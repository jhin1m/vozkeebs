import {existsSync} from 'node:fs';
import {createRequestHandler, type ServerBuild} from 'react-router';
import {getDb} from '../app/db/client.ts';
import {exportSite} from '../app/lib/export-site.ts';
import {clientDir, imagesDir, serverBuildFile, siteDir} from '../app/lib/paths.ts';
import {publicImageFiles, publicPaths} from '../app/lib/public-paths.ts';

if (!existsSync(serverBuildFile)) throw new Error('Chưa build. Chạy: npm run build');
const build: ServerBuild = await import(serverBuildFile);
const db = getDb();
const started = performance.now();
const result = await exportSite({
  handler: createRequestHandler(build, 'production'),
  paths: publicPaths(db),
  imageFiles: publicImageFiles(db),
  clientDir, imagesDir, siteDir,
  origin: process.env.PUBLIC_ORIGIN ?? 'http://localhost:5290',
});
console.log(`Đã xuất ${result.pages} đường dẫn và ${result.images} file ảnh trong ${Math.round(performance.now() - started)} ms: ${result.release}`);
