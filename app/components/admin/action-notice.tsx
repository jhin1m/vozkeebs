import {Banner} from '@astryxdesign/core/Banner';
import type {ActionResult} from '../../lib/admin-action';

/** Kết quả của thao tác vừa gửi. Dính ở đầu màn hình, vì mục vừa xử lý có thể nằm giữa một danh sách dài. */
export function ActionNotice({result}: {result: ActionResult | undefined}) {
  return (
    <section className="admin-notice" aria-live="polite">
      {result && <Banner key={result.message} status={result.ok ? 'success' : 'error'} title={result.message} elevation="med" isDismissable dismissLabel="Đóng thông báo" />}
    </section>
  );
}
