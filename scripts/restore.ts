import {resolve} from 'node:path';
import {describeMissing, restoreBackup} from '../app/lib/backup.ts';
import {dataDir} from '../app/lib/paths.ts';

const source = process.argv[2];
if (!source) throw new Error('Thiếu bản sao lưu. Chạy: npm run restore -- <thư mục sao lưu hoặc file .sqlite>');
const {boards, pricePoints, aside, missing} = restoreBackup(resolve(source), dataDir);
console.log(`Đã khôi phục ${boards} phím, ${pricePoints} mốc giá vào ${dataDir}.`);
if (aside) console.log(`Dữ liệu trước đó nằm ở ${aside}. Xem lại web ổn rồi thì xoá được.`);
if (missing.length) {
  console.error(describeMissing(missing));
  process.exitCode = 1;
}
