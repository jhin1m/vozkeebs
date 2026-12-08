import {eq} from 'drizzle-orm';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {boards, reviewItems} from '../db/schema.ts';
import {saveEntity} from './edit.ts';
import {inputText, readFields} from './fields.ts';
import {queueProfiles, readProfileFile} from './import-profiles.ts';
import {approveReview, rejectReview} from './review.ts';
import {describeItem} from './review-view.ts';

const AN = 'an@example.com';
const FILE = `---
typingAngle: 6.5° | https://nguon.test/goc
video: https://youtu.be/abcdefghijk | Gõ thử A | Kênh
---
Mở đầu, theo [topic](https://nguon.test/topic).

## Có gì đặc biệt

Chữ.
`;
let db: Db;
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-profiles-'));
  db = openMigratedDb(':memory:');
  db.insert(boards).values({id: 1, slug: 'a', name: 'A', maker: 'M', layout: '60', weight: '2 kg'}).run();
  writeFileSync(join(dir, 'a.md'), FILE);
});
afterEach(() => rmSync(dir, {recursive: true, force: true}));
const board = () => db.select().from(boards).where(eq(boards.id, 1)).get()!;
const pending = () => db.select().from(reviewItems).where(eq(reviewItems.status, 'pending')).all();

test('nạp vào hàng chờ, chưa đụng tới phím; nhận rồi mới ghi và giữ nguyên ô không có trong file', () => {
  const before = board();
  expect(queueProfiles(db, dir)).toEqual({added: ['a'], skipped: []});
  expect(board()).toEqual(before);

  const [item] = pending();
  const view = describeItem(db, item!);
  expect(view.fields.map(f => f.name)).toEqual(['typingAngle', 'videos', 'intro']);
  expect(view.facts.map(f => f.href)).toEqual(['https://nguon.test/goc', 'https://nguon.test/topic', 'https://www.youtube.com/watch?v=abcdefghijk']);

  approveReview(db, item!.id, AN);
  expect(board()).toMatchObject({typingAngle: '6.5°', weight: '2 kg', videos: [{id: 'abcdefghijk', title: 'Gõ thử A', channel: 'Kênh'}]});
  expect(board().intro).toMatch(/^Mở đầu/);
});

test('file đã nhận hoặc đã bỏ qua thì không hỏi lại, đổi nội dung thì hỏi lại', () => {
  queueProfiles(db, dir);
  approveReview(db, pending()[0]!.id, AN);
  saveEntity(db, 'board', 1, {typingAngle: '7°'}, {updatedAt: board().updatedAt, actor: AN});
  expect(queueProfiles(db, dir)).toEqual({added: [], skipped: ['a']});

  writeFileSync(join(dir, 'a.md'), FILE.replace('6.5°', '8°'));
  expect(queueProfiles(db, dir).added).toEqual(['a']);
  rejectReview(db, pending()[0]!.id, AN);
  expect(queueProfiles(db, dir).added).toEqual([]);
});

test('file quay về bản đã nhận: rút bản đang chờ, và hỏi lại nếu bản sau đã được nhận', () => {
  queueProfiles(db, dir);
  approveReview(db, pending()[0]!.id, AN);
  writeFileSync(join(dir, 'a.md'), FILE.replace('6.5°', '8°'));
  queueProfiles(db, dir);
  writeFileSync(join(dir, 'a.md'), FILE);
  expect(queueProfiles(db, dir).skipped).toEqual(['a']);
  expect(pending()).toEqual([]);

  writeFileSync(join(dir, 'a.md'), FILE.replace('6.5°', '9°'));
  queueProfiles(db, dir);
  approveReview(db, pending()[0]!.id, AN);
  writeFileSync(join(dir, 'a.md'), FILE);
  expect(queueProfiles(db, dir).added).toEqual(['a']);
});

test('một file hỏng thì không mục nào vào hàng chờ', () => {
  for (const [name, text, error] of [
    ['b.md', FILE, /b\.md: không có phím/],
    ['z.md', FILE.replace(' | https://nguon.test/goc', ''), /z\.md: typingAngle thiếu link nguồn/],
  ] as const) {
    writeFileSync(join(dir, name), text);
    expect(() => queueProfiles(db, dir)).toThrow(error);
    rmSync(join(dir, name));
  }
  expect(pending()).toEqual([]);
});

test('file sai quy cách báo đúng chỗ', () => {
  const read = (text: string) => () => readProfileFile('a.md', text);
  expect(read(FILE.replace('typingAngle', 'angle'))).toThrow(/lạ hoặc bị lặp/);
  expect(read(FILE.replace('https://youtu.be/', 'https://khac.test/'))).toThrow(/link một video YouTube/);
  expect(read(FILE.replace(' | Kênh', ''))).toThrow(/đủ link, tiêu đề và kênh/);
  expect(read(`${FILE}\n[[a]]\n`)).toThrow(/không dùng được ảnh/);
  expect(read(FILE.replace('https://nguon.test/topic', 'javascript:alert(1)'))).toThrow(/không dùng được/);
});

test('ô video trong form đọc và ghi ra cùng một danh sách', () => {
  const videos = [{id: 'abcdefghijk', title: 'Một', channel: 'K'}, {id: '-bcdefghij_', title: 'Hai | Ba', channel: 'L'}];
  const form = new FormData();
  form.set('videos', inputText('videos', videos));
  expect(readFields(form, ['videos'])).toEqual({videos});
  form.set('videos', 'https://www.youtube.com/shorts/abcdefghijk | Một | K\nhttps://m.youtube.com/watch?v=-bcdefghij_&t=5 | Hai | Ba | L');
  expect(readFields(form, ['videos'])).toEqual({videos});
});
