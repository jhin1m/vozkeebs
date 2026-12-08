import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Form, useNavigation} from 'react-router';
import type {ActionResult} from '../../lib/admin-action';
import type {Editable} from '../../lib/edit';
import {type FieldName, isWideField} from '../../lib/fields';
import {AdminField} from './admin-field';

export function EntityHeader({type, id, name, back, publicUrl}: {type: Editable; id: number; name: string; back: {href: string; label: string}; publicUrl: string | null}) {
  return (
    <VStack gap={2}>
      <Link href={back.href}>{back.label}</Link>
      <Heading level={1}>{name}</Heading>
      <HStack gap={4} wrap="wrap">
        {publicUrl ? <Link href={publicUrl} target="_blank">Xem trên web</Link> : <Text color="secondary">Đang ẩn khỏi web</Text>}
        <Link href={`/admin/nhat-ky?loai=${type}&id=${id}`}>Nhật ký của mục này</Link>
      </HStack>
    </VStack>
  );
}

interface EntityFormProps { names: readonly FieldName[]; values: Record<string, unknown> & {updatedAt: string}; result: ActionResult | undefined }

/**
 * Form thông tin chính của phím hoặc IC/GB. Các ô dựng lại khi giá trị đã lưu đổi: thêm giá hay ảnh làm `updatedAt` mới theo,
 * nên ô còn giữ chữ cũ sẽ ghi đè phần người khác vừa duyệt mà không bị báo xung đột.
 */
export function EntityForm(props: EntityFormProps) {
  return <EntityFields key={JSON.stringify(props.names.map(name => props.values[name]))} {...props} />;
}

function EntityFields({names, values, result}: EntityFormProps) {
  const navigation = useNavigation();
  const isSaving = navigation.formData?.get('intent') === 'save';
  const errors = result?.intent === 'save' ? result.fields : {};
  return (
    <Form method="post" preventScrollReset>
      <input type="hidden" name="intent" value="save" />
      <input type="hidden" name="updatedAt" value={values.updatedAt} />
      <VStack gap={4}>
        <Heading level={2}>Thông tin</Heading>
        <ul className="admin-form-grid">
          {names.map(name => (
            <li key={name} className={isWideField(name) ? 'is-wide' : undefined}>
              <AdminField name={name} value={values[name]} error={errors[name]} />
            </li>
          ))}
        </ul>
        <HStack><Button type="submit" variant="primary" label="Lưu thông tin" isDisabled={navigation.state !== 'idle'} isLoading={isSaving} /></HStack>
      </VStack>
    </Form>
  );
}
