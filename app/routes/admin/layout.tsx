import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {InternationalizationProvider} from '@astryxdesign/core/i18n';
import {Link} from '@astryxdesign/core/Link';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {isRouteErrorResponse, Outlet, useLocation} from 'react-router';
import '../../components/admin/admin.css';
import {getDb} from '../../db/client';
import {adminContext, requireAdmin} from '../../lib/access';
import {exportStatus, type ExportStatus} from '../../lib/export-scheduler';
import {countPending} from '../../lib/review-view';
import {timeText} from '../../lib/time-text';
import type {Route} from './+types/layout';

export const middleware: Route.MiddlewareFunction[] = [requireAdmin];

export const meta: Route.MetaFunction = () => [{title: 'Quản trị | vozkeebs'}, {name: 'robots', content: 'noindex'}];

export const loader = ({context}: Route.LoaderArgs) => ({
  email: context.get(adminContext).email,
  pending: Object.values(countPending(getDb())).reduce((sum, n) => sum + n, 0),
  site: exportStatus(),
});

const TABS = [
  {href: '/admin', label: 'Hàng chờ'}, {href: '/admin/phim', label: 'Phím'},
  {href: '/admin/ic-gb', label: 'IC / GB'}, {href: '/admin/bai-viet', label: 'Bài viết'},
  {href: '/admin/nhat-ky', label: 'Nhật ký'},
];

const siteText = (site: ExportStatus | null) => {
  if (!site) return 'Bản dev không tự xuất trang tĩnh.';
  if (site.error) return `Chưa cập nhật được trang công khai, bản cũ vẫn chạy và app sẽ tự thử lại. Lỗi: ${site.error}`;
  if (site.state !== 'idle') return 'Trang công khai sắp cập nhật, mất khoảng 10 giây.';
  return site.lastSuccessAt ? `Trang công khai cập nhật lúc ${timeText(site.lastSuccessAt)}.` : 'Trang công khai chưa được xuất.';
};

export default function AdminLayout({loaderData: {email, pending, site}}: Route.ComponentProps) {
  const {pathname} = useLocation();
  const active = TABS.findLast(tab => pathname === tab.href || pathname.startsWith(`${tab.href}/`))?.href ?? '/admin';
  return (
    <InternationalizationProvider locale="vi-VN" messages={{'vi-VN': viVN}}>
      <header className="admin-header">
        <Link href="/admin"><strong>vozkeebs quản trị</strong></Link>
        <nav aria-label="Quản trị">
          <TabList value={active} onChange={() => {}} size="sm">
            {TABS.map(tab => (
              <Tab key={tab.href} value={tab.href} href={tab.href} label={tab.label} endContent={tab.href === '/admin' && pending > 0 ? <Badge label={pending} /> : undefined} />
            ))}
          </TabList>
        </nav>
      </header>
      <main className="admin-main"><Outlet /></main>
      <footer className="admin-footer">
        <Text color="secondary">{siteText(site)}</Text>
        <Text color="secondary">Đang đăng nhập: {email}. {site && <a href="/cdn-cgi/access/logout">Đăng xuất</a>}</Text>
      </footer>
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
      {status === 404 && <Link href="/admin">Về hàng chờ</Link>}
    </VStack>
  );
}
