import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {Pagination} from '@astryxdesign/core/Pagination';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {inArray} from 'drizzle-orm';
import {type FormEvent, useEffect, useRef} from 'react';
import {type ShouldRevalidateFunction, useFetcher} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {getDb} from '../../db/client';
import {articles, boards, projects, reviewItems} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {readId, readPage, runAction} from '../../lib/admin-action';
import {AUDIT_ACTIONS, type AuditAction, listAudit} from '../../lib/audit';
import {describeChanges} from '../../lib/fields';
import {adminImageUrl} from '../../lib/image-url';
import {canRestore, restoreEntry} from '../../lib/restore';
import {describeItem} from '../../lib/review-view';
import {timeText} from '../../lib/time-text';
import type {Route} from './+types/log';

const PAGE_SIZE = 30;

const readEntityFilter = (url: string) => {
  const params = new URL(url).searchParams;
  const type = (['board', 'project', 'article'] as const).find(t => t === params.get('loai'));
  return type ? {type, id: readId(params.get('id'))} : undefined;
};

export const loader = ({request}: Route.LoaderArgs) => {
  const db = getDb();
  const entity = readEntityFilter(request.url);
  const page = readPage(request.url);
  const {entries, total} = listAudit(db, {...(entity ? {entity} : {}), limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE});
  const idsOf = (type: string) => entries.filter(e => e.entityType === type).map(e => e.entityId);
  const boardNames = new Map(db.select({id: boards.id, name: boards.name}).from(boards).where(inArray(boards.id, idsOf('board'))).all().map(b => [b.id, b.name]));
  const projectNames = new Map(db.select({id: projects.id, name: projects.name}).from(projects).where(inArray(projects.id, idsOf('project'))).all().map(p => [p.id, p.name]));
  const articleNames = new Map(db.select({id: articles.id, name: articles.title}).from(articles).where(inArray(articles.id, idsOf('article'))).all().map(a => [a.id, a.name]));
  const reviewNames = new Map(db.select().from(reviewItems).where(inArray(reviewItems.id, idsOf('review'))).all().map(item => [item.id, describeItem(db, item).title]));
  const targetOf = (type: string, id: number) => {
    if (type === 'board') return {name: boardNames.get(id) ?? `Phím ${id}`, href: `/admin/phim/${id}`};
    if (type === 'project') return {name: projectNames.get(id) ?? `IC/GB ${id}`, href: `/admin/ic-gb/${id}`};
    if (type === 'article') return {name: articleNames.get(id) ?? `Bài viết ${id}`, href: `/admin/bai-viet/${id}`};
    if (type === 'settings') return {name: 'Tỷ giá', href: '/admin/ty-gia'};
    return {name: reviewNames.get(id) ?? `Đề xuất ${id}`, href: null};
  };
  return {
    entity: entity ? {...entity, name: targetOf(entity.type, entity.id).name} : null, page, total,
    entries: entries.map(e => ({
      id: e.id, actor: e.actor, at: e.createdAt, action: AUDIT_ACTIONS[e.action as AuditAction] ?? e.action,
      target: targetOf(e.entityType, e.entityId),
      // Đề xuất chỉ đổi trạng thái, và tên thao tác đã nói điều đó.
      changes: e.entityType === 'review' ? [] : describeChanges(e.before, e.after),
      canRestore: canRestore(e),
      restoreLabel: e.entityType === 'review' ? 'Đưa lại vào mục chờ duyệt' : 'Khôi phục giá trị trước',
    })),
  };
};

export const action = ({request, context}: Route.ActionArgs) => runAction(request, form => {
  restoreEntry(getDb(), readId(form.get('id')), context.get(adminContext).email);
  return 'Đã khôi phục. Muốn đảo lại thì tải lại trang, lần khôi phục này nằm ở đầu nhật ký.';
});

