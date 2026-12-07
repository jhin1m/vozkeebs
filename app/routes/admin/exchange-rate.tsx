import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Form, useNavigation} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {AdminField} from '../../components/admin/admin-field';
import {getDb} from '../../db/client';
import {adminContext} from '../../lib/access';
import {runAction} from '../../lib/admin-action';
import {readExchangeRate, saveExchangeRate} from '../../lib/exchange-rate';
import {readFields} from '../../lib/fields';
import {timeText} from '../../lib/time-text';
import type {Route} from './+types/exchange-rate';

export const loader = () => ({rate: readExchangeRate(getDb())});

export const action = ({request, context}: Route.ActionArgs) => runAction(request, form =>
  saveExchangeRate(getDb(), readFields(form, ['vndPerUsd']), context.get(adminContext).email) ? 'Đã lưu tỷ giá.' : 'Tỷ giá không đổi.');

export default function ExchangeRate({loaderData: {rate}, actionData}: Route.ComponentProps) {
  return (
    <VStack gap={4} align="start">
      <ActionNotice result={actionData} />
      <Link href="/admin">Về hàng chờ</Link>
      <Heading level={1}>Tỷ giá</Heading>
      <Text>Dùng để đổi báo giá bằng VND sang USD lúc nhận. Báo giá đã gửi giữ tỷ giá cũ.</Text>
      <Text color="secondary">{rate ? `Cập nhật lúc ${timeText(rate.updatedAt)}.` : 'Chưa có tỷ giá nên form chỉ nhận USD.'}</Text>
      <Form method="post">
        <VStack gap={4} align="start">
          <AdminField name="vndPerUsd" value={rate?.vndPerUsd ?? null} error={actionData?.fields.vndPerUsd} />
          <Button type="submit" variant="primary" label="Lưu tỷ giá" isDisabled={useNavigation().state !== 'idle'} />
        </VStack>
      </Form>
    </VStack>
  );
}
