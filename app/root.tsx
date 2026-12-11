import '@fontsource/arimo/700.css';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './generated/vozkeebs.css';
import './app.css';
import {Heading} from '@astryxdesign/core/Heading';
import {LinkProvider} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {VStack} from '@astryxdesign/core/VStack';
import type {ReactNode} from 'react';
import {isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation} from 'react-router';
import type {Route} from './+types/root';
import {RouterLink} from './components/router-link';
import {vozkeebsTheme} from './generated/vozkeebs';
import {SCHEME_SCRIPT} from './lib/color-scheme';
import {NOT_FOUND_PATH} from './lib/links';

export function Layout({children}: {children: ReactNode}) {
  // Server tĩnh trả 404.html ở mọi đường dẫn lạ, nên script sẽ thấy URL khác với lúc xuất và vẽ sai trang.
  const hasScripts = useLocation().pathname !== NOT_FOUND_PATH;
  // Theme tự gắn thuộc tính này khi JavaScript chạy; ghi sẵn để trang có màu ngay. Sáng hay tối theo máy người xem, do CSS chọn,
  // trừ khi người xem đã chọn ở nút Sáng/Tối: SCHEME_SCRIPT ghi lựa chọn đó lên <html> trước khi React chạy, nên bỏ qua cảnh báo lệch thuộc tính.
  return (
    <html lang="vi" data-astryx-theme={vozkeebsTheme.name} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <script dangerouslySetInnerHTML={{__html: SCHEME_SCRIPT}} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <link rel="icon" href="/favicon.png" type="image/png" sizes="96x96" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" sizes="any" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <Meta />
        <Links />
      </head>
      <body>
        <LinkProvider component={RouterLink}>
          <Theme theme={vozkeebsTheme} mode="system">
            {children}
          </Theme>
        </LinkProvider>
        {hasScripts && <><ScrollRestoration /><Scripts /></>}
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({error}: Route.ErrorBoundaryProps) {
  const isMissing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <VStack as="main" gap={2} padding={4}>
      <Heading level={1}>{isMissing ? 'Không có trang này' : 'Trang đang gặp lỗi'}</Heading>
      <Text>{isMissing ? 'Link có thể đã cũ hoặc gõ nhầm.' : 'Hãy tải lại sau ít phút.'}</Text>
    </VStack>
  );
}
