import {index, layout, route, type RouteConfig} from '@react-router/dev/routes';

// Trang công khai mới phải có thêm đường dẫn trong app/lib/public-paths.ts thì bản tĩnh mới có nó.
export default [
  layout('routes/public-layout.tsx', [
    index('routes/home.tsx'),
    route('phim/:slug', 'routes/board.tsx'),
    route('bang-gia', 'routes/prices.tsx'),
    route('ic-gb', 'routes/projects.tsx'),
    route('ic-gb/:topic', 'routes/project.tsx'),
    route('bai-viet', 'routes/articles.tsx'),
    route('bai-viet/:slug', 'routes/article.tsx'),
    route('phoi-mau', 'routes/mixer.tsx'),
    // Trang động: app trả lời, không xuất ra bản tĩnh.
    route('submit', 'routes/submit.tsx'),
    route('*', 'routes/not-found.tsx'),
  ]),
  route('api/boards.json', 'routes/api.boards.ts'),
  route('api/phim/:file', 'routes/api.board.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  route('robots.txt', 'routes/robots.ts'),

  // Mọi trang quản trị nằm trong route này: middleware của nó kiểm tra đăng nhập cho cả nhánh.
  route('admin', 'routes/admin/layout.tsx', [
    index('routes/admin/queue.tsx'),
    route('phim', 'routes/admin/boards.tsx'),
    route('phim/:id', 'routes/admin/board-edit.tsx'),
    route('ic-gb', 'routes/admin/projects.tsx'),
    route('ic-gb/:id', 'routes/admin/project-edit.tsx'),
    route('bai-viet', 'routes/admin/articles.tsx'),
    route('bai-viet/:id', 'routes/admin/article-edit.tsx'),
    route('bai-viet/:id/xem-truoc', 'routes/admin/article-preview.ts'),
    route('nhat-ky', 'routes/admin/log.tsx'),
    route('ty-gia', 'routes/admin/exchange-rate.tsx'),
    route('anh/:file', 'routes/admin/image.ts'),
  ]),
] satisfies RouteConfig;
