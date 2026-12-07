import {createReadableStreamFromReadable} from '@react-router/node';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';
import {join} from 'node:path';
import {articleImagesDir, imagesDir, pendingImagesDir} from '../../lib/paths';
import type {Route} from './+types/image';

const sizeOf = (path: string) => stat(path).then(s => s.size, () => null);

/** Ảnh chờ duyệt và ảnh của bài nháp không có URL công khai nào, chỉ xem được qua đây. */
export const loader = async ({params}: Route.LoaderArgs) => {
  // Chỉ nhận đúng dạng tên do storeImage đặt, nên không đi ra khỏi các thư mục ảnh được.
  if (/^[0-9a-f]{20}-(lg|sm)\.webp$/.test(params.file)) {
    for (const dir of [pendingImagesDir, articleImagesDir, imagesDir]) {
      const path = join(dir, params.file);
      const size = await sizeOf(path);
      if (size === null) continue;
      return new Response(createReadableStreamFromReadable(createReadStream(path)), {
        headers: {'Content-Type': 'image/webp', 'Content-Length': String(size), 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff'},
      });
    }
  }
  return new Response('Không có ảnh này', {status: 404});
};
