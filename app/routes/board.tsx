import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {data} from 'react-router';
import {findBoard} from '../db/boards';
import {getDb} from '../db/client';
import {imageUrl} from '../lib/image-url';
import {layoutDrawingUrl, layoutLabel} from '../lib/layouts';
import {changeText, rangeText} from '../lib/price';
import type {Route} from './+types/board';

export const meta: Route.MetaFunction = ({loaderData}) => [{title: loaderData ? `${loaderData.name} | vozkeebs` : 'Không có phím này | vozkeebs'}];

export const loader = ({params}: Route.LoaderArgs) => {
  const board = findBoard(getDb(), params.slug);
  if (!board) throw data(null, {status: 404});
  const {name, maker, layout, mounting, shipYears, notes, retail, market, change, images: [cover]} = board;
  return {
    name, maker, layout, mounting, shipYears, notes, retail, market, change,
    cover: cover ? {file: cover.largeFile, width: cover.width, height: cover.height, author: cover.author, sourceUrl: cover.sourceUrl} : null,
  };
};

export default function BoardPage({loaderData: b}: Route.ComponentProps) {
  return (
    <VStack as="main" gap={4} padding={4} maxWidth={960}>
      <Link href="/">Tất cả phím</Link>
      <Heading level={1}>{b.name}</Heading>
      <Text>{b.maker}</Text>
      {b.cover
        ? <img src={imageUrl(b.cover.file)} width={b.cover.width} height={b.cover.height} alt={`${b.name} của ${b.maker}`} style={{maxWidth: '100%', height: 'auto'}} />
        : <img src={layoutDrawingUrl(b.layout)} alt={`Hình vẽ layout ${layoutLabel[b.layout]}`} style={{maxWidth: '100%', height: 'auto'}} />}
      {b.cover?.sourceUrl && <Text>Ảnh của {b.cover.author ?? 'designer'}. <Link href={b.cover.sourceUrl} isExternalLink newTabLabel="(mở tab mới)">Xem topic gốc</Link></Text>}
      <MetadataList>
        <MetadataListItem label="Retail">{rangeText(b.retail)}</MetadataListItem>
        <MetadataListItem label="Giá chợ">{rangeText(b.market)}</MetadataListItem>
        <MetadataListItem label="Chênh">{changeText(b.change)}</MetadataListItem>
        <MetadataListItem label="Layout">{layoutLabel[b.layout]}</MetadataListItem>
        <MetadataListItem label="Mounting">{b.mounting ?? 'Chưa rõ'}</MetadataListItem>
        <MetadataListItem label="Trả hàng">{b.shipYears ?? 'Chưa rõ'}</MetadataListItem>
      </MetadataList>
      {b.notes.map(note => <Text key={note}>{note}</Text>)}
    </VStack>
  );
}
