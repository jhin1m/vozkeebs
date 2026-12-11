import {eq} from 'drizzle-orm';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {Db} from '../db/client.ts';
import {openMigratedDb} from '../db/migrate.ts';
import {auditLog, boards, images, pricePoints, projects} from '../db/schema.ts';
import {addImages, addPrice, arrangeImages, type ImageRef, readEntity, saveEntity} from './edit.ts';
import {setExportScheduler} from './export-scheduler.ts';
import {describeChanges, readFields} from './fields.ts';
import {decodeMix} from './keycap-colors.ts';
import {restoreEntry} from './restore.ts';

const AN = 'an@example.com';
let db: Db;
let dir: string;
beforeEach(() => {
  vi.useFakeTimers({now: new Date('2026-12-08T10:00:00+07:00'), toFake: ['Date']});
  dir = mkdtempSync(join(tmpdir(), 'vozkeebs-edit-'));
  db = openMigratedDb(':memory:');
  db.insert(boards).values([
    {id: 1, slug: 'a', name: 'A', maker: 'M', layout: '60', retailMin: 300, retailMax: 400, marketMin: 500, marketMax: 600},
    {id: 2, slug: 'b', name: 'B', maker: 'M', layout: '60'},
  ]).run();
  db.insert(pricePoints).values({boardId: 1, marketMin: 500, marketMax: 600, source: 'sheet', observedOn: '2026-12-07'}).run();
  db.insert(projects).values({id: 1, topicId: 100, kind: 'GB', category: 'keycap', name: 'GMK', opensOn: '2026-12-01', closesOn: '2026-12-20'}).run();
});
afterEach(() => { vi.useRealTimers(); rmSync(dir, {recursive: true, force: true}); });

const board = (id = 1) => db.select().from(boards).where(eq(boards.id, id)).get()!;
const prices = (id = 1) => db.select().from(pricePoints).where(eq(pricePoints.boardId, id)).all();
const lastEntry = () => db.select().from(auditLog).all().at(-1)!;
const restore = (entryId: number) => restoreEntry(db, entryId, AN, dir);
const price = (id: number, min: number | null, max: number | null, observedOn = '2026-12-08') => addPrice(db, id, {marketMin: min, marketMax: max, observedOn, evidenceUrl: null}, AN);
const save = (values: Record<string, unknown>, updatedAt = board().updatedAt) => saveEntity(db, 'board', 1, values, {updatedAt, actor: AN});

test('sửa giá rồi khôi phục: giá hiện tại đúng giá cũ, mốc đã ghi không bị sửa hay xoá', () => {
  const original = prices();
  price(1, 5000, 6000);
  const typo = prices();
  restore(lastEntry().id);
  expect(board()).toMatchObject({marketMin: 500, marketMax: 600});
  expect(prices().slice(0, 1)).toEqual(original);
  expect(prices().slice(0, 2)).toEqual(typo);
  // Mốc mới nhất cũng là giá hiện tại, nên mốc gửi sau đó với ngày cũ hơn không đè lên được.
  expect(prices()[2]).toMatchObject({marketMin: 500, marketMax: 600, source: 'admin', observedOn: '2026-12-08'});
  expect(price(1, 900, 900, '2026-12-07').isCurrent).toBe(false);
  expect(board().marketMin).toBe(500);
});

test('khôi phục lần khôi phục thì về lại giá mới; khôi phục mốc cũ trong chuỗi về đúng giá trước mốc đó', () => {
  price(1, 700, 700);
  const first = lastEntry().id;
  price(1, 900, 900);
  restore(lastEntry().id);
  expect(board().marketMin).toBe(700);
  restore(lastEntry().id);
  expect(board().marketMin).toBe(900);
  restore(first);
  expect(board()).toMatchObject({marketMin: 500, marketMax: 600});
  expect(() => restore(first)).toThrow('đúng giá trị đó rồi');
});

test('phím chưa từng có giá: khôi phục là trả về chưa có giá', () => {
  price(2, 100, null);
  expect(board(2)).toMatchObject({marketMin: 100, marketMax: 100});
  restore(lastEntry().id);
  expect(board(2)).toMatchObject({marketMin: null, marketMax: null});
  expect(prices(2)).toHaveLength(1);
});

