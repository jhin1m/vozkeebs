import {defineTheme} from '@astryxdesign/core/theme';

const display = {family: 'Saira Semi Condensed', fallbacks: '"Arial Narrow", sans-serif'};
const text = {family: 'Be Vietnam Pro', fallbacks: 'system-ui, sans-serif'};

/**
 * Mạch PCB đen chân vàng ở dải đầu trang, nền xám trung tính, đỏ Esc cho nút chính, mỗi layout một màu keycap. Cặp màu là [sáng, tối].
 * `-lip` là mép dưới của phím. Chữ trên màu `cap` luôn là `on-cap`.
 * Trang dùng bản dựng sẵn trong app/generated để có màu ngay khi chưa chạy JavaScript. Sửa file này xong thì chạy `npm run theme`.
 */
export const vozkeebsTheme = defineTheme({
  name: 'vozkeebs',
  typography: {scale: {base: 16, ratio: 1.2}, body: text, heading: display},
  radius: {base: 3, multiplier: 1},
  tokens: {
    '--size-element-lg': '52px', '--size-element-md': '44px', '--size-element-sm': '40px',
    '--font-weight-medium': '600', '--font-weight-semibold': '700',
    '--color-background-body': ['#ececed', '#101113'], '--color-background-surface': ['#ffffff', '#1b1c1f'], '--color-background-card': ['#ffffff', '#1b1c1f'],
    '--color-background-popover': ['#ffffff', '#1b1c1f'], '--color-background-muted': ['#dcdcdf', '#2a2b2f'],
    '--color-text-primary': ['#18191b', '#f0f0f2'], '--color-text-secondary': ['#505258', '#b0b1b7'],
    '--color-border': ['#c9cacd', '#36383d'], '--color-border-emphasized': ['#6c6e75', '#8a8c94'], '--color-border-control': ['#6c6e75', '#8a8c94'],
    '--color-accent': '#cf3418', '--color-accent-muted': ['#cf341826', '#cf341840'], '--color-on-accent': '#ffffff', '--color-text-accent': ['#b02a10', '#ff9479'],
    '--color-error-muted': ['#f9ddd6', '#4a1d13'], '--color-on-error-muted': ['#8f210c', '#ffc0ae'], '--color-text-error': ['#b02a10', '#ff9479'],
    '--color-text-info': ['#1c4ea3', '#9cc0ff'], '--color-text-success': ['#176237', '#78d6a9'], '--color-text-warning': ['#725402', '#f7c62f'],
    '--color-on-info-muted': ['#1c4ea3', '#c5dbff'], '--color-on-success-muted': ['#0d4f2a', '#b5ecd0'], '--color-on-warning-muted': ['#604700', '#fbe08d'],
  },
  localTokens: {
    '--move': 'cubic-bezier(.16,1,.3,1)',
    '--accent-lip': ['#86200d', '#7a1c0b'], '--key': ['#ffffff', '#303237'],
    '--pcb': ['#1f2023', '#292b30'], '--pcb-deep': ['#121315', '#08090a'], '--on-pcb': '#f6f6f7', '--on-pcb-soft': '#c3c4c9',
    '--pcb-trace': ['#2d2f33', '#363940'], '--pcb-pad': ['#c99a2a', '#b98d27'], '--body-trace': ['#dfdfe1', '#18191c'],
    '--legend': ['#f6f6f4', '#e6e6e4'], '--legend-lip': ['#b6b7ba', '#999a9e'], '--on-cap': '#18191b',
    '--cap-60': '#f7c62f', '--cap-60-lip': '#b48608', '--cap-65': '#ff9a76', '--cap-65-lip': '#bd5731', '--cap-75': '#c0adf7', '--cap-75-lip': '#7a62c0',
    '--cap-tkl': '#78d6a9', '--cap-tkl-lip': '#2f8c61', '--cap-1800': '#8cc1f8', '--cap-1800-lip': '#3d79b8', '--cap-alice': '#f8a2c6', '--cap-alice-lip': '#b95280',
    '--price-up': ['#b02a10', '#ff9479'], '--price-up-fill': ['#e2502f', '#f06a49'], '--price-down': ['#1c4ea3', '#9cc0ff'], '--price-down-fill': ['#3f7bd9', '#5b93ea'],
  },
  components: {
    button: {
      base: {borderRadius: '6px', fontWeight: '600'},
      'variant:primary': {boxShadow: '0 4px 0 var(--accent-lip)', ':active': {transform: 'translateY(3px)', boxShadow: '0 1px 0 var(--accent-lip)'}},
      'variant:secondary': {
        backgroundColor: 'var(--key)', color: 'var(--color-text-primary)', boxShadow: 'inset 0 0 0 1.5px var(--color-border-control), 0 4px 0 var(--color-border-control)',
        ':active': {transform: 'translateY(3px)', boxShadow: 'inset 0 0 0 1.5px var(--color-border-control), 0 1px 0 var(--color-border-control)'},
      },
    },
  },
});
