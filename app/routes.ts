import {index, route, type RouteConfig} from '@react-router/dev/routes';

// Trang công khai mới phải có thêm đường dẫn trong app/lib/public-paths.ts thì bản tĩnh mới có nó.
export default [
  index('routes/home.tsx'),
  route('phim/:slug', 'routes/board.tsx'),
] satisfies RouteConfig;
