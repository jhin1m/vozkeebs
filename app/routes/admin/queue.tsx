import {Banner} from '@astryxdesign/core/Banner';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {Pagination} from '@astryxdesign/core/Pagination';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {VStack} from '@astryxdesign/core/VStack';
import {eq} from 'drizzle-orm';
import {ActionNotice} from '../../components/admin/action-notice';
import {ReviewCard} from '../../components/admin/review-card';
import {getDb} from '../../db/client';
import {REVIEW_KINDS, reviewItems} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {readId, readPage, runAction} from '../../lib/admin-action';
import {crawlerWarnings} from '../../lib/crawler-status';
import {readExchangeRate} from '../../lib/exchange-rate';
import {type FieldName, readFields} from '../../lib/fields';
import {parseProposal, type ReviewKind} from '../../lib/proposals';
import {approveReview, proposedValues, rejectReview} from '../../lib/review';
import {countPending, describeItem, listPending, REVIEW_PAGE_SIZE} from '../../lib/review-view';
import {UserError} from '../../lib/user-error';
import type {Route} from './+types/queue';

const KIND_LABEL: Record<ReviewKind, string> = {crawl: 'Geekhack', sheet: 'Sheet', photo: 'Ảnh', price: 'Giá'};

export const loader = async ({request}: Route.LoaderArgs) => {
  const db = getDb();
  const asked = new URL(request.url).searchParams.get('loai');
  const kind = REVIEW_KINDS.find(k => k === asked) ?? null;
  const counts = countPending(db);
  const total = kind ? counts[kind] ?? 0 : Object.values(counts).reduce((sum, n) => sum + n, 0);
  // Duyệt hết trang cuối thì lùi về trang còn mục.
  const page = Math.min(readPage(request.url), Math.max(1, Math.ceil(total / REVIEW_PAGE_SIZE)));
  return {crawler: await crawlerWarnings(), vndPerUsd: readExchangeRate(db)?.vndPerUsd ?? null, kind, total, page, pageSize: REVIEW_PAGE_SIZE, kinds: REVIEW_KINDS.map(k => ({kind: k, count: counts[k] ?? 0})), items: listPending(db, kind, page).map(item => describeItem(db, item))};
};

export const action = ({request, context}: Route.ActionArgs) => runAction(request, (form, intent) => {
  const {email} = context.get(adminContext);
  const db = getDb();
  const id = readId(form.get('id'));
  if (intent === 'reject') {
    rejectReview(db, id, email);
    return 'Đã bỏ qua.';
  }
  if (intent !== 'approve') throw new UserError('Không rõ thao tác này.');
  const item = db.select().from(reviewItems).where(eq(reviewItems.id, id)).get();
  const parsed = item && parseProposal(item);
  approveReview(db, id, email, {
    values: parsed ? readFields(form, Object.keys(proposedValues(parsed)) as FieldName[]) : {},
    photos: form.getAll('photo').filter((file): file is string => typeof file === 'string' && file !== ''),
  });
  return 'Đã nhận.';
});

const queueUrl = (kind: ReviewKind | null, page = 1) => {
  const params = new URLSearchParams({...(kind ? {loai: kind} : {}), ...(page > 1 ? {trang: String(page)} : {})});
  return `/admin${params.size ? `?${params}` : ''}`;
};

export default function Queue({loaderData: {crawler, vndPerUsd, kind, kinds, items, page, pageSize, total}, actionData}: Route.ComponentProps) {
  return (
    <VStack gap={4}>
      {crawler.length > 0 && <Banner status="warning" title="Crawler cần xem lại" description={crawler.join(' ')} />}
      <ActionNotice result={actionData} />
      <Heading level={1}>Hàng chờ duyệt</Heading>
      <nav aria-label="Lọc theo loại">
        <TabList value={kind ?? 'all'} onChange={() => {}} size="sm">
          <Tab value="all" href={queueUrl(null)} label="Tất cả" />
          {kinds.map(k => <Tab key={k.kind} value={k.kind} href={queueUrl(k.kind)} label={`${KIND_LABEL[k.kind]} (${k.count})`} />)}
        </TabList>
      </nav>
      {(!kind || kind === 'price') && <Link href="/admin/ty-gia">{vndPerUsd ? `Tỷ giá: ${vndPerUsd.toLocaleString('vi-VN')} VND cho 1 USD` : 'Nhập tỷ giá để nhận báo giá bằng VND'}</Link>}
      {!items.length && <EmptyState title="Không có gì chờ duyệt" description="Đề xuất mới từ geekhack, sheet và người gửi sẽ hiện ở đây." />}
      {items.map(item => <ReviewCard key={item.id} item={item} kindLabel={KIND_LABEL[item.kind]} result={actionData} />)}
      {total > pageSize && <Pagination label="Trang" page={page} totalItems={total} pageSize={pageSize} onChange={() => {}} getPageHref={p => queueUrl(kind, p)} />}
    </VStack>
  );
}
