import {readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import {FAILED, readPlainFile} from './import-outbox.ts';
import {outboxDir} from './paths.ts';
import {timeText} from './time-text.ts';

const HOUR = 3_600_000;
/** Crawler chạy 3 giờ một lần, nên 12 giờ là đã lỡ bốn lần. */
const STALE_AFTER = 12 * HOUR;

const statusSchema = z.object({
  lastRunAt: z.iso.datetime(),
  lastSuccessAt: z.iso.datetime().nullable(),
  consecutiveFailures: z.int().min(0),
  topics: z.record(z.string(), z.int().min(0)),
  error: z.string().max(500).nullable(),
  llmError: z.string().max(500).nullable(),
});

/** Những điều admin cần biết về crawler, hiện trên đầu hàng chờ. Rỗng khi mọi thứ bình thường. */
export const crawlerWarnings = async (now = Date.now(), outbox = outboxDir): Promise<string[]> => {
  const warnings: string[] = [];
  const failed = (await readdir(join(outbox, FAILED)).catch(() => [])).filter(name => name.endsWith('.txt')).length;
  if (failed) warnings.push(`${failed} mục từ crawler bị lỗi khi nhập. Lý do nằm trong thư mục ${FAILED} của outbox.`);

  let raw: string;
  try {
    raw = (await readPlainFile(join(outbox, 'status.json'), 64 * 1024)).toString('utf8');
  } catch (error) {
    const isMissing = (error as NodeJS.ErrnoException).code === 'ENOENT';
    return [...warnings, isMissing ? 'Crawler chưa chạy xong lượt nào, hoặc dữ liệu chưa được kéo về máy này.' : 'Không đọc được file trạng thái của crawler.'];
  }
  let status: z.output<typeof statusSchema>;
  try {
    status = statusSchema.parse(JSON.parse(raw));
  } catch {
    return [...warnings, 'File trạng thái của crawler bị hỏng.'];
  }

  const {lastRunAt, lastSuccessAt, consecutiveFailures, topics, error, llmError} = status;
  const isEmpty = Object.values(topics).some(count => count === 0);
  if (isEmpty) warnings.push(`Lần chạy lúc ${timeText(lastRunAt)}, geekhack trả về 0 topic. Có thể trang đã đổi giao diện hoặc đang chặn crawler.`);
  if (consecutiveFailures >= 3) warnings.push(`Crawler thất bại ${consecutiveFailures} lần liên tiếp${error ? `: ${error}` : ''}.`);
  if (!lastSuccessAt) warnings.push('Crawler chưa có lần chạy nào thành công.');
  else if (now - Date.parse(lastSuccessAt) > STALE_AFTER) {
    warnings.push(`Lần chạy thành công gần nhất là ${timeText(lastSuccessAt)}. Nếu máy này lấy dữ liệu bằng scripts/pull-outbox.sh, hãy chạy lại lệnh đó trước.`);
  }
  if (llmError) warnings.push(`DeepSeek đang lỗi (${llmError}), nên mục mới chỉ có tiêu đề và link.`);
  return warnings;
};
