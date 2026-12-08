import {resolve} from 'node:path';
import {getDb} from '../app/db/client.ts';
import {queueProfiles} from '../app/lib/import-profiles.ts';

const {added, skipped} = queueProfiles(getDb(), resolve('content/phim'));
console.log(`Đưa vào hàng chờ ${added.length} phím${added.length ? `: ${added.join(', ')}` : ''}. Bỏ qua ${skipped.length} phím đã hỏi trước đó.`);
