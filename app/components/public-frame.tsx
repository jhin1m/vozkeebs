import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import type {ReactNode} from 'react';
import {Link as PageLink, useLocation} from 'react-router';
import {NameKeys} from './decor';
import {Logo} from './logo';

/** `section` là phần đầu của những đường dẫn khác cùng thuộc mục này. */
const NAV = [
  {href: '/', label: 'Phím', section: '/phim/'},
  {href: '/bang-gia', label: 'Bảng giá'},
  {href: '/ic-gb', label: 'IC / GB', section: '/ic-gb/'},
  {href: '/bai-viet', label: 'Bài viết', section: '/bai-viet/'},
];

/** Khung của mọi trang công khai. `/admin` có khung riêng. */
export function PublicFrame({contactUrl, children}: {contactUrl: string | null; children: ReactNode}) {
  const {pathname} = useLocation();
  const current = NAV.find(item => item.href === pathname || (item.section && pathname.startsWith(item.section)));
  return (
    <InternationalizationProvider locale="vi-VN" messages={{'vi-VN': viVN}}>
      <div className="page">
        <header className="site-head">
          <PageLink className="site-name" to="/" viewTransition aria-label="vozkeebs"><Logo /></PageLink>
          <nav aria-label="Chính">
            <ul>{NAV.map(({href, label}) => <li key={href}><PageLink to={href} viewTransition aria-current={current?.href === href ? (href === pathname ? 'page' : 'true') : undefined}>{label}</PageLink></li>)}</ul>
          </nav>
        </header>
        {children}
        <footer className="site-foot">
          <NameKeys />
          <div>
            <p>Giá và thông tin phím lấy từ sheet Endgame, đã xin phép. Giá chỉ để tham khảo.</p>
            <p>IC / GB và phần lớn ảnh lấy từ <Link href="https://geekhack.org/" isExternalLink newTabLabel="(mở tab mới)" hasUnderline>geekhack</Link>, bản quyền thuộc về người đăng. Tên tác giả và link gốc nằm dưới mỗi ảnh.</p>
            <p>{contactUrl
              ? <>Muốn gỡ ảnh của bạn? <Link href={contactUrl} hasUnderline>Nhắn cho vozkeebs</Link> kèm link trang có ảnh.</>
              : 'Muốn gỡ ảnh của bạn? Địa chỉ liên hệ sẽ có ở đây khi web ra mắt.'}</p>
            <p>vozkeebs không trực thuộc voz.</p>
          </div>
        </footer>
      </div>
    </InternationalizationProvider>
  );
}
