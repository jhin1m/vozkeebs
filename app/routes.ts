import {index, route, type RouteConfig} from '@react-router/dev/routes';

// Trang công khai mới phải có thêm đường dẫn trong app/lib/public-paths.ts thì bản tĩnh mới có nó.
export default [
  index('routes/home.tsx'),
  route('phim/:slug', 'routes/board.tsx'),

  // Mọi trang quản trị nằm trong route này: middleware của nó kiểm tra đăng nhập cho cả nhánh.
  route('admin', 'routes/admin/layout.tsx', [
    index('routes/admin/queue.tsx'),
    route('phim', 'routes/admin/boards.tsx'),
    route('phim/:id', 'routes/admin/board-edit.tsx'),
    route('ic-gb', 'routes/admin/projects.tsx'),
    route('ic-gb/:id', 'routes/admin/project-edit.tsx'),
    route('nhat-ky', 'routes/admin/log.tsx'),
    route('anh/:file', 'routes/admin/image.ts'),
  ]),
] satisfies RouteConfig;
