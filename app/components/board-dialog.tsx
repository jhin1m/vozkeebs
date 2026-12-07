import {Button} from '@astryxdesign/core/Button';
import {Dialog} from '@astryxdesign/core/Dialog';
import {useEffect} from 'react';
import {useFetcher} from 'react-router';
import {type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath, submitPath} from '../lib/links';
import type {loader} from '../routes/board';
import {BoardInfo} from './board-info';
import {Cover, Gallery} from './photo';

/** Xem nhanh tại chỗ. Dữ liệu lấy từ chính trang của phím đó. */
export function BoardDialog({board, onClose}: {board: BoardSummary | null; onClose: () => void}) {
  const fetcher = useFetcher<typeof loader>();
  const path = board && boardPath(board.slug);
  useEffect(() => { if (path) void fetcher.load(path); }, [path]);
  const full = fetcher.data?.board.slug === board?.slug ? fetcher.data?.board : undefined;
  return (
    <Dialog isOpen={!!board} onOpenChange={isOpen => { if (!isOpen) onClose(); }} width="min(760px, 94vw)" maxHeight="90dvh" padding={4} aria-label={board ? shortName(board.name) : undefined}>
      {board && path && <>
        <div className="dialog-bar"><Button label="Mở trang riêng" href={path} /><Button label="Đóng" onClick={onClose} /></div>
        <article className="detail" aria-busy={!full}>
          {full
            ? <Gallery key={board.slug} photos={full.photos} name={full.name} layout={full.layout} topicId={full.topicId} />
            : <div className="gallery"><Cover file={board.cover} alt={board.name} layout={board.layout} isEager /></div>}
          {full ? <BoardInfo board={full} heading="h2" /> : <h2>{board.name}</h2>}
          <div><Button label="Gửi ảnh hoặc báo giá" href={submitPath(board.slug)} /></div>
        </article>
      </>}
    </Dialog>
  );
}
