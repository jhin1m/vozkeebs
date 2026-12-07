import '@fontsource/m-plus-rounded-1c/vietnamese-500.css';
import '@fontsource/m-plus-rounded-1c/latin-500.css';
import '@fontsource/m-plus-rounded-1c/latin-ext-500.css';
import '@fontsource/m-plus-rounded-1c/vietnamese-800.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import '@fontsource/m-plus-rounded-1c/latin-ext-800.css';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './generated/dolch.css';
import './app.css';
import {Heading} from '@astryxdesign/core/Heading';
import {LinkProvider} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {TopNav, TopNavHeading} from '@astryxdesign/core/TopNav';
import {VStack} from '@astryxdesign/core/VStack';
import type {ReactNode} from 'react';
import {isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useMatches} from 'react-router';
import type {Route} from './+types/root';
import {RouterLink} from './components/router-link';
import {dolchTheme} from './generated/dolch';

export function Layout({children}: {children: ReactNode}) {
  const isAdmin = useMatches().some(match => match.id.startsWith('routes/admin/'));
  // Theme tự gắn hai thuộc tính này khi JavaScript chạy; ghi sẵn để máy đang ở chế độ tối không thấy nền đen lúc đầu.
  return (
    <html lang="vi" data-theme="light" data-astryx-theme={dolchTheme.name}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="data:," />
        <Meta />
        <Links />
      </head>
      <body>
        <LinkProvider component={RouterLink}>
          <Theme theme={dolchTheme} mode="light">
            {!isAdmin && <TopNav label="Chính" heading={<TopNavHeading heading="vozkeebs" headingHref="/" />} />}
            {children}
          </Theme>
        </LinkProvider>
        <ScrollRestoration />
        <Scripts />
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
