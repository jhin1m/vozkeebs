import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import type {KeyboardEvent} from 'react';
import {Form, useNavigation} from 'react-router';
import type {ActionResult} from '../../lib/admin-action';
import {FIELDS, isWideField} from '../../lib/fields';
import {adminImageUrl} from '../../lib/image-url';
import type {ReviewView} from '../../lib/review-view';
import {timeText} from '../../lib/time-text';
import {AdminField} from './admin-field';

/** Enter trong ô chữ sẽ bấm nút Nhận, tức là đăng lên web khi chưa xem hết. */
const ignoreEnter = (event: KeyboardEvent<HTMLFormElement>) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
};

export function ReviewCard({item, kindLabel, result}: {item: ReviewView; kindLabel: string; result: ActionResult | undefined}) {
  const navigation = useNavigation();
  const sending = navigation.formData?.get('id') === String(item.id) ? navigation.formData.get('intent') : null;
  const isBusy = navigation.state !== 'idle';
  const errors = result && !result.ok && result.id === String(item.id) ? result.fields : {};
  return (
    <Card>
      <Form method="post" preventScrollReset onKeyDown={ignoreEnter}>
        <input type="hidden" name="id" value={item.id} />
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>{item.title}</Heading>
            <Text color="secondary">{kindLabel}{item.isNew ? ', mục mới' : ''}, gửi lúc {timeText(item.createdAt)}</Text>
            {item.target && <Link href={item.target.href}>{item.target.label}</Link>}
          </VStack>
          {item.flags.length > 0 && <Banner status="warning" title="Cần xem kỹ" description={item.flags.join('. ')} />}
          {item.facts.length > 0 && (
            <MetadataList>
              {item.facts.map(fact => (
                <MetadataListItem key={fact.label + fact.text} label={fact.label}>
                  {fact.href ? <Link href={fact.href} isExternalLink newTabLabel="(mở tab mới)">{fact.text}</Link> : fact.text}
                </MetadataListItem>
              ))}
            </MetadataList>
          )}
          {item.fields.length > 0 && (
            <ul className={item.fields.some(field => field.current !== null) ? 'admin-compare' : 'admin-form-grid'}>
              {item.fields.map(field => (
                <li key={field.name} className={isWideField(field.name) || FIELDS[field.name].input === 'flag' ? 'is-wide' : undefined}>
                  {field.current !== null && <p className="admin-current"><span>Đang có</span>{field.current}</p>}
                  <section>
                    <AdminField name={field.name} label={field.label} value={field.value} error={errors[field.name]} />
                    {field.evidence && <blockquote className="admin-evidence">{field.evidence}</blockquote>}
                  </section>
                </li>
              ))}
            </ul>
          )}
          {item.photoMode && <PhotoChoice item={item} isCover={item.photoMode === 'cover'} />}
          <HStack gap={2} wrap="wrap">
            {item.approveLabel && <Button type="submit" name="intent" value="approve" variant="primary" label={item.approveLabel} isDisabled={isBusy} isLoading={sending === 'approve'} />}
            <Button type="submit" name="intent" value="reject" label={item.rejectLabel} isDisabled={isBusy} isLoading={sending === 'reject'} />
          </HStack>
        </VStack>
      </Form>
    </Card>
  );
}

function PhotoChoice({item, isCover}: {item: ReviewView; isCover: boolean}) {
  return (
    <fieldset className="admin-choices">
      <legend>{isCover ? 'Chọn ảnh bìa' : 'Chọn ảnh để nhận'}</legend>
      {isCover && (
        <label className="admin-choice-none">
          <input type="radio" name="photo" value="" defaultChecked />
          {item.isNew ? 'Không dùng ảnh nào' : 'Giữ ảnh bìa đang có'}
        </label>
      )}
      {item.photos.map((photo, i) => (
        <label key={photo.largeFile}>
          <img src={adminImageUrl(photo.smallFile)} width={photo.width} height={photo.height} alt="" loading="lazy" />
          <span><input type={isCover ? 'radio' : 'checkbox'} name="photo" value={photo.largeFile} defaultChecked={!isCover} /> Ảnh {i + 1}</span>
        </label>
      ))}
    </fieldset>
  );
}
