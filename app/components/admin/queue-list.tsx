import {AlertDialog} from '@astryxdesign/core/AlertDialog';
import {Button} from '@astryxdesign/core/Button';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Icon} from '@astryxdesign/core/Icon';
import {List, ListItem} from '@astryxdesign/core/List';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {useNavigation, useSubmit} from 'react-router';
import {adminImageUrl} from '../../lib/image-url';
import type {QueueGroup, QueueGroupKey} from '../../lib/review-queue';

type Titles = Record<QueueGroupKey, {title: string; hint: string}>;
interface Props { groups: QueueGroup[]; titles: Titles; selectedId: number | null; itemUrl: (id: number) => string; formUrl: string }

/** Cột danh sách của hàng chờ: mỗi đề xuất một dòng, chia nhóm theo độ gấp. */
export function QueueList({groups, titles, selectedId, itemUrl, formUrl}: Props) {
  return (
    <VStack gap={4}>
      {groups.map(group => (
        <Group key={group.key} group={group} {...titles[group.key]} selectedId={selectedId} itemUrl={itemUrl} formUrl={formUrl} />
      ))}
    </VStack>
  );
}

function Group({group: {key, rows}, title, hint, selectedId, itemUrl, formUrl}: Omit<Props, 'groups' | 'titles'> & {group: QueueGroup; title: string; hint: string}) {
  const hasSelected = rows.some(row => row.id === selectedId);
  const [isOpen, setIsOpen] = useState(key !== 'closed' || hasSelected);
  const [hadSelected, setHadSelected] = useState(hasSelected);
  // Duyệt lần lượt tới nhóm đang gập thì mở nó ra, để luôn thấy mình đang ở đâu.
  if (hasSelected !== hadSelected) {
    setHadSelected(hasSelected);
    if (hasSelected) setIsOpen(true);
  }
  return (
    <Collapsible trigger={`${title} (${rows.length})`} isOpen={isOpen} onOpenChange={setIsOpen}>
      <VStack gap={2}>
        <Text color="secondary">{hint}</Text>
        {key === 'closed' && <RejectAll ids={rows.map(row => row.id)} formUrl={formUrl} />}
        <List density="compact">
          {rows.map(row => (
            <ListItem key={row.id} href={itemUrl(row.id)} isSelected={row.id === selectedId} label={row.title} description={row.detail}
              startContent={row.photo ? <img className="admin-thumb" src={adminImageUrl(row.photo)} alt="" loading="lazy" /> : <span className="admin-thumb" />}
              endContent={row.hasWarning ? <Icon icon="warning" color="warning" size="sm" label="Cần kiểm tra" /> : undefined} />
          ))}
        </List>
      </VStack>
    </Collapsible>
  );
}

function RejectAll({ids, formUrl}: {ids: number[]; formUrl: string}) {
  const [isAsking, setIsAsking] = useState(false);
  const submit = useSubmit();
  const isBusy = useNavigation().state !== 'idle';
  const reject = () => {
    setIsAsking(false);
    void submit({intent: 'reject-closed', ids: ids.join()}, {method: 'post', action: formUrl});
  };
  return (
    <>
      <Button size="sm" label={`Từ chối cả ${ids.length} mục`} onClick={() => setIsAsking(true)} isDisabled={isBusy} />
      <AlertDialog isOpen={isAsking} onOpenChange={setIsAsking} title={`Từ chối ${ids.length} mục đã đóng?`}
        description="Các mục này rời hàng chờ và không lên web. Lấy lại được từng mục trong Nhật ký, nhưng ảnh kèm theo bị xoá hẳn."
        actionLabel={`Từ chối ${ids.length} mục`} cancelLabel="Để lại" onAction={reject} />
    </>
  );
}
