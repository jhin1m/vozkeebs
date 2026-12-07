import {vietnamToday} from './project-state.ts';

export interface ExportStatus {
  state: 'idle' | 'waiting' | 'running';
  lastSuccessAt: string | null;
  /** Lỗi của lần xuất gần nhất; `null` khi lần đó thành công. */
  error: string | null;
}

export interface ExportScheduler {
  request: () => void;
  status: () => ExportStatus;
  stop: () => void;
}

const MINUTE = 60_000;
/** Xuất lại sau nửa đêm vài phút, vì "Còn 2 ngày" đổi theo ngày. */
const dayOf = (time: number) => vietnamToday(new Date(time - 5 * MINUTE));

/**
 * Gộp các thay đổi trong `delay` thành một lần xuất, tính từ thay đổi đầu tiên để sửa liên tục vẫn được xuất.
 * Không bao giờ có hai lần xuất chồng nhau: thay đổi đến lúc đang xuất được xuất ở lần kế tiếp.
 */
export const createExportScheduler = (run: () => Promise<unknown>, {delay = 10_000, retryDelay = 5 * MINUTE} = {}): ExportScheduler => {
  let timer: NodeJS.Timeout | undefined;
  let dueAt = Infinity;
  let isRunning = false;
  let hasNewChange = false;
  let lastSuccessAt: string | null = null;
  let error: string | null = null;
  let isStopped = false;

  const schedule = (wait: number) => {
    const due = Date.now() + wait;
    // Lần thử lại sau lỗi có thể còn vài phút nữa; thay đổi mới kéo nó lên sớm hơn.
    if (isStopped || due >= dueAt) return;
    clearTimeout(timer);
    dueAt = due;
    timer = setTimeout(fire, wait);
  };

  const fire = async () => {
    dueAt = Infinity;
    isRunning = true;
    hasNewChange = false;
    try {
      await run();
      lastSuccessAt = new Date().toISOString();
      error = null;
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause);
      console.error('Không xuất được trang công khai, bản cũ vẫn chạy:', cause);
    }
    isRunning = false;
    if (hasNewChange) schedule(delay);
    else if (error !== null) schedule(retryDelay);
  };

  const request = () => {
    if (isRunning) hasNewChange = true;
    else schedule(delay);
  };

  // Xem giờ mỗi phút thay vì hẹn một lần tới 00:05, để đồng hồ máy bị chỉnh hay máy ngủ dậy vẫn không lỡ ngày.
  let day = dayOf(Date.now());
  const daily = setInterval(() => {
    const today = dayOf(Date.now());
    if (today === day) return;
    day = today;
    request();
  }, MINUTE);

  return {
    request,
    status: () => ({state: isRunning ? 'running' : dueAt === Infinity ? 'idle' : 'waiting', lastSuccessAt, error}),
    stop: () => {
      isStopped = true;
      clearTimeout(timer);
      clearInterval(daily);
      dueAt = Infinity;
    },
  };
};

// server.ts nạp file này trực tiếp, còn route dùng bản đã đóng gói trong build/. Hai bản module khác nhau, nên phải gặp nhau qua globalThis.
const KEY = Symbol.for('vozkeebs.export-scheduler');
const shared = globalThis as {[KEY]?: ExportScheduler};

export const setExportScheduler = (scheduler: ExportScheduler | undefined) => { shared[KEY] = scheduler; };
/** Gọi sau khi ghi xong dữ liệu công khai. Máy dev không xuất bản tĩnh nên lời gọi này không làm gì. */
export const requestExport = () => shared[KEY]?.request();
export const exportStatus = () => shared[KEY]?.status() ?? null;
