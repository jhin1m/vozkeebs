import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {type KeyboardEvent, useEffect, useRef} from 'react';
import {Form, useBeforeUnload, useBlocker, useNavigation} from 'react-router';
import type {ActionResult} from '../../lib/admin-action';
import {FIELDS, isWideField} from '../../lib/fields';
import {adminImageUrl} from '../../lib/image-url';
import type {ReviewView} from '../../lib/review-view';
import {timeText} from '../../lib/time-text';
import {AdminField} from './admin-field';
import {ColorwayReview} from './colorway-review';
import {IntroField} from './intro-field';

/** Enter trong ô chữ sẽ bấm nút đầu tiên, tức là đăng lên web khi chưa xem hết. */
const ignoreEnter = (event: KeyboardEvent<HTMLFormElement>) => {
  if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
};

const FACTS_TITLE: Record<ReviewView['kind'], string> = {
  crawl: 'Giá và nơi bán ghi trong bài', profile: 'Nguồn để đối chiếu', price: 'Chi tiết báo giá', photo: 'Chi tiết', sheet: 'Chi tiết', colorway: 'Chi tiết',
};

/** Hỏi lại trước khi rời mục đang sửa dở. Gửi form thì không hỏi. */
const useUnsavedGuard = (result: ActionResult | undefined) => {
  const isDirty = useRef(false);
  useEffect(() => { if (result && !result.ok) isDirty.current = true; }, [result]);
  useBeforeUnload(event => { if (isDirty.current) event.preventDefault(); });
  const blocker = useBlocker(() => isDirty.current && !window.confirm('Phần vừa sửa chưa được đăng. Rời mục này?'));
  useEffect(() => { if (blocker.state === 'blocked') blocker.reset(); }, [blocker]);
  return {onInput: () => { isDirty.current = true; }, onSubmit: () => { isDirty.current = false; }};
};

/** Một đề xuất mở ra để xem, sửa rồi đăng hoặc từ chối. `formUrl` trỏ về chính mục này, để xử lý xong thì trang mở mục kế tiếp. */
export function ReviewDetail({item, formUrl, result}: {item: ReviewView; formUrl: string; result: ActionResult | undefined}) {
  const navigation = useNavigation();
  const sending = navigation.formData?.get('id') === String(item.id) ? navigation.formData.get('intent') : null;
  const isBusy = navigation.state !== 'idle';
  const isOwnResult = result?.id === String(item.id);
  const errors = result && !result.ok && isOwnResult ? result.fields : {};
  const guard = useUnsavedGuard(isOwnResult ? result : undefined);

  // Mục này vừa thay chỗ mục đã xử lý: đưa người dùng về đầu mục, vì nút vừa bấm nằm ở cuối.
  const heading = useRef<HTMLHeadingElement>(null);
  const isNextItem = useRef(!!result?.ok);
  useEffect(() => {
    if (!isNextItem.current) return;
    window.scrollTo(0, 0);
    heading.current?.focus({preventScroll: true});
  }, []);

  return (
    <Form method="post" action={formUrl} preventScrollReset onKeyDown={ignoreEnter} {...guard}>
      <input type="hidden" name="id" value={item.id} />
      <VStack gap={5}>
        <VStack gap={2}>
          <Heading level={2} ref={heading} tabIndex={-1}>{item.title}</Heading>
          <Text>{item.purpose}</Text>
          <HStack gap={4} wrap="wrap">
            {item.original && <Link href={item.original.href} isExternalLink newTabLabel="(mở tab mới)">{item.original.label}</Link>}
            {item.target && <Link href={item.target.href}>{item.target.label}</Link>}
            <Text color="secondary">Vào hàng chờ lúc {timeText(item.createdAt)}</Text>
          </HStack>
        </VStack>
        {item.flags.length > 0 && <Banner status="warning" title="Kiểm tra trước khi đăng" description={<ul className="admin-flags">{item.flags.map(flag => <li key={flag}>{flag}</li>)}</ul>} />}
        {item.photoMode && <PhotoChoice item={item} isCover={item.photoMode === 'cover'} />}
        {item.colorRows && <ColorwayReview rows={item.colorRows} current={item.fields.find(field => field.name === 'colorway')?.current ?? null} error={errors.colorway} />}
        {!item.colorRows && item.fields.length > 0 && (
          <ul className="admin-form-grid">
            {item.fields.map(field => (
              <li key={field.name} className={isWideField(field.name) || FIELDS[field.name].input === 'flag' ? 'is-wide' : undefined}>
                {field.name === 'intro'
                  ? <IntroField value={String(field.value ?? '')} error={errors.intro} />
                  : <AdminField name={field.name} label={field.label} value={field.value} error={errors[field.name]} />}
                {field.evidence && <p className="admin-note"><span>Câu gốc trong bài</span>{field.evidence}</p>}
                {field.current !== null && <p className="admin-note"><span>Trên web đang là</span>{field.current}</p>}
              </li>
            ))}
          </ul>
        )}
        {item.facts.length > 0 && (
          <Collapsible trigger={`${FACTS_TITLE[item.kind]} (${item.facts.length})`} defaultIsOpen={item.kind !== 'crawl' && item.kind !== 'profile'}>
            <MetadataList>
              {item.facts.map(fact => (
                <MetadataListItem key={fact.label + fact.text} label={fact.label}>
                  {fact.href ? <Link href={fact.href} isExternalLink newTabLabel="(mở tab mới)">{fact.text}</Link> : fact.text}
                </MetadataListItem>
              ))}
            </MetadataList>
          </Collapsible>
        )}
      </VStack>
      <footer className="admin-actions">
        {item.approveLabel && <Button type="submit" name="intent" value="approve" variant="primary" label={item.approveLabel} isDisabled={isBusy} isLoading={sending === 'approve'} />}
        <Button type="submit" name="intent" value="reject" label={item.rejectLabel} isDisabled={isBusy} isLoading={sending === 'reject'} />
      </footer>
    </Form>
  );
}

function PhotoChoice({item, isCover}: {item: ReviewView; isCover: boolean}) {
  return (
    <fieldset className="admin-choices">
      <legend>{isCover ? 'Chọn ảnh bìa' : 'Chọn ảnh để đăng'}</legend>
      {item.photos.map((photo, i) => (
        <label key={photo.largeFile}>
          <img src={adminImageUrl(photo.smallFile)} width={photo.width} height={photo.height} alt="" loading="lazy" />
          <span><input type={isCover ? 'radio' : 'checkbox'} name="photo" value={photo.largeFile} defaultChecked={!isCover} /> Ảnh {i + 1}</span>
        </label>
      ))}
      {isCover && (
        <label className="admin-choice-none">
          <input type="radio" name="photo" value="" defaultChecked />
          {item.isNew ? 'Không dùng ảnh nào' : 'Giữ ảnh bìa đang có'}
        </label>
      )}
    </fieldset>
  );
}