test('ghi lại đúng giá đang có vẫn thêm mốc, nhưng không có gì để khôi phục', () => {
  price(1, 500, 600);
  expect(prices()).toHaveLength(2);
  expect(lastEntry()).toMatchObject({action: 'price', before: null});
  expect(() => restore(lastEntry().id)).toThrow('không khôi phục được');
});

test('mốc giá sai thì không ghi gì', () => {
  for (const values of [{marketMin: null, marketMax: null}, {marketMin: 9, marketMax: 1}, {marketMin: -1, marketMax: 1}, {marketMin: 1.5, marketMax: 2}, {marketMin: 1, marketMax: 1, observedOn: '2026-12-09'}, {marketMin: 1, marketMax: 1, evidenceUrl: 'javascript:alert(1)'}]) {
    expect(() => addPrice(db, 1, {observedOn: '2026-12-08', evidenceUrl: null, ...values}, AN)).toThrow('Xem lại các ô');
  }
  expect(prices()).toHaveLength(1);
  expect(db.select().from(auditLog).all()).toEqual([]);
});

test('lưu form chỉ ghi trường đổi, không đổi gì thì không có nhật ký, khôi phục trả lại đúng trường đó', () => {
  expect(save({name: 'A', maker: 'M'})).toBe(false);
  expect(save({name: 'A', maker: 'Mới', notes: ['Một', 'Hai'], retailMin: 350, retailMax: 400, isHidden: true})).toBe(true);
  const entry = lastEntry();
  expect(entry).toMatchObject({actor: AN, action: 'edit', before: {maker: 'M', notes: [], retailMin: 300, retailMax: 400, isHidden: false}});
  save({name: 'Tên sửa sau'});
  restore(entry.id);
  expect(board()).toMatchObject({name: 'Tên sửa sau', maker: 'M', notes: [], retailMin: 300, retailMax: 400, isHidden: false});
});

test('form mở từ trước khi người khác sửa thì không ghi đè', () => {
  const stale = board().updatedAt;
  vi.setSystemTime(new Date('2026-12-08T10:01:00+07:00'));
  save({name: 'Người khác sửa'});
  expect(() => save({name: 'Bản cũ'}, stale)).toThrow('có người vừa sửa');
  expect(board().name).toBe('Người khác sửa');
});

test('giá chợ không sửa được qua form thông tin', () => {
  expect(() => save({marketMin: 1, marketMax: 1})).toThrow();
  expect(board().marketMin).toBe(500);
});

test('IC/GB: ngày đóng trước ngày mở bị từ chối, kể cả khi chỉ sửa một ngày', () => {
  const updatedAt = db.select().from(projects).get()!.updatedAt;
  expect(() => saveEntity(db, 'project', 1, {closesOn: '2026-11-30'}, {updatedAt, actor: AN})).toThrow(expect.objectContaining({fields: {closesOn: 'Ngày đóng phải sau ngày mở'}}));
  saveEntity(db, 'project', 1, {closesOn: null, stage: 'producing'}, {updatedAt, actor: AN});
  expect(db.select().from(projects).get()).toMatchObject({closesOn: null, stage: 'producing'});
});

