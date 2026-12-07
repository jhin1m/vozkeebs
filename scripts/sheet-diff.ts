import {readFile} from 'node:fs/promises';
import {getDb} from '../app/db/client.ts';
import {queueSheetChanges} from '../app/lib/import-sheet.ts';
import {readSheet} from '../app/lib/sheet.ts';

const file = process.argv[2];
if (!file) {
  console.error('Cách dùng: uv run scripts/parse-sheet.py endgame.xlsx sheet.json && npm run sheet:diff -- sheet.json');
  process.exit(1);
}
const r = queueSheetChanges(getDb(), readSheet(JSON.parse(await readFile(file, 'utf8'))));
console.log(`Đưa vào hàng chờ: ${r.update} phím đổi thông tin, ${r.new} phím mới, ${r.missing} phím không còn trong sheet.`);
console.log(`Bỏ qua ${r.duplicate} khác biệt đã hỏi trước đó. Huỷ ${r.outdated} đề xuất cũ không còn đúng.`);
