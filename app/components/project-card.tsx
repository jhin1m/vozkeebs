import {Link, useViewTransitionState} from 'react-router';
import {dayMonth} from '../lib/date-text';
import {projectPath} from '../lib/links';
import {categoryLabel} from '../lib/project-labels';
import {daysBetween, type ProjectCategory, type ProjectDates, projectProgress, projectState, projectStateText} from '../lib/project-state';
import {Cover} from './photo';

const CLOSING_DAYS = 7;
/** Class theo trạng thái. GB còn tối đa một tuần thì thêm `is-closing` để số ngày nổi lên. */
export const projectClass = (p: ProjectDates, today: string) => {
  const state = projectState(p, today);
  return `s-${state}${state === 'open' && p.closesOn && daysBetween(today, p.closesOn) <= CLOSING_DAYS ? ' is-closing' : ''}`;
};

export interface ProjectSummary extends ProjectDates { topicId: number; category: ProjectCategory; name: string; summary: string; cover: string | null }

/** Thời gian đã qua, vẽ bằng 12 phím F. */
export function ProgressRow({project, today}: {project: ProjectDates; today: string}) {
  const progress = projectProgress(project, today);
  if (progress === null) return null;
  return <div className="frow" aria-hidden="true">{Array.from({length: 12}, (_, i) => <i key={i} className={i < Math.round(progress * 12) ? 'on' : undefined} />)}</div>;
}

export function ProjectCard({project: p, today}: {project: ProjectSummary; today: string}) {
  const dates = [p.opensOn, p.closesOn].filter(d => d !== null).map(dayMonth).join(' – ');
  // Chỉ thẻ đang mở mới mang tên này, để ảnh của nó phóng ra thành ảnh ở trang riêng.
  const isOpening = useViewTransitionState(projectPath(p.topicId));
  return (
    <article className={projectClass(p, today)}>
      <Cover file={p.cover} alt="" layout="TKL" style={isOpening ? {viewTransitionName: 'cover'} : undefined} />
      <div>
        <h3><Link viewTransition to={projectPath(p.topicId)}>{p.name}</Link></h3>
        <p>{p.summary}</p>
        <p className="gb-state"><b>{projectStateText(p, today)}</b><span>{p.kind}, {categoryLabel[p.category].toLowerCase()}{dates && `, ${dates}`}</span></p>
        <ProgressRow project={p} today={today} />
      </div>
    </article>
  );
}
