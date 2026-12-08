import {Button} from '@astryxdesign/core/Button';
import {isRouteErrorResponse} from 'react-router';
import {MissingKey} from './decor';
import {Signals} from './signals';

export function NotFound() {
  return (
    <main className="wide">
      <section className="band deck">
        <Signals />
        <div className="deck-text">
          <h1>Không có trang này</h1>
          <p>Link có thể đã cũ hoặc gõ nhầm.</p>
          <div><Button label="Xem tất cả phím" variant="primary" href="/" /></div>
        </div>
        <MissingKey />
      </section>
    </main>
  );
}

export function Problem({error}: {error: unknown}) {
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  return (
    <main className="wide problem">
      <h1>Không mở được trang</h1>
      <p>Kiểm tra mạng rồi tải lại, hoặc thử lại sau ít phút.</p>
      <div><Button label="Tải lại" variant="primary" onClick={() => location.reload()} /></div>
    </main>
  );
}
