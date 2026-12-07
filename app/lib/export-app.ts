import {createRequestHandler, type ServerBuild} from 'react-router';
import {getDb} from '../db/client.ts';
import {exportSite} from './export-site.ts';
import {clientDir, imagesDir, siteDir} from './paths.ts';
import {publicImageFiles, publicPaths} from './public-paths.ts';

/** Xuất trang công khai từ bản đã build và dữ liệu hiện tại. */
export const exportApp = (build: ServerBuild) => {
  const db = getDb();
  return exportSite({
    handler: createRequestHandler(build, 'production'),
    paths: publicPaths(db),
    imageFiles: publicImageFiles(db),
    clientDir, imagesDir, siteDir,
    origin: process.env.PUBLIC_ORIGIN ?? 'http://localhost:5290',
  });
};
