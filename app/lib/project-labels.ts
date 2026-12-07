import type {ProjectCategory, ProjectState} from './project-state.ts';

export const categoryLabel: Record<ProjectCategory, string> = {keycap: 'Keycap', keyboard: 'Phím', accessory: 'Phụ kiện'};

export const stateLabel: Record<ProjectState, string> = {
  open: 'Đang mở', soon: 'Sắp mở', ic: 'Đang hỏi ý kiến', closed: 'Đã đóng', producing: 'Đang sản xuất', shipped: 'Đã trả hàng', cancelled: 'Đã huỷ',
};
