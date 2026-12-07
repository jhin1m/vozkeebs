import {existsSync} from 'node:fs';
import {exportApp} from '../app/lib/export-app.ts';
import {serverBuildFile} from '../app/lib/paths.ts';

if (!existsSync(serverBuildFile)) throw new Error('Chưa build. Chạy: npm run build');
const started = performance.now();
const result = await exportApp(await import(serverBuildFile));
console.log(`Đã xuất ${result.pages} đường dẫn và ${result.images} file ảnh trong ${Math.round(performance.now() - started)} ms: ${result.release}`);