/** Danh sách đứng yên sau khi khôi phục. Nếu dòng mới chen lên đầu, nút của nó nằm đúng dưới con trỏ và cú bấm tiếp theo đảo ngược lần vừa rồi. */
export const shouldRevalidate: ShouldRevalidateFunction = ({formMethod, defaultShouldRevalidate}) =>
  (formMethod && formMethod !== 'GET' ? false : defaultShouldRevalidate);

function Restore({id, label}: {id: number; label: string}) {
  const fetcher = useFetcher<typeof action>();
  const isDone = fetcher.data?.ok ?? false;
  // Cú bấm thứ hai có thể tới trước khi nút kịp khoá; nếu gửi đi, câu báo lỗi của nó thay mất câu báo thành công.
  const isSent = useRef(false);
  const sendOnce = (event: FormEvent) => {
    if (isSent.current) event.preventDefault();
    isSent.current = true;
  };
  useEffect(() => {
    if (fetcher.state === 'idle' && !isDone) isSent.current = false;
  }, [fetcher.state, isDone]);
  return (
    <fetcher.Form method="post" onSubmit={sendOnce}>
      <VStack gap={2} align="start">
        <input type="hidden" name="id" value={id} />
        <Button type="submit" size="sm" label={isDone ? 'Đã khôi phục' : label} isDisabled={isDone || fetcher.state !== 'idle'} isLoading={fetcher.state !== 'idle'} />
        <ActionNotice result={fetcher.data} />
      </VStack>
    </fetcher.Form>
  );
}

const Photos = ({files}: {files: string[] | undefined}) => !!files?.length && (
  <ul>{files.map(file => <li key={file}><img src={adminImageUrl(file)} alt="" loading="lazy" /></li>)}</ul>
);

export default function Log({loaderData: {entity, entries, page, total}, actionData}: Route.ComponentProps) {
  const pageUrl = (p: number) => `/admin/nhat-ky?${new URLSearchParams({...(entity ? {loai: entity.type, id: String(entity.id)} : {}), trang: String(p)})}`;
  return (
    <VStack gap={4}>
      <ActionNotice result={actionData} />
      <VStack gap={1}>
        <Heading level={1}>{entity ? `Nhật ký: ${entity.name}` : 'Nhật ký'}</Heading>
        <Text color="secondary">Mọi thay đổi trên web, mới nhất trước. Sửa nhầm thì bấm nút khôi phục ở dòng đó.</Text>
      </VStack>
      {entity && <Link href="/admin/nhat-ky">Xem toàn bộ nhật ký</Link>}
      {!entries.length && <EmptyState title="Chưa có thay đổi nào" />}
      {entries.map(entry => (
        <Card key={entry.id}>
          <VStack gap={3}>
            <VStack gap={1}>
              <Heading level={2}>{entry.target.href ? <Link href={entry.target.href}>{entry.target.name}</Link> : entry.target.name}</Heading>
              <Text color="secondary">{entry.action}, {entry.actor}, {timeText(entry.at)}</Text>
            </VStack>
            {entry.changes.length > 0 && (
              <Collapsible trigger={`Xem thay đổi: ${entry.changes.map(change => change.label).join(', ')}`} defaultIsOpen={false}><table className="admin-changes">
                <thead><tr><th scope="col">Mục</th><th scope="col">Trước</th><th scope="col">Sau</th></tr></thead>
                <tbody>
                  {entry.changes.map(change => (
                    <tr key={change.label}><th scope="row">{change.label}</th><td>{change.before ?? '–'}<Photos files={change.photos?.before} /></td><td>{change.after ?? '–'}<Photos files={change.photos?.after} /></td></tr>
                  ))}
                </tbody>
              </table></Collapsible>
            )}
            {entry.canRestore && <Restore id={entry.id} label={entry.restoreLabel} />}
          </VStack>
        </Card>
      ))}
      {total > PAGE_SIZE && <Pagination label="Trang" page={page} totalItems={total} pageSize={PAGE_SIZE} onChange={() => {}} getPageHref={pageUrl} />}
    </VStack>
  );
}
