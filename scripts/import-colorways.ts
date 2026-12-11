// Ghi thư viện bộ keycap có sẵn của trang /phoi-mau vào seed/colorways.json, từ matrixzj và keysim. Chạy một lần rồi commit file;
// hai nguồn không còn cập nhật (matrixzj từ 2024-05, keysim từ 2021-12). Lần ghi đầu dùng matrixzj c3b59ab và keysim b34c85b.
//
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/crsnbrt/keysim.git <tạm>/keysim
//   git -C <tạm>/keysim sparse-checkout set src/config/colorways
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/matrixzj/matrixzj.github.io.git <tạm>/matrixzj
//   git -C <tạm>/matrixzj sparse-checkout set docs/gmk-keycaps
//   npm run colorways -- <tạm>/keysim <tạm>/matrixzj
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {type LibraryEntry, parseKeysimColorway, parseMatrixzjPage, type SkipReason} from '../app/lib/colorway-sources.ts';

const [keysimDir, matrixzjDir] = process.argv.slice(2);
if (!keysimDir || !matrixzjDir) {
  console.error('Cần hai thư mục: npm run colorways -- <keysim> <matrixzj>');
  process.exit(1);
}

const filesIn = async (dir: string, extension: string) => (await readdir(dir)).filter(name => name.endsWith(extension)).sort();
const byName = (a: LibraryEntry, b: LibraryEntry) => a.name.localeCompare(b.name, 'en');
/** Hai trang cùng tên thì giữ trang đầu. */
const unique = (entries: LibraryEntry[]) => entries.filter((entry, i) => entries.findIndex(other => other.name === entry.name) === i);

const pagesDir = join(matrixzjDir, 'docs/gmk-keycaps');
const skipped: Record<SkipReason, number> = {'no-table': 0, 'unreadable-code': 0, 'missing-group': 0};
const matrixzj: LibraryEntry[] = [];
for (const file of await filesIn(pagesDir, '.md')) {
  const result = parseMatrixzjPage(file, await readFile(join(pagesDir, file), 'utf8'));
  if ('entry' in result) matrixzj.push(result.entry);
  else skipped[result.skipped]++;
}

const colorwaysDir = join(keysimDir, 'src/config/colorways');
const keysim: LibraryEntry[] = [];
for (const file of await filesIn(colorwaysDir, '.json')) {
  const entry = parseKeysimColorway(JSON.parse(await readFile(join(colorwaysDir, file), 'utf8')));
  if (entry) keysim.push(entry);
}

const entries = [...unique(matrixzj.sort(byName)), ...unique(keysim.sort(byName))];
// Mỗi bộ một dòng, để lần ghi sau so được bằng git diff.
await writeFile(resolve('seed/colorways.json'), `[\n${entries.map(entry => JSON.stringify(entry)).join(',\n')}\n]\n`);
console.log(`Đã ghi ${entries.length} bộ: ${matrixzj.length} từ matrixzj, ${keysim.length} từ keysim.`);
console.log(`Bỏ qua trang matrixzj: ${skipped['no-table']} không có bảng màu, ${skipped['unreadable-code']} có mã không đổi được, ${skipped['missing-group']} thiếu nhóm alpha hoặc mod.`);
