import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {assertRoom, filesIn, readForm, saveUpload, withForm} from './upload.ts';
import {MAX_PHOTOS} from './upload-limits.ts';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-upload-'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { rmSync(dir, {recursive: true, force: true}); vi.restoreAllMocks(); });

const file = (bytes: Buffer | string, name = 'anh.jpg') => ({name, bytes: Buffer.from(bytes)});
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

test('ảnh đủ ít điểm ảnh nhưng tốn quá nhiều bộ nhớ khi mở ra bị từ chối', async () => {
  const deep = await sharp({create: {width: 6000, height: 6000, channels: 4, background: '#a8232b'}}).toColourspace('rgb16').png({progressive: true}).toBuffer();
  expect(await sharp(deep).metadata()).toMatchObject({channels: 4, depth: 'ushort'});
  await expect(saveUpload(file(deep), dir)).rejects.toThrow('quá nặng khi mở ra');
  await expect(saveUpload(file(await blank(7000, 6000).jpeg({progressive: true, chromaSubsampling: '4:4:4'}).toBuffer()), dir)).rejects.toThrow('quá nặng khi mở ra');
  expect(readdirSync(dir)).toEqual([]);
}, 30_000);

test('ảnh 48 MP của điện thoại vẫn nhận, kể cả JPEG progressive', async () => {
  for (const progressive of [false, true]) {
    const photo = await blank(8064, 6048).jpeg({progressive}).withMetadata({orientation: 6}).toBuffer();
    expect(await saveUpload(file(photo), dir)).toMatchObject({width: 1200, height: 1600});
  }
}, 30_000);

test('file nặng hơn 30 MB bị từ chối', async () => {
  await expect(saveUpload(file(Buffer.alloc(30 * 1024 * 1024 + 1)), dir)).rejects.toThrow('nặng hơn 30 MB');
});

