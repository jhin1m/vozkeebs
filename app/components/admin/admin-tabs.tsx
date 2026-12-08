import {Badge} from '@astryxdesign/core/Badge';
import {Link} from 'react-router';

export interface AdminTab { href: string; label: string; count?: number }

/** Hàng link chuyển mục. Thiếu chỗ thì xuống dòng, để mọi mục luôn nhìn thấy; TabList của Astryx giấu bớt sau nút mũi tên. */
export function AdminTabs({label, tabs, current}: {label: string; tabs: AdminTab[]; current: string}) {
  return (
    <nav className="admin-tabs" aria-label={label}>
      <ul>{tabs.map(tab => (
        <li key={tab.href}><Link to={tab.href} aria-current={tab.href === current ? 'true' : undefined}>{tab.label}{!!tab.count && <Badge label={tab.count} />}</Link></li>))}</ul>
    </nav>
  );
}
