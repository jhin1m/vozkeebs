import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import type {ReactNode} from 'react';
import {Link as PageLink, useLocation} from 'react-router';
import {SUBMIT_PATH} from '../lib/links';
import {Logo} from './logo';
import {SchemeSwitch} from './scheme-switch';

/** `section` là phần đầu của những đường dẫn khác cùng thuộc mục này. */
const NAV = [
  {href: '/', label: 'Phím', section: '/phim/'},
  {href: '/bang-gia', label: 'Bảng giá'},
  {href: '/ic-gb', label: 'IC / GB', section: '/ic-gb/'},
  {href: '/bai-viet', label: 'Bài viết', section: '/bai-viet/'},
];

/** Khung của mọi trang công khai. `/admin` có khung riêng. Form đóng góp tải cả trang, như trong `RouterLink`. */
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
