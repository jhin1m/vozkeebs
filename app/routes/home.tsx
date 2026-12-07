import {Heading} from '@astryxdesign/core/Heading';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {listBoards} from '../db/boards';
import {getDb} from '../db/client';
import {layoutLabel} from '../lib/layouts';
import {rangeText} from '../lib/price';
import {searchBoards} from '../lib/search';
import type {Route} from './+types/home';

export const meta: Route.MetaFunction = () => [
  {title: 'vozkeebs'},
  {name: 'description', content: 'Tìm phím cơ custom, xem giá retail và giá chợ.'},
];

export const loader = () => ({
  boards: listBoards(getDb()).map(({slug, name, maker, mounting, layout, retail, market}) => ({slug, name, maker, mounting, layout, price: rangeText(market ?? retail)})),
});

export default function Home({loaderData}: Route.ComponentProps) {
  const [query, setQuery] = useState('');
  const found = searchBoards(loaderData.boards, query);
  return (
    <VStack as="main" gap={4} padding={4} maxWidth={960}>
      <Heading level={1}>Gõ tên phím bạn đang săn</Heading>
      <TextInput label="Tìm phím" isLabelHidden type="search" size="lg" placeholder="kohaku, geonworks, top mount" value={query} onChange={setQuery} />
      <Text aria-live="polite">{found.length} phím</Text>
      <List hasDividers edge="flush">
        {found.map(b => (
          <ListItem key={b.slug} href={`/phim/${b.slug}`} label={b.name} description={`${b.maker}, ${layoutLabel[b.layout]}`} endContent={<Text>{b.price}</Text>} />
        ))}
      </List>
    </VStack>
  );
}
