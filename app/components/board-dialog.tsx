import {Button} from '@astryxdesign/core/Button';
import {Dialog} from '@astryxdesign/core/Dialog';
import {Layout, LayoutContent, LayoutHeader} from '@astryxdesign/core/Layout';
import {useEffect, useRef} from 'react';
import {type BoardSummary, shortName} from '../lib/board-summary';
import {boardPath, submitPath} from '../lib/links';
import {useBoardDetails} from '../lib/use-board-details';
import {BoardInfo} from './board-info';
import {Gallery, type GalleryPhoto} from './photo';

/**
 * Trong lúc chờ dữ liệu thì dùng các ảnh nhỏ đã có ở danh sách. Phải là cùng một `Gallery` từ đầu tới cuối:
 * ảnh đang phóng ra mà bị thay bằng phần tử khác thì trình duyệt bỏ luôn hiệu ứng.
 */
const listPhotos = ({cover, secondPhoto}: BoardSummary): GalleryPhoto[] =>
  [cover, secondPhoto].filter(file => file !== null).map(file => ({largeFile: file, smallFile: file, width: 3, height: 2, author: null, sourceUrl: null}));

/** Đưa focus vào nội dung trang mà không cuộn. */
const focusMain = () => {
  const main = document.querySelector('main');
  if (!main) return;
  main.tabIndex = -1;
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), {once: true});
  main.focus({preventScroll: true});
};

/** Xem nhanh tại chỗ. Mở ra là có ngay thông tin của danh sách, phần còn lại tải sau. */
export function BoardDialog({board, onClose}: {board: BoardSummary | null; onClose: (isScrolled: boolean) => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // Sang trang khi hộp còn mở thì Astryx trả focus cho phần tử có cùng thứ tự Tab với thẻ đã bấm. Ở trang mới đó thường là link
  // gần chân trang, và trang bị cuộn xuống theo. Astryx chỉ làm vậy khi focus đang bị mất, nên đặt focus trước nó.
  useEffect(() => {
    const element = dialog.current;
    return () => { if (element?.open && !element.isConnected) focusMain(); };
  }, []);
  const close = () => onClose((body.current?.scrollTop ?? 0) > 0);
  const path = board && boardPath(board.slug);
  const {details: full, hasFailed, retry} = useBoardDetails(board?.slug ?? null);
  return (
    <Dialog ref={dialog} isOpen={!!board} onOpenChange={isOpen => { if (!isOpen) close(); }} className="quick-view" width="min(760px, 94vw)" maxHeight="90dvh" padding={4} aria-label={board ? shortName(board.name) : undefined}>
      {board && path && (
        <Layout
          header={<LayoutHeader hasDivider><div className="dialog-bar"><Button label="Mở trang riêng" href={path} /><Button label="Đóng" onClick={close} /></div></LayoutHeader>}
          content={
            <LayoutContent ref={body}>
              <article className="detail" aria-busy={!full && !hasFailed}>
                <Gallery key={board.slug} photos={full?.photos ?? listPhotos(board)} name={board.name} layout={board.layout} topicId={full?.topicId ?? null} />
                <BoardInfo board={full ?? {...board, shipYears: null, notes: [], isRare: false}} heading="h2" pending={full ? undefined : hasFailed ? 'Chưa tải được' : 'Đang tải'} />
                {hasFailed && <p className="load-failed" role="alert">Không tải được hết ảnh và ghi chú. Kiểm tra mạng rồi thử lại. <Button label="Thử lại" size="sm" onClick={retry} /></p>}
                <div><Button label="Gửi ảnh hoặc báo giá" href={submitPath(board.slug)} /></div>
              </article>
            </LayoutContent>
          }
        />
      )}
    </Dialog>
  );
}
