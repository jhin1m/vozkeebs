import express from 'express';
import {siteDir} from '../app/lib/paths.ts';

// Chỉ đọc file trong site/, để thử bản tĩnh khi app đã tắt.
const port = Number(process.env.SITE_PORT ?? 5291);
express()
  .use(express.static(siteDir, {extensions: ['html'], redirect: false}))
  .listen(port, '127.0.0.1', error => {
    if (error) throw error;
    console.log(`Bản tĩnh: http://localhost:${port}`);
  });