test('cả lần gửi quá 95 MB bị từ chối trước khi đọc, dù từng ảnh chưa quá 30 MB', async () => {
  const declared = (bytes: number) => new Request('http://localhost/', {method: 'POST', body: 'x', headers: {'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': String(bytes)}});
  await expect(readForm(declared(96 * 1024 * 1024), {images: MAX_PHOTOS})).rejects.toMatchObject({status: 413, message: expect.stringContaining('tối đa 95 MB')});
  await expect(readForm(declared(94 * 1024 * 1024), {images: MAX_PHOTOS})).rejects.toMatchObject({status: 400});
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

const post = (body: BodyInit, type?: string) => new Request('http://localhost/', {method: 'POST', body, ...(type ? {headers: {'Content-Type': type}} : {})});

test('đọc đúng form thường và form có file; form hỏng báo lỗi 400', async () => {
  const body = new FormData();
  const bytes = Buffer.from([0, 13, 10, 45, 45, 120, 255, 13, 10]);
  body.set('ten', 'Phím Đồng\r\n--dòng hai');
  body.set('trong', '');
  body.append('photos', new File([bytes], 'ảnh "một".jpg', {type: 'image/jpeg'}));
  body.append('khac', new File(['x'], 'b.jpg'));
  const form = await readForm(post(body), {images: 1});
  expect([...form]).toEqual([['ten', 'Phím Đồng\r\n--dòng hai'], ['trong', '']]);
  expect(filesIn(form, 'photos').map(f => [f.name, f.bytes])).toEqual([['ảnh %22một%22.jpg', bytes]]);
  expect((await readForm(post(new URLSearchParams({a: 'Đ & 1'})))).get('a')).toBe('Đ & 1');

  const whole = Buffer.from(await post(body, 'multipart/form-data; boundary=x').arrayBuffer());
  const boundary = whole.toString('latin1', 2, whole.indexOf('\r\n'));
  const type = `multipart/form-data; boundary=${boundary}`;
  expect((await readForm(post(whole, type))).get('trong')).toBe('');
  // Người gửi ngắt kết nối giữa chừng thì phần đã nhận chỉ là một nửa form.
  for (const length of [0, 1, 20, 90, whole.length - 60, whole.length - boundary.length - 5]) await expect(readForm(post(whole.subarray(0, length), type)), String(length)).rejects.toMatchObject({status: 400});
  for (const wrong of ['multipart/form-data', 'multipart/form-data; boundary=khac', 'text/plain', 'application/json']) await expect(readForm(post(whole, wrong)), wrong).rejects.toMatchObject({status: 400});
});

test('phần lớn của form chỉ dành cho ảnh: nhiều ô, ô chữ dài và tên file dài đều bị từ chối', async () => {
  const limits = {images: MAX_PHOTOS};
  const type = 'multipart/form-data; boundary=x';
  const part = (header: string, body = '') => `--x\r\nContent-Disposition: form-data; ${header}\r\n\r\n${body}\r\n`;
  const heavy = 300 * 1024;
  await expect(readForm(post('a&'.repeat(heavy / 2), 'application/x-www-form-urlencoded'), limits)).rejects.toMatchObject({status: 413});
  await expect(readForm(post(`${part('name="a"').repeat(101)}--x--`, type), limits)).rejects.toMatchObject({status: 413});
  await expect(readForm(post(`${part('name="a"; filename="f"').repeat(101)}--x--`, type), limits)).rejects.toMatchObject({status: 413});
  await expect(readForm(post(`${part('name="a"', 'x'.repeat(heavy / 2)).repeat(2)}--x--`, type), limits)).rejects.toMatchObject({status: 413});
  await expect(readForm(post(`${part(`name="a"; filename="${'%0A'.repeat(2000)}"`, 'x')}--x--`, type), limits)).rejects.toMatchObject({status: 400});
  // Trình duyệt gửi một file rỗng không tên khi không chọn gì.
  const good = await readForm(post(`${part('name="a"; filename=""')}${part('name="a"; filename="f"', 'x'.repeat(heavy))}--x--`, type), limits);
  expect([[...good], filesIn(good, 'a').map(f => [f.name, f.bytes.length])]).toEqual([[], [['f', heavy]]]);
});

test('mỗi lúc chỉ xử lý một form có ảnh; form thường không bị chặn, xong hay lỗi đều trả chỗ', async () => {
  const limits = {images: MAX_PHOTOS};
  const big = () => {
    const body = new FormData();
    body.append('photos', new File([new Uint8Array(300 * 1024)], 'a.jpg'));
    return post(body);
  };
  const declared = () => new Request('http://localhost/', {method: 'POST', body: big().body, duplex: 'half', headers: {'Content-Type': 'multipart/form-data; boundary=x', 'Content-Length': '400000'}} as RequestInit);
  const busy = {status: 503, message: expect.stringContaining('Chờ một phút')};
  for (const outcome of ['xong', 'lỗi']) {
    let finish!: () => void;
    const gate = new Promise<void>(done => { finish = done; });
    const first = withForm(big(), limits, async () => {
      await gate;
      if (outcome === 'lỗi') throw new Error(outcome);
      return outcome;
    });
    await expect(withForm(big(), limits, () => 'không tới đây')).rejects.toMatchObject(busy);
    const refused = declared();
    expect(() => assertRoom(refused)).toThrow('Chờ một phút');
    await expect(withForm(refused, limits, () => 'không tới đây')).rejects.toMatchObject(busy);
    expect(refused.bodyUsed).toBe(false);
    expect(await withForm(post(new URLSearchParams({a: '1'})), limits, form => form.get('a'))).toBe('1');
    finish();
    expect(await first.catch((error: Error) => error.message)).toBe(outcome);
    expect(() => assertRoom(declared())).not.toThrow();
  }
  // Form hỏng cũng trả chỗ.
  await expect(withForm(declared(), limits, () => null)).rejects.toMatchObject({status: 400});
  expect(await withForm(big(), limits, () => 'nhận')).toBe('nhận');
});
