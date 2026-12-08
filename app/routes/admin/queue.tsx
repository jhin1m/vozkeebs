import {Banner} from '@astryxdesign/core/Banner';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {eq} from 'drizzle-orm';
import {ActionNotice} from '../../components/admin/action-notice';
import {QueueList} from '../../components/admin/queue-list';
import {ReviewDetail} from '../../components/admin/review-detail';
import {getDb} from '../../db/client';
import {reviewItems} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {readId, runAction} from '../../lib/admin-action';
import {crawlerWarnings} from '../../lib/crawler-status';
import {type FieldName, readFields} from '../../lib/fields';
import {vietnamToday} from '../../lib/project-state';
import {parseProposal} from '../../lib/proposals';
import {approveReview, proposedValues, rejectReview} from '../../lib/review';
import {QUEUE_GROUPS, readQueue, rejectClosed} from '../../lib/review-queue';
import {describeItem} from '../../lib/review-view';
import {UserError} from '../../lib/user-error';
import type {Route} from './+types/queue';

export const loader = async ({request}: Route.LoaderArgs) => {
  const db = getDb();
  const asked = new URL(request.url).searchParams.get('muc');
  const {groups, selected, isFound, total} = readQueue(db, asked === null ? null : readId(asked), vietnamToday());
  return {crawler: await crawlerWarnings(), titles: QUEUE_GROUPS, groups, total, isFound, item: selected && describeItem(db, selected)};
};

export const action = ({request, context}: Route.ActionArgs) => runAction(request, (form, intent) => {
  const {email} = context.get(adminContext);
  const db = getDb();
  if (intent === 'reject-closed') {
    const rejected = rejectClosed(db, String(form.get('ids') ?? '').split(',').map(Number), email, vietnamToday());
    return `Đã từ chối ${rejected} mục đã đóng. Muốn lấy lại mục nào thì vào Nhật ký.`;
  }
  const id = readId(form.get('id'));
  const item = db.select().from(reviewItems).where(eq(reviewItems.id, id)).get();
  if (!item) throw new UserError('Không có đề xuất này.', {status: 404});
  const {done} = describeItem(db, item);
  if (intent === 'reject') {
    rejectReview(db, id, email);
    return done.reject;
  }
  if (intent !== 'approve') throw new UserError('Không rõ thao tác này.');
  const parsed = parseProposal(item);
  approveReview(db, id, email, {
    values: parsed ? readFields(form, Object.keys(proposedValues(parsed)) as FieldName[]) : {},
    photos: form.getAll('photo').filter((file): file is string => typeof file === 'string' && file !== ''),
  });
  return done.approve;
});

const itemUrl = (id: number) => `/admin?muc=${id}`;
// `index` để form tới trang này chứ không tới layout cùng đường dẫn.
const formUrl = (id: number | null) => `/admin?index${id === null ? '' : `&muc=${id}`}`;

export default function Queue({loaderData: {crawler, titles, groups, total, isFound, item}, actionData}: Route.ComponentProps) {
  return (
    <section className="admin-queue" data-open={isFound && !!item}>
      <ActionNotice result={actionData} />
      <aside className="admin-queue-list" aria-label="Danh sách chờ duyệt">
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={1}>Chờ duyệt</Heading>
            <Text color="secondary">{total ? `${total} mục chưa lên web. Chọn một mục, xem lại rồi đăng hoặc từ chối.` : 'Mục mới sẽ hiện ở đây trước khi lên web.'}</Text>
          </VStack>
          {crawler.length > 0 && <Banner status="warning" title="Có thể đang thiếu tin mới từ geekhack" description={crawler.join(' ')} isDismissable dismissLabel="Đóng thông báo" />}
          <QueueList groups={groups} titles={titles} selectedId={item?.id ?? null} itemUrl={itemUrl} formUrl={formUrl(null)} />
        </VStack>
      </aside>
      <section className="admin-queue-detail" aria-label="Mục đang xem">
        <VStack gap={4}>
          {item && <nav className="admin-queue-back"><Link href="/admin">Về danh sách</Link></nav>}
          {item
            ? <ReviewDetail key={item.id} item={item} formUrl={formUrl(item.id)} result={actionData} />
            : <EmptyState title="Đã duyệt hết" description="Tin từ geekhack, ảnh và báo giá người xem gửi sẽ vào đây khi có." />}
        </VStack>
      </section>
    </section>
  );
}
