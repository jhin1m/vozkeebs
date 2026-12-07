import {createRequestHandler, type ServerBuild} from 'react-router';
import {getDb} from '../db/client.ts';
import {exportSite} from './export-site.ts';
import {articleImagesDir, clientDir, imagesDir, siteDir} from './paths.ts';
import {publicArticleImageFiles, publicImageFiles, publicPaths} from './public-paths.ts';

/** Xuất trang công khai từ bản đã build và dữ liệu hiện tại. */
export const exportApp = (build: ServerBuild) => {
  const db = getDb();
  return exportSite({
    handler: createRequestHandler(build, 'production'),
    paths: publicPaths(db),
    images: [{dir: imagesDir, files: publicImageFiles(db)}, {dir: articleImagesDir, files: publicArticleImageFiles(db)}],
    clientDir, siteDir,
    origin: process.env.SITE_URL ?? 'http://localhost:5290',
  });
};
