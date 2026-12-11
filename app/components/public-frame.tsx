import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import {type CSSProperties, type ReactNode, useEffect, useState} from 'react';
import {Link as PageLink, useLocation, useNavigation} from 'react-router';
import {SUBMIT_PATH} from '../lib/links';
import {Logo} from './logo';
import {SchemeSwitch} from './scheme-switch';

/** `section` là phần đầu của những đường dẫn khác cùng thuộc mục này. */
const NAV = [
  {href: '/', label: 'Phím', section: '/phim/'},
  {href: '/bang-gia', label: 'Bảng giá'},
  {href: '/ic-gb', label: 'IC / GB', section: '/ic-gb/'},
  {href: '/bai-viet', label: 'Bài viết', section: '/bai-viet/'},
  {href: '/phoi-mau', label: 'Phối màu'},
];

/** Chờ lâu hơn chừng này mới hiện thanh tải, để lần chuyển trang nhanh không bị nháy. */
const LOADING_DELAY = 150;

/** Thanh mảnh ở mép trên trong lúc chờ dữ liệu trang kế tiếp: máy chủ ở xa, bấm link xong trang cũ còn đứng yên gần một giây. */
function LoadingBar() {
  const isLoading = useNavigation().state !== 'idle';
  const [isShown, setIsShown] = useState(false);
  useEffect(() => {
    if (!isLoading) { setIsShown(false); return; }
    const timer = setTimeout(() => setIsShown(true), LOADING_DELAY);
    return () => clearTimeout(timer);
  }, [isLoading]);
  return isShown ? <div className="loading-bar" role="progressbar" aria-label="Đang tải trang" /> : null;
}

/** Khung của mọi trang công khai. `/admin` có khung riêng. Form đóng góp tải cả trang, như trong `RouterLink`. */
export function PublicFrame({contactUrl, children}: {contactUrl: string | null; children: ReactNode}) {
  const {pathname} = useLocation();
  const current = NAV.find(item => item.href === pathname || (item.section && pathname.startsWith(item.section)));
  return (
    <InternationalizationProvider locale="vi-VN" messages={{'vi-VN': viVN}}>
      <div className="page">
        <LoadingBar />
        <header className="site-head">
          <PageLink className="site-name" to="/" viewTransition prefetch="intent" aria-label="vozkeebs"><Logo /></PageLink>
          <nav aria-label="Chính">
            {/* Chữ có tên chuyển cảnh riêng (app/motion.css) để được vẽ trên nền đánh dấu mục đang chọn khi nền đó trượt sang mục khác. */}
            <ul>{NAV.map(({href, label}, i) => <li key={href}><PageLink to={href} viewTransition prefetch="intent" aria-current={current?.href === href ? (href === pathname ? 'page' : 'true') : undefined}><span className="nav-label" style={{'--nav': `nav-${i}`} as CSSProperties}>{label}</span></PageLink></li>)}</ul>
          </nav>
          <SchemeSwitch />
          <PageLink className="site-give" to={SUBMIT_PATH} reloadDocument aria-current={pathname === SUBMIT_PATH ? 'page' : undefined}>Đóng góp</PageLink>
        </header>
        {children}
        <footer className="site-foot">
          <div>
            <p className="site-foot-name">vozkeebs</p>
            <p>Giá tham khảo từ sheet Endgame. IC / GB và phần lớn ảnh từ <Link href="https://geekhack.org/" isExternalLink newTabLabel="(mở tab mới)" hasUnderline>geekhack</Link>, bản quyền thuộc về người đăng.</p>
            <p>Không trực thuộc voz.</p>
          </div>
          <ul>
            <li><PageLink to={SUBMIT_PATH} reloadDocument>Đóng góp</PageLink></li>
            {contactUrl && <li><Link href={contactUrl} hasUnderline>Yêu cầu gỡ ảnh</Link></li>}
          </ul>
        </footer>
      </div>
    </InternationalizationProvider>
  );
}
