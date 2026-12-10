import type {CSSProperties} from 'react';
import {Link} from 'react-router';
import {dayMonth} from '../lib/date-text';
import {projectPath} from '../lib/links';
import {daysBetween} from '../lib/project-state';
import {CLOSING_DAYS, type ProjectSummary} from './project-card';

const MAX_ROWS = 6;

/**
 * Những GB đang mở có đủ ngày, GB sắp đóng đứng trước. Mỗi hàng là quãng đã qua (nhạt) và quãng còn lại (đậm) tới ngày đóng.
 * Vạch đỏ là hôm nay, chạy dọc qua mọi hàng. Tiêu đề nói GB đóng sớm nhất còn mấy ngày.
 */
export function ProjectTimeline({projects, today}: {projects: ProjectSummary[]; today: string}) {
  const rows = projects.flatMap(p => (p.opensOn && p.closesOn ? [{...p, opensOn: p.opensOn, closesOn: p.closesOn}] : [])).slice(0, MAX_ROWS);
  const first = rows[0];
  if (!first) return null;
  const from = rows.map(p => p.opensOn).sort()[0]!;
  const to = rows.map(p => p.closesOn).sort().at(-1)!;
  // Cộng một ngày vì ngày đóng vẫn còn mở.
  const at = (date: string, extra = 0) => ((daysBetween(from, date) + extra) / (daysBetween(from, to) + 1)) * 100;
  const daysLeft = daysBetween(today, first.closesOn);
  return (
    <section className="timeline" aria-labelledby="timeline-title" style={{'--today': `${at(today)}%`} as CSSProperties}>
      <div className="timeline-head">
        <h2 id="timeline-title">{first.name} {daysLeft > 0 ? `đóng sau ${daysLeft} ngày nữa` : 'đóng hôm nay'}</h2>
        <p className="timeline-key" aria-hidden="true"><span>Thời gian còn lại</span><span>Đã qua</span></p>
      </div>
      <p className="timeline-axis" aria-hidden="true"><span>{dayMonth(from)}</span><b>Hôm nay {dayMonth(today)}</b><span>{dayMonth(to)}</span></p>
      <ul>{rows.map(p => (
        <li key={p.topicId} className={daysBetween(today, p.closesOn) <= CLOSING_DAYS.soon ? 'is-closing' : undefined}>
          <Link viewTransition prefetch="intent" to={projectPath(p.topicId)}>{p.name}</Link>
          <span className="timeline-track" aria-hidden="true">
            <i style={{left: `${at(p.opensOn)}%`, width: `${at(today) - at(p.opensOn)}%`}} />
            <i className="timeline-left" style={{left: `${at(today)}%`, width: `${at(p.closesOn, 1) - at(today)}%`}} />
          </span>
          <b>{dayMonth(p.closesOn)}</b>
        </li>))}</ul>
    </section>
  );
}
