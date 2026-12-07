import {resolve} from 'node:path';
import {getDb} from '../app/db/client.ts';
import {importArticles} from '../app/lib/import-articles.ts';

const {added, skipped} = importArticles(getDb(), resolve('content'));
console.log(`Đã thêm ${added.length} bài nháp${added.length ? `: ${added.join(', ')}` : ''}. Bỏ qua ${skipped.length} bài đã có.`);
