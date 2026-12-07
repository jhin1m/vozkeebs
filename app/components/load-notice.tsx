import {Button} from '@astryxdesign/core/Button';
import {useHydrated} from '../lib/use-hydrated';

/** Phần danh sách chưa tải xong, hoặc tải lỗi thì cho thử lại. Không có trong HTML, vì tắt JavaScript thì chẳng có gì đang tải. */
export function LoadNotice({hasFailed, onRetry}: {hasFailed: boolean; onRetry: () => void}) {
  if (!useHydrated()) return null;
  return hasFailed
    ? <p className="load-notice" role="alert">Không tải được danh sách phím. <Button label="Thử lại" size="sm" onClick={onRetry} /></p>
    : <p className="load-notice" role="status">Đang tải danh sách phím</p>;
}
