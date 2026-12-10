import {defineTheme} from '@astryxdesign/core/theme';

const display = {family: 'Plus Jakarta Sans', fallbacks: 'system-ui, sans-serif'};
const text = {family: 'Be Vietnam Pro', fallbacks: 'system-ui, sans-serif'};
const numbers = {family: 'JetBrains Mono', fallbacks: 'ui-monospace, monospace'};

/**
 * Nền trung tính sáng hoặc tối, đỏ Esc cho nút chính, mỗi layout một màu keycap. Cặp màu là [sáng, tối].
 * Giá và số dùng font `code`. `-lip` là mép dưới của phím. Chữ trên màu `cap` luôn là `on-cap`.
 * `--case-*`, `--plate`, `--keycap-*`, `--brass-*` và `--metal-*` là bàn phím ở đầu trang Phím: vỏ nhôm từ mặt trên xuống chân, lòng plate,
 * keycap alpha và mod, huy hiệu đồng, đầu cắm dây. `--switch-*` là núm của nút Sáng/Tối.
 * Trang dùng bản dựng sẵn trong app/generated để có màu ngay khi chưa chạy JavaScript. Sửa file này xong thì chạy `npm run theme`.
 */
export const vozkeebsTheme = defineTheme({
  name: 'vozkeebs',
  typography: {scale: {base: 16, ratio: 1.2}, body: text, heading: display, code: numbers},
  radius: {base: 5, multiplier: 1},
  tokens: {
    '--size-element-lg': '52px', '--size-element-md': '44px', '--size-element-sm': '40px',
    '--font-weight-medium': '600', '--font-weight-semibold': '700',
    '--color-background-body': ['#f5f5f2', '#0c0d0f'], '--color-background-surface': ['#ffffff', '#151619'], '--color-background-card': ['#ffffff', '#151619'],
    '--color-background-popover': ['#ffffff', '#1b1c20'], '--color-background-muted': ['#ebebe6', '#1d1f23'],
    '--color-text-primary': ['#131417', '#f1f1f2'], '--color-text-secondary': ['#5a5c62', '#a5a7ad'],
    '--color-border': ['#e0e0da', '#27292e'], '--color-border-emphasized': ['#7a7c83', '#7d8088'], '--color-border-control': ['#7a7c83', '#7d8088'],
    '--color-accent': '#d6361b', '--color-accent-muted': ['#d6361b26', '#d6361b40'], '--color-on-accent': '#ffffff', '--color-text-accent': ['#b42b12', '#ff8f76'],
    '--color-error-muted': ['#f9ddd6', '#4a1d13'], '--color-on-error-muted': ['#8f210c', '#ffc0ae'], '--color-text-error': ['#b42b12', '#ff8f76'],
    '--color-text-info': ['#1f5fc9', '#8fb6ff'], '--color-text-success': ['#176237', '#78d6a9'], '--color-text-warning': ['#725402', '#f7c62f'],
    '--color-on-info-muted': ['#1c4ea3', '#c5dbff'], '--color-on-success-muted': ['#0d4f2a', '#b5ecd0'], '--color-on-warning-muted': ['#604700', '#fbe08d'],
  },
  localTokens: {
    '--move': 'cubic-bezier(.16,1,.3,1)',
    '--accent-lip': ['#8a200e', '#7a1c0b'], '--key': ['#ffffff', '#1d1f23'],
    '--legend': ['#f6f6f4', '#e6e6e4'], '--legend-lip': ['#b6b7ba', '#999a9e'], '--on-cap': '#18191b',
    '--cap-60': '#f5c431', '--cap-60-lip': '#b48608', '--cap-65': '#ff8f66', '--cap-65-lip': '#bd5731', '--cap-75': '#b3a0f5', '--cap-75-lip': '#7a62c0',
    '--cap-tkl': '#5fcf98', '--cap-tkl-lip': '#2f8c61', '--cap-1800': '#79b4f5', '--cap-1800-lip': '#3d79b8', '--cap-alice': '#f597c0', '--cap-alice-lip': '#b95280',
    '--price-up': ['#b42b12', '#ff8f76'], '--price-up-fill': ['#e2502f', '#f06a49'], '--price-down': ['#1f5fc9', '#8fb6ff'], '--price-down-fill': ['#3f7bd9', '#5b93ea'],
    '--desk': ['#e9e9e4', '#141518'],
    '--case-top': ['#f3f4f6', '#3c3e45'], '--case-face': ['#d3d5da', '#24262b'], '--case-side': ['#b3b6bd', '#17181c'], '--case-foot': ['#8b8e96', '#0a0a0c'], '--case-edge': ['#ffffff', '#7b7e87'],
    '--plate': ['#1b1c20', '#060607'], '--keycap-alpha': '#ece7d9', '--keycap-mod': '#575b64', '--legend-dark': '#2c2e33', '--legend-light': '#ebe6d8',
    '--brass-light': '#ecd596', '--brass': '#b8923f', '--brass-ink': '#5a4312', '--metal-light': '#f1f2f4', '--metal': '#a9acb3', '--metal-dark': '#4e5158',
    '--switch-key': ['#ffffff', '#44474f'], '--switch-icon': ['#c2410c', '#f5c431'],
  },
  components: {
    button: {
      base: {borderRadius: '10px', fontWeight: '600'},
      'variant:primary': {boxShadow: 'inset 0 -3px 0 var(--accent-lip)', ':active': {transform: 'translateY(1px)', boxShadow: 'inset 0 -1px 0 var(--accent-lip)'}},
      'variant:secondary': {
        backgroundColor: 'var(--key)', color: 'var(--color-text-primary)', boxShadow: 'inset 0 0 0 1px var(--color-border), inset 0 -2px 0 var(--color-border)',
        ':active': {transform: 'translateY(1px)', boxShadow: 'inset 0 0 0 1px var(--color-border), inset 0 -1px 0 var(--color-border)'},
      },
    },
  },
});
