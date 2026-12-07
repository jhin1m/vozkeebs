import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {createExportScheduler, type ExportScheduler, exportStatus, requestExport, setExportScheduler} from './export-scheduler.ts';

let scheduler: ExportScheduler;
beforeEach(() => {
  vi.useFakeTimers({now: new Date('2026-12-08T10:00:00+07:00')});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { scheduler?.stop(); setExportScheduler(undefined); vi.useRealTimers(); vi.restoreAllMocks(); });

/** Một lần xuất kéo dài `ms`, ghi lại lúc bắt đầu và số lần chạy chồng nhau. */
const slowRun = (ms: number) => {
  const starts: number[] = [];
  let active = 0;
  let overlap = 0;
  const run = async () => {
    starts.push(Date.now());
    overlap = Math.max(overlap, ++active);
    await new Promise(resolve => setTimeout(resolve, ms));
    active--;
  };
  return {run, starts, overlap: () => overlap};
};

test('các thay đổi trong 10 giây gộp thành một lần, tính từ thay đổi đầu', async () => {
  const run = vi.fn(async () => {});
  scheduler = createExportScheduler(run);
  for (let i = 0; i < 9; i++) {
    scheduler.request();
    await vi.advanceTimersByTimeAsync(1000);
  }
  expect(run).not.toHaveBeenCalled();
  expect(scheduler.status().state).toBe('waiting');
  await vi.advanceTimersByTimeAsync(1000);
  expect(run).toHaveBeenCalledTimes(1);
  expect(scheduler.status()).toMatchObject({state: 'idle', error: null, lastSuccessAt: '2026-12-08T03:00:10.000Z'});
  await vi.advanceTimersByTimeAsync(60_000);
  expect(run).toHaveBeenCalledTimes(1);
});

test('thay đổi đến lúc đang xuất dẫn tới đúng một lần xuất nữa, không chồng nhau', async () => {
  const {run, starts, overlap} = slowRun(30_000);
  scheduler = createExportScheduler(run);
  scheduler.request();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(scheduler.status().state).toBe('running');
  for (let i = 0; i < 5; i++) {
    scheduler.request();
    await vi.advanceTimersByTimeAsync(5000);
  }
  expect(starts).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(starts).toHaveLength(2);
  // Xong lần đầu ở giây 40, chờ gộp thêm 10 giây.
  expect(starts[1]! - starts[0]!).toBe(40_000);
  expect(overlap()).toBe(1);
});

test('xuất lỗi thì tự thử lại, thay đổi mới kéo lần thử lại lên sớm', async () => {
  let isBroken = true;
  const run = vi.fn(async () => { if (isBroken) throw new Error('hết đĩa'); });
  scheduler = createExportScheduler(run);
  scheduler.request();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(scheduler.status()).toMatchObject({state: 'waiting', error: 'hết đĩa', lastSuccessAt: null});
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(run).toHaveBeenCalledTimes(2);
  isBroken = false;
  scheduler.request();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(run).toHaveBeenCalledTimes(3);
  expect(scheduler.status()).toMatchObject({state: 'idle', error: null});
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(run).toHaveBeenCalledTimes(3);
});

test('tự xuất lại mỗi ngày lúc 00:05 giờ Việt Nam', async () => {
  vi.setSystemTime(new Date('2026-12-08T23:50:00+07:00'));
  const {run, starts} = slowRun(1000);
  scheduler = createExportScheduler(run);
  await vi.advanceTimersByTimeAsync(14 * 60_000);
  expect(starts).toEqual([]);
  await vi.advanceTimersByTimeAsync(3 * 60_000);
  expect(starts.map(t => new Date(t).toISOString())).toEqual(['2026-12-08T17:05:10.000Z']);
  await vi.advanceTimersByTimeAsync(2 * 24 * 60 * 60_000);
  expect(starts.map(t => new Date(t).toISOString().slice(0, 16))).toEqual(['2026-12-08T17:05', '2026-12-09T17:05', '2026-12-10T17:05']);
});

test('00:05 rơi đúng lúc đang xuất thì vẫn có thêm một lần', async () => {
  vi.setSystemTime(new Date('2026-12-09T00:04:30+07:00'));
  const {run, starts, overlap} = slowRun(60_000);
  scheduler = createExportScheduler(run);
  scheduler.request();
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(starts).toHaveLength(2);
  expect(overlap()).toBe(1);
});

test('dừng thì không chạy nữa; chưa gắn bộ hẹn thì lời gọi không làm gì', async () => {
  const run = vi.fn(async () => {});
  scheduler = createExportScheduler(run);
  expect(() => requestExport()).not.toThrow();
  expect(exportStatus()).toBeNull();
  setExportScheduler(scheduler);
  requestExport();
  expect(exportStatus()?.state).toBe('waiting');
  scheduler.stop();
  scheduler.request();
  await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
  expect(run).not.toHaveBeenCalled();
});
