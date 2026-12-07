import {backUp, describeMissing} from '../app/lib/backup.ts';
import {backupDir, dataDir} from '../app/lib/paths.ts';

const {path, boards, pricePoints, missing} = backUp(dataDir, backupDir);
console.log(`Đã sao lưu ${boards} phím, ${pricePoints} mốc giá: ${path}`);
if (missing.length) {
  console.error(`${describeMissing(missing)}. Bản này vẫn được giữ, nhưng không xoá bản cũ nào.`);
  process.exitCode = 1;
}