test('IC/GB: lưu màu keycap có nhật ký và lệnh xuất lại, hex sai báo đúng ô, khôi phục trả màu cũ, gửi trống thành null', () => {
  const request = vi.fn();
  setExportScheduler({request, status: () => ({state: 'idle', lastSuccessAt: null, error: null}), stop: () => {}});
  try {
    const project = () => db.select().from(projects).get()!;
    const aero = decodeMix('TU1.GE1-TU2.GE1-V2.GE1')!;
    const form = (colorway: string) => {
      const data = new FormData();
      data.set('colorway', colorway);
      return readFields(data, ['colorway']);
    };
    saveEntity(db, 'project', 1, form(JSON.stringify(aero)), {updatedAt: project().updatedAt, actor: AN});
    expect(project().colorway).toEqual(aero);
    expect(request).toHaveBeenCalledTimes(1);
    expect(lastEntry()).toMatchObject({action: 'edit', entityType: 'project', before: {colorway: null}, after: {colorway: aero}});
    expect(describeChanges(lastEntry().before, lastEntry().after)).toEqual([{label: 'Màu keycap', before: 'Để trống', after: 'Alpha TU1/GE1 · Modifiers TU2/GE1 · Accent V2/GE1'}]);

    const broken = {...aero, mod: {...aero.mod, bg: {code: null, hex: 'teal'}}};
    expect(() => saveEntity(db, 'project', 1, form(JSON.stringify(broken)), {updatedAt: project().updatedAt, actor: AN}))
      .toThrow(expect.objectContaining({fields: {colorway: 'Màu phải ở dạng #rrggbb'}}));
    expect(() => saveEntity(db, 'project', 1, form('{không phải JSON'), {updatedAt: project().updatedAt, actor: AN}))
      .toThrow(expect.objectContaining({fields: {colorway: expect.any(String)}}));

    const olivia = decodeMix('CP.N9-N9.CP-CP.N9')!;
    saveEntity(db, 'project', 1, form(JSON.stringify(olivia)), {updatedAt: project().updatedAt, actor: AN});
    restore(lastEntry().id);
    expect(project().colorway).toEqual(aero);
    expect(lastEntry().action).toBe('restore');

    saveEntity(db, 'project', 1, form(''), {updatedAt: project().updatedAt, actor: AN});
    expect(project().colorway).toBeNull();
    restore(lastEntry().id);
    expect(project().colorway).toEqual(aero);
  } finally {
    setExportScheduler(undefined);
  }
});

const ref = (name: string): ImageRef => {
  for (const size of ['lg', 'sm']) writeFileSync(join(dir, `${name}-${size}.webp`), name);
  return {largeFile: `${name}-lg.webp`, smallFile: `${name}-sm.webp`, width: 1, height: 1, author: null, sourceUrl: null};
};
const photos = () => readEntity(db, 'board', 1).images.map(i => i.largeFile[0]).join('');
const arrange = (name: string, move: 'cover' | 'earlier' | 'later' | 'delete') => arrangeImages(db, 'board', 1, `${name}-lg.webp`, move, AN);

test('xếp ảnh, đổi ảnh bìa, xoá ảnh', () => {
  addImages(db, 'board', 1, ['x', 'y', 'z', 'x'].map(ref), AN);
  expect(photos()).toBe('xyz');
  const ids = db.select().from(images).all().map(i => i.id);
  arrange('z', 'cover');
  expect(photos()).toBe('zxy');
  arrange('x', 'later');
  expect(photos()).toBe('zyx');
  arrange('x', 'earlier');
  expect(photos()).toBe('zxy');
  expect(db.select().from(images).all().map(i => i.id)).toEqual(ids);
  arrange('x', 'delete');
  expect(photos()).toBe('zy');
  expect(() => arrange('x', 'cover')).toThrow('không còn');
  expect(addImages(db, 'board', 1, [ref('z')], AN)).toBe(false);
});

test('khôi phục ảnh chỉ đảo đúng lần sửa đó, ảnh thêm sau vẫn còn', () => {
  addImages(db, 'board', 1, ['x', 'y'].map(ref), AN);
  const added = lastEntry().id;
  arrange('x', 'delete');
  const deleted = lastEntry().id;
  addImages(db, 'board', 1, [ref('z')], AN);
  restore(deleted);
  expect(photos()).toBe('xyz');
  arrange('y', 'cover');
  restore(lastEntry().id);
  expect(photos()).toBe('xyz');
  restore(added);
  expect(photos()).toBe('z');
});

test('file ảnh đã mất thì không khôi phục, vì bản xuất sẽ lỗi', () => {
  addImages(db, 'board', 1, ['x', 'y'].map(ref), AN);
  arrange('x', 'delete');
  rmSync(join(dir, 'x-lg.webp'));
  expect(() => restore(lastEntry().id)).toThrow('File ảnh không còn');
  expect(photos()).toBe('y');
});
