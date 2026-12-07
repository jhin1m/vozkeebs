import {getDb} from '../app/db/client.ts';
import {importOutbox} from '../app/lib/import-outbox.ts';

const {added, unchanged, failed, postponed} = await importOutbox(getDb());
console.log(`Đưa vào hàng chờ: ${added} mục. Không có gì mới: ${unchanged}. Lỗi: ${failed}. Để lần sau: ${postponed}.`);
if (failed || postponed) process.exitCode = 1;
