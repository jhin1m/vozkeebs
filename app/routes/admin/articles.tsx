import {Button} from '@astryxdesign/core/Button';
import {EmptyState} from '@astryxdesign/core/EmptyState';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {desc} from 'drizzle-orm';
import {useState} from 'react';
import {Form, redirect, useNavigation} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {getDb} from '../../db/client';
import {articles} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {runAction} from '../../lib/admin-action';
import {createArticle} from '../../lib/article-edit';
import {valueText} from '../../lib/fields';
import {timeText} from '../../lib/time-text';
import type {Route} from './+types/articles';

export const loader = () => getDb().select().from(articles).orderBy(desc(articles.updatedAt)).all()
  .map(a => ({id: a.id, title: a.title, status: valueText('status', a.status), detail: `${a.author}, sửa lúc ${timeText(a.updatedAt)}`}));

export const action = ({request, context}: Route.ActionArgs) => runAction(request, form => {
  throw redirect(`/admin/bai-viet/${createArticle(getDb(), String(form.get('title') ?? ''), context.get(adminContext).email)}`);
});

export default function AdminArticles({loaderData, actionData}: Route.ComponentProps) {
  const [title, setTitle] = useState('');
  const isBusy = useNavigation().state !== 'idle';
  const error = actionData?.fields.title;
  return (
    <VStack gap={4}>
      <ActionNotice result={actionData} />
      <Heading level={1}>Bài viết</Heading>
      <Form method="post">
        <VStack gap={3}>
          <TextInput label="Tiêu đề bài mới" htmlName="title" value={title} onChange={setTitle} width="100%" autoComplete="off" {...(error ? {status: {type: 'error' as const, message: error}} : {})} />
          <HStack><Button type="submit" variant="primary" label="Tạo bài nháp" isDisabled={isBusy} /></HStack>
        </VStack>
      </Form>
      {!loaderData.length && <EmptyState title="Chưa có bài nào" description="Viết tiêu đề ở trên để tạo bài đầu tiên." />}
      <List hasDividers edge="flush">
        {loaderData.map(a => <ListItem key={a.id} href={`/admin/bai-viet/${a.id}`} label={a.title} description={a.detail} endContent={<Text>{a.status}</Text>} />)}
      </List>
    </VStack>
  );
}
