import {index, layout, route, type RouteConfig} from '@react-router/dev/routes';

// Trang công khai mới phải có thêm đường dẫn trong app/lib/public-paths.ts thì bản tĩnh mới có nó.
export default [
  layout('routes/public-layout.tsx', [
    index('routes/home.tsx'),
    route('phim/:slug', 'routes/board.tsx'),
    route('bang-gia', 'routes/prices.tsx'),
    route('ic-gb', 'routes/projects.tsx'),
    route('ic-gb/:topic', 'routes/project.tsx'),
    route('*', 'routes/not-found.tsx'),
  ]),
  route('api/boards.json', 'routes/api.boards.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  route('robots.txt', 'routes/robots.ts'),
] satisfies RouteConfig;
