import {AppShell} from '@astryxdesign/core/AppShell';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import {SideNav, SideNavHeading, SideNavItem, SideNavSection} from '@astryxdesign/core/SideNav';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {isRouteErrorResponse, Outlet, useLocation} from 'react-router';
import '../../components/admin/admin.css';
import {LogoMark} from '../../components/logo';
import {getDb} from '../../db/client';
import {adminContext, requireAdmin} from '../../lib/access';
import {readExchangeRate} from '../../lib/exchange-rate';
import {exportStatus, type ExportStatus} from '../../lib/export-scheduler';
import {countPending} from '../../lib/review-view';
import {timeText} from '../../lib/time-text';
import type {Route} from './+types/layout';

export const middleware: Route.MiddlewareFunction[] = [requireAdmin];

export const meta: Route.MetaFunction = () => [{title: 'Quản trị | vozkeebs'}, {name: 'robots', content: 'noindex'}];

export const loader = ({context}: Route.LoaderArgs) => ({
  email: context.get(adminContext).email,
  pending: countPending(getDb()),
  hasRate: readExchangeRate(getDb()) !== null,
  site: exportStatus(),
});

const SECTIONS = [
  {title: 'Việc cần làm', items: [{href: '/admin', label: 'Chờ duyệt'}]},
  {title: 'Nội dung trên web', items: [{href: '/admin/phim', label: 'Phím'}, {href: '/admin/ic-gb', label: 'IC / GB'}, {href: '/admin/bai-viet', label: 'Bài viết'}]},
  {title: 'Khác', items: [{href: '/admin/nhat-ky', label: 'Nhật ký'}, {href: '/admin/ty-gia', label: 'Tỷ giá'}]},
];

const siteText = (site: ExportStatus | null) => {
  if (!site) return 'Bản dev không tự xuất trang tĩnh.';
  if (site.error) return `Chưa cập nhật được trang công khai, bản cũ vẫn chạy và app sẽ tự thử lại. Lỗi: ${site.error}`;
  if (site.state !== 'idle') return 'Trang công khai sắp cập nhật, mất khoảng 10 giây.';
  return site.lastSuccessAt ? `Trang công khai cập nhật lúc ${timeText(site.lastSuccessAt)}.` : 'Trang công khai chưa được xuất.';
};

export default function AdminLayout({loaderData: {email, pending, hasRate, site}}: Route.ComponentProps) {
  const {pathname} = useLocation();
  const isCurrent = (href: string) => pathname === href || (href !== '/admin' && pathname.startsWith(`${href}/`));
  const endOf = (href: string) => {
    if (href === '/admin' && pending > 0) return <Badge label={pending} />;
    return href === '/admin/ty-gia' && !hasRate ? <Text color="secondary">Chưa nhập</Text> : undefined;
  };
  const sideNav = (
    <SideNav aria-label="Quản trị" header={<SideNavHeading icon={<LogoMark />} heading="vozkeebs" subheading="Quản trị" headingHref="/admin" />}
      footer={(
        <VStack gap={2} padding={2}>
          <Link href="/" target="_blank">Xem trang web</Link>
          <Text type="supporting" color="secondary">{siteText(site)}</Text>
          <Text type="supporting" color="secondary" wordBreak="break-word">{email}</Text>
          {site && <a href="/cdn-cgi/access/logout">Đăng xuất</a>}
        </VStack>
      )}>
      {SECTIONS.map(section => (
        <SideNavSection key={section.title} title={section.title}>
          {section.items.map(({href, label}) => <SideNavItem key={href} href={href} label={label} isSelected={isCurrent(href)} endContent={endOf(href)} />)}
        </SideNavSection>
      ))}
    </SideNav>
  );
  return (
    <InternationalizationProvider locale="vi-VN" messages={{'vi-VN': viVN}}>
      <AppShell height="auto" variant="section" sideNav={sideNav}>
        <section className="admin-main"><Outlet /></section>
      </AppShell>
    </InternationalizationProvider>
  );
}

/** Lỗi ở đây gồm cả lúc phiên Access hết hạn: khi đó request chuyển trang bị đưa sang trang đăng nhập và trình duyệt báo lỗi mạng. */
export function ErrorBoundary({error}: Route.ErrorBoundaryProps) {
  const status = isRouteErrorResponse(error) ? error.status : 0;
  const [title, text] = status === 403
    ? ['Bạn chưa được vào trang này', 'Đăng nhập bằng email đã được mời. Nếu vừa đăng nhập, hãy tải lại trang.']
    : status === 404
      ? ['Không có trang này', 'Mục này có thể đã bị xoá, hoặc link bị gõ nhầm.']
      : ['Không tải được trang', 'Phiên đăng nhập có thể đã hết hạn. Tải lại trang để đăng nhập lại.'];
  return (
    <VStack as="main" className="admin-main" gap={3} align="start">
      <Heading level={1}>{title}</Heading>
      <Text>{text}</Text>
      {status !== 404 && <Button label="Tải lại trang" onClick={() => location.reload()} />}
      {status === 404 && <Link href="/admin">Về trang chờ duyệt</Link>}
    </VStack>
  );
}
