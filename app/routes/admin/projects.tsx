import {Heading} from '@astryxdesign/core/Heading';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {getDb} from '../../db/client';
import {projects} from '../../db/schema';
import {valueText} from '../../lib/fields';
import {projectStateText, sortProjects, vietnamToday} from '../../lib/project-state';
import type {Route} from './+types/projects';

export const loader = () => {
  const today = vietnamToday();
  return sortProjects(getDb().select().from(projects).all(), today).map(p => ({
    id: p.id, name: p.name, state: projectStateText(p, today),
    detail: [p.kind, valueText('category', p.category), p.author, p.isHidden && 'Đang ẩn'].filter(Boolean).join(', '),
  }));
};

export default function AdminProjects({loaderData}: Route.ComponentProps) {
  return (
    <VStack gap={4}>
      <Heading level={1}>IC / GB</Heading>
      <Text>{loaderData.length} mục</Text>
      <List hasDividers edge="flush">
        {loaderData.map(p => <ListItem key={p.id} href={`/admin/ic-gb/${p.id}`} label={p.name} description={p.detail} endContent={<Text>{p.state}</Text>} />)}
      </List>
    </VStack>
  );
}
