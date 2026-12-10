import {Icon} from '@astryxdesign/core/Icon';
import type {ReactNode, SVGProps} from 'react';

// Bộ icon nét của trang công khai: khung 24, nét theo màu chữ, truyền vào `<Icon icon={...} />` của Astryx.
// Bộ có sẵn của Astryx chỉ có các icon chức năng (đóng, tìm, lọc...), không có icon cho thông số phím.

export type IconComponent = (props: SVGProps<SVGSVGElement>) => ReactNode;

const line = (paths: ReactNode): IconComponent => function LineIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {paths}
    </svg>
  );
};

export const ArrowLeftIcon = line(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const KeyboardIcon = line(<><rect x="2" y="6" width="20" height="12" rx="2.5" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" /></>);
export const LayersIcon = line(<><path d="M12 3 2 8l10 5 10-5-10-5z" /><path d="m2 13 10 5 10-5" /></>);
export const TruckIcon = line(<><path d="M2 6h12v10H2zM14 9h4l4 4v3h-8z" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="17.5" cy="17.5" r="1.8" /></>);
export const AngleIcon = line(<><path d="M3 20h18M3 20 17 6" /><path d="M9 20a6 6 0 0 0-1.8-4.2" /></>);
export const CubeIcon = line(<><path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7L12 2.5z" /><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" /></>);
export const WeightIcon = line(<><circle cx="12" cy="6" r="2.5" /><path d="M6.5 9h11l2.5 11H4L6.5 9z" /></>);
export const ChipIcon = line(<><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M10 10h4v4h-4zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" /></>);
export const PlateIcon = line(<><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M6 9h3M10.5 9h3M15 9h3M6 13h3M10.5 13h3M15 13h3" /></>);
export const GemIcon = line(<><path d="M6 3h12l4 6-10 12L2 9l4-6z" /><path d="M2 9h20M12 21 8.5 9 12 3l3.5 6L12 21" /></>);
export const SendIcon = line(<><path d="M21 3 10 14" /><path d="M21 3 14 21l-4-7-7-4 18-7z" /></>);
export const TrendUpIcon = line(<><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></>);
export const TrendDownIcon = line(<><path d="m3 7 6 6 4-4 8 8" /><path d="M15 17h6v-6" /></>);
export const TrendFlatIcon = line(<><path d="M3 12h18" /><path d="m17 8 4 4-4 4" /></>);
export const BookIcon = line(<><path d="M2 5h6a4 4 0 0 1 4 4v11a3 3 0 0 0-3-3H2V5zM22 5h-6a4 4 0 0 0-4 4v11a3 3 0 0 1 3-3h7V5z" /></>);
export const ListIcon = line(<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01" />);
export const PlayIcon = line(<><rect x="2" y="4.5" width="20" height="15" rx="4" /><path d="m10 9 5 3-5 3V9z" /></>);
export const ChartIcon = line(<><path d="M3 3v18h18" /><path d="m7 15 4-5 3 3 5-6" /></>);
export const ArticleIcon = line(<><path d="M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-11l-6-6z" /><path d="M14 2.5v6h6M8 13h8M8 17h5" /></>);
export const FactoryIcon = line(<><path d="M2 21V10l6 4v-4l6 4V4h4l1 17H2z" /><path d="M6 17h2M11 17h2" /></>);

/** Tiêu đề mục có icon đứng trước. Icon chỉ để nhìn, trình đọc màn hình bỏ qua. */
export function Titled({icon, children}: {icon: IconComponent; children: ReactNode}) {
  return <h2 className="titled"><Icon icon={icon} size="md" color="accent" />{children}</h2>;
}
