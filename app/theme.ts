import {defineTheme} from '@astryxdesign/core/theme';

const rounded = {family: 'M PLUS Rounded 1c', fallbacks: 'system-ui, sans-serif'};

/**
 * Dolch: xám vỏ case, keycap than và xám xanh, Esc/Enter đỏ.
 * Trang dùng bản dựng sẵn trong app/generated để có màu ngay khi chưa chạy JavaScript. Sửa file này xong thì chạy `npm run theme`.
 */
export const dolchTheme = defineTheme({
  name: 'dolch',
  typography: {scale: {base: 15, ratio: 1.2}, body: rounded, heading: rounded},
  radius: {base: 4, multiplier: 1},
  tokens: {
    '--size-element-lg': '48px', '--size-element-md': '44px', '--size-element-sm': '40px',
    '--color-background-body': '#c3c5c4', '--color-background-surface': '#d9dbda', '--color-background-card': '#e6e8e7', '--color-background-muted': '#b2b5b5', '--color-background-popover': '#e6e8e7',
    '--color-text-primary': '#1e2124', '--color-text-secondary': '#41474d', '--color-border': '#9da2a3', '--color-border-emphasized': '#5b646c', '--color-border-control': '#5b646c',
    '--color-accent': '#a8232b', '--color-on-accent': '#ffffff', '--color-text-accent': '#8d1a22',
    '--color-error-muted': '#ecd6d6', '--color-on-error-muted': '#8d1a22', '--color-text-error': '#8d1a22',
  },
});
