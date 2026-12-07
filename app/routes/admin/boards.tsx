import {Heading} from '@astryxdesign/core/Heading';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {asc, isNotNull} from 'drizzle-orm';
import {useState} from 'react';
import {getDb} from '../../db/client';
import {boards, images} from '../../db/schema';
import {layoutLabel} from '../../lib/layouts';
import {rangeText, toRange} from '../../lib/price';
import {searchBoards} from '../../lib/search';
import type {Route} from './+types/boards';

export const loader = () => {
  const db = getDb();
  const withPhoto = new Set(db.selectDistinct({id: images.boardId}).from(images).where(isNotNull(images.boardId)).all().map(r => r.id));
  return db.select().from(boards).orderBy(asc(boards.name)).all().map(b => ({
    id: b.id, name: b.name, maker: b.maker, mounting: b.mounting, layout: b.layout, price: rangeText(toRange(b.marketMin, b.marketMax)),
    state: [b.isHidden && 'Đang ẩn', !withPhoto.has(b.id) && 'Chưa có ảnh'].filter(Boolean).join(', '),
  }));
};

export default function AdminBoards({loaderData}: Route.ComponentProps) {
  const [query, setQuery] = useState('');
  const found = searchBoards(loaderData, query);
  return (
    <VStack gap={4}>
      <Heading level={1}>Phím</Heading>
      <TextInput label="Tìm phím" isLabelHidden type="search" placeholder="Tên, maker hoặc mounting" value={query} onChange={setQuery} width="100%" />
      <Text aria-live="polite">{found.length} phím</Text>
      <List hasDividers edge="flush">
        {found.map(b => (
          <ListItem key={b.id} href={`/admin/phim/${b.id}`} label={b.name} description={[b.maker, layoutLabel[b.layout], b.state].filter(Boolean).join(', ')} endContent={<Text>{b.price}</Text>} />
        ))}
      </List>
    </VStack>
  );
}
