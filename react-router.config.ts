import type {Config} from '@react-router/dev/config';

export default {
  ssr: true,
  // Bản tĩnh không có server trả lời /__manifest, nên danh sách route phải nằm sẵn trong trang.
  routeDiscovery: {mode: 'initial'},
} satisfies Config;
