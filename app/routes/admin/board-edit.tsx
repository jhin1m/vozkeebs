import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {desc, eq} from 'drizzle-orm';
import {data, Form, useNavigation} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {AdminField} from '../../components/admin/admin-field';
import {EntityForm, EntityHeader, type FieldGroup} from '../../components/admin/entity-form';
import {PhotoManager} from '../../components/admin/photo-manager';
import {getDb} from '../../db/client';
import {boards, PRICE_SOURCES, pricePoints} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {readId, runAction} from '../../lib/admin-action';
import {addPrice, imagesOf} from '../../lib/edit';
import {editEntity} from '../../lib/entity-action';
import {type FieldName, readFields, SPEC_FIELDS, valueText} from '../../lib/fields';
import {rangeText, toRange} from '../../lib/price';
import {vietnamToday} from '../../lib/project-state';
import {MAX_PHOTOS} from '../../lib/upload-limits';
import type {Route} from './+types/board-edit';

const GROUPS: FieldGroup[] = [
  {title: 'Thông tin chính', names: ['name', 'maker', 'layout', 'mounting', 'shipYears', 'topicId', 'retailMin', 'retailMax', 'notes', 'isRare']},
  {title: 'Thông số thêm', names: SPEC_FIELDS},
  {title: 'Giới thiệu và video', names: ['intro', 'videos']},
  {title: 'Hiển thị', names: ['isHidden']},
];
const INFO = GROUPS.flatMap(group => group.names);
const PRICE = ['marketMin', 'marketMax', 'observedOn', 'evidenceUrl'] as const satisfies FieldName[];
const SOURCE_LABEL: Record<(typeof PRICE_SOURCES)[number], string> = {sheet: 'sheet', submission: 'người gửi', admin: 'admin'};

export const loader = ({params}: Route.LoaderArgs) => {
  const db = getDb();
  const board = db.select().from(boards).where(eq(boards.id, readId(params.id))).get();
  if (!board) throw data(null, {status: 404});
  return {
    board, photos: imagesOf(db, 'board', board.id), today: vietnamToday(),
    prices: db.select().from(pricePoints).where(eq(pricePoints.boardId, board.id)).orderBy(desc(pricePoints.observedOn), desc(pricePoints.id)).all(),
  };
};

export const action = ({request, params, context}: Route.ActionArgs) => runAction(request, (form, intent) => {
  const {email} = context.get(adminContext);
  const id = readId(params.id);
  if (intent !== 'price') return editEntity(getDb(), 'board', id, INFO, form, email);
  const {isCurrent} = addPrice(getDb(), id, readFields(form, PRICE), email);
  return isCurrent ? 'Đã thêm mốc giá, giá chợ đổi theo mốc này.' : 'Đã thêm vào lịch sử. Giá chợ giữ nguyên vì đang có mốc mới hơn.';
}, {images: MAX_PHOTOS});

export default function BoardEdit({loaderData: {board, photos, prices, today}, actionData}: Route.ComponentProps) {
  const isBusy = useNavigation().state !== 'idle';
  const errors = actionData?.intent === 'price' ? actionData.fields : {};
  return (
    <VStack gap={5}>
      <ActionNotice result={actionData} />
      <EntityHeader type="board" id={board.id} name={board.name} back={{href: '/admin/phim', label: 'Tất cả phím'}} publicUrl={board.isHidden ? null : `/phim/${board.slug}`} />
      <section className="admin-columns">
        <EntityForm key={board.id} groups={GROUPS} values={board} result={actionData} />
        <VStack gap={6}>
          <VStack gap={4}>
            <Heading level={2}>Giá chợ: {rangeText(toRange(board.marketMin, board.marketMax))}</Heading>
            <Form key={prices.length} method="post" preventScrollReset>
              <input type="hidden" name="intent" value="price" />
              <VStack gap={4}>
                <Text color="secondary">Mốc giá đã ghi không sửa được. Ghi nhầm thì khôi phục trong nhật ký hoặc thêm mốc đúng.</Text>
                <ul className="admin-form-grid">
                  {PRICE.map(name => <li key={name}><AdminField name={name} value={name === 'observedOn' ? today : null} error={errors[name]} /></li>)}
                </ul>
                <Button type="submit" label="Thêm mốc giá" isDisabled={isBusy} />
              </VStack>
            </Form>
            {prices.length > 0 && (
              <ol className="admin-prices">
                {prices.map(p => (
                  <li key={p.id}>
                    <span>{valueText('observedOn', p.observedOn)}</span>
                    <strong>{rangeText([p.marketMin, p.marketMax])}</strong>
                    <span>{p.evidenceUrl ? <a href={p.evidenceUrl} target="_blank" rel="noreferrer">{SOURCE_LABEL[p.source]}</a> : SOURCE_LABEL[p.source]}</span>
                  </li>
                ))}
              </ol>
            )}
          </VStack>
          <PhotoManager photos={photos} subject={board.name} />
        </VStack>
      </section>
    </VStack>
  );
}
