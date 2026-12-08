import {Link} from 'react-router';
import {dayMonth} from '../lib/date-text';
import {projectPath} from '../lib/links';
import {daysBetween} from '../lib/project-state';
import type {ProjectSummary} from './project-card';

const MAX_ROWS = 6;

/** Những GB đang mở có đủ ngày, GB sắp đóng đứng trước. Vạch dọc là hôm nay. */
export function ProjectTimeline({projects, today}: {projects: ProjectSummary[]; today: string}) {
  const rows = projects.flatMap(p => (p.opensOn && p.closesOn ? [{...p, opensOn: p.opensOn, closesOn: p.closesOn}] : [])).slice(0, MAX_ROWS);
  if (!rows.length) return null;
  const from = rows.map(p => p.opensOn).sort()[0]!;
  const to = rows.map(p => p.closesOn).sort().at(-1)!;
  // Cộng một ngày vì ngày đóng vẫn còn mở.
  const at = (date: string, extra = 0) => ((daysBetween(from, date) + extra) / (daysBetween(from, to) + 1)) * 100;
  return (
    <section className="timeline">
      <h2>Ngày đóng</h2>
      <p className="timeline-key" aria-hidden="true"><span>Đang mở</span><span>Hôm nay, {dayMonth(today)}</span></p>
      <ul>{rows.map(p => (
        <li key={p.topicId}>
          <Link viewTransition to={projectPath(p.topicId)}>{p.name}</Link>
          <span className="timeline-track" aria-hidden="true">
            <i style={{left: `${at(p.opensOn)}%`, width: `${at(p.closesOn, 1) - at(p.opensOn)}%`}} />
            <i className="timeline-today" style={{left: `${at(today)}%`}} />
          </span>
          <b>{dayMonth(p.closesOn)}</b>
        </li>))}</ul>
    </section>
  );
}
