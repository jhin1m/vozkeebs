import {reactRouter} from '@react-router/dev/vite';
import {defineConfig} from 'vite';

export default defineConfig({
  // Quét trước mọi trang, để lần chạy dev đầu tiên không nạp lại React giữa chừng.
  optimizeDeps: {entries: ['app/**/*.tsx']},plugins: [reactRouter()]});
