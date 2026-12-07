import {existsSync, mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {filesIn, readForm, saveUpload} from './upload.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-upload-'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { rmSync(dir, {recursive: true, force: true}); vi.restoreAllMocks(); });

const file = (bytes: Buffer | string, name = 'anh.jpg') => new File([bytes as never], name, {type: 'image/jpeg'});
const blank = (width: number, height: number) => sharp({create: {width, height, channels: 3, background: '#a8232b'}});

test('ảnh lưu thành WebP 1600 và 600, xoay đúng chiều, không còn EXIF hay GPS', async () => {
  const original = await blank(3000, 2000).jpeg()
    .withExif({IFD0: {Make: 'May anh', Orientation: '6'}, IFD3: {GPSLatitude: '10/1 46/1 0/1', GPSLatitudeRef: 'N'}}).withMetadata({orientation: 6}).toBuffer();
  expect((await sharp(original).metadata()).exif).toBeDefined();
  const saved = await saveUpload(file(original), dir);
  expect(saved).toMatchObject({width: 1067, height: 1600});
  for (const [name, longest] of [[saved.largeFile, 1600], [saved.smallFile, 600]] as const) {
    const meta = await sharp(readFileSync(join(dir, name))).metadata();
    expect(meta).toMatchObject({format: 'webp', height: longest});
    expect([meta.exif, meta.xmp, meta.iptc, meta.orientation]).toEqual([undefined, undefined, undefined, undefined]);
  }
  expect(readdirSync(dir)).toHaveLength(2);
});

test('ảnh nhỏ không bị phóng to; PNG và WebP cũng nhận', async () => {
  expect(await saveUpload(file(await blank(300, 200).png().toBuffer()), dir)).toMatchObject({width: 300, height: 200});
  expect(await saveUpload(file(await blank(301, 200).webp().toBuffer()), dir)).toMatchObject({width: 301, height: 200});
});

test('loại file xét theo nội dung, không theo đuôi hay Content-Type', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><image href="file:///etc/passwd"/></svg>';
  for (const bytes of [svg, '<html></html>', '%PDF-1.7', 'GIF89a', '']) await expect(saveUpload(file(bytes), dir)).rejects.toThrow('không phải JPG, PNG hoặc WebP');
  const cut = (await blank(800, 800).jpeg().toBuffer()).subarray(0, 600);
  await expect(saveUpload(file(cut), dir)).rejects.toThrow('không đọc được');
  expect(readdirSync(dir)).toEqual([]);
});

test('ảnh nhẹ nhưng bung ra quá nhiều điểm ảnh bị từ chối', async () => {
  const bomb = await blank(12_000, 12_000).png({compressionLevel: 9}).toBuffer();
  expect(bomb.length).toBeLessThan(1024 * 1024);
  await expect(saveUpload(file(bomb), dir)).rejects.toThrow('64 triệu điểm ảnh');
  // Ảnh hỏng không chặn ảnh kế tiếp.
  await expect(saveUpload(file(await blank(10, 10).png().toBuffer()), dir)).resolves.toMatchObject({width: 10});
}, 30_000);

test('file nặng hơn 15 MB bị từ chối', async () => {
  await expect(saveUpload(file(Buffer.alloc(15 * 1024 * 1024 + 1)), dir)).rejects.toThrow('nặng hơn 15 MB');
});

test('đọc form dừng ngay khi vượt giới hạn, kể cả khi không khai Content-Length', async () => {
  let sent = 0;
  const endless = new ReadableStream<Uint8Array>({pull: controller => { sent++; controller.enqueue(new Uint8Array(64 * 1024)); }}, {highWaterMark: 0});
  const request = new Request('http://localhost/admin', {method: 'POST', body: endless, duplex: 'half', headers: {'Content-Type': 'multipart/form-data; boundary=x'}} as RequestInit);
  await expect(readForm(request)).rejects.toMatchObject({status: 413});
  expect(sent).toBeLessThan(10);

  const declared = new Request('http://localhost/admin', {method: 'POST', body: 'a=1', headers: {'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': '999999999'}});
  await expect(readForm(declared)).rejects.toMatchObject({status: 413});
});

test('đọc đúng form thường và form có file; form hỏng báo lỗi 400', async () => {
  const body = new FormData();
  body.set('ten', 'Phím Đồng');
  body.append('photos', file('abc', 'a.jpg'));
  body.append('photos', new File([], ''));
  const form = await readForm(new Request('http://localhost/', {method: 'POST', body}), {images: 1});
  expect(form.get('ten')).toBe('Phím Đồng');
  expect(filesIn(form, 'photos').map(f => f.name)).toEqual(['a.jpg']);
  expect((await readForm(new Request('http://localhost/', {method: 'POST', body: new URLSearchParams({a: '1'})}))).get('a')).toBe('1');
  await expect(readForm(new Request('http://localhost/', {method: 'POST', body: 'x', headers: {'Content-Type': 'multipart/form-data'}}))).rejects.toMatchObject({status: 400});
  expect(existsSync(join(dir, 'a.jpg'))).toBe(false);
});
