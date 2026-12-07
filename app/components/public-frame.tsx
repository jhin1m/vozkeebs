import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {TopNav, TopNavHeading} from '@astryxdesign/core/TopNav';
import type {ReactNode} from 'react';
import {useLocation} from 'react-router';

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
        <TopNav label="Chính" heading={<TopNavHeading heading="vozkeebs" headingHref="/" />} endContent={
          <TabList value={current?.href ?? ''} onChange={() => {}}>{NAV.map(({href, label}) => <Tab key={href} value={href} href={href} label={label} />)}</TabList>} />
        {children}
        <footer className="site-foot">
          <p>Giá và thông tin phím lấy từ sheet Endgame, đã xin phép. Giá chỉ để tham khảo.</p>
          <p>IC / GB và phần lớn ảnh lấy từ <Link href="https://geekhack.org/" isExternalLink newTabLabel="(mở tab mới)" hasUnderline>geekhack</Link>, bản quyền thuộc về người đăng. Tên tác giả và link gốc nằm dưới mỗi ảnh.</p>
          <p>{contactUrl
            ? <>Muốn gỡ ảnh của bạn? <Link href={contactUrl} hasUnderline>Nhắn cho vozkeebs</Link> kèm link trang có ảnh.</>
            : 'Muốn gỡ ảnh của bạn? Địa chỉ liên hệ sẽ có ở đây khi web ra mắt.'}</p>
          <p>vozkeebs không trực thuộc voz.</p>
        </footer>
      </div>
    </InternationalizationProvider>
  );
}
