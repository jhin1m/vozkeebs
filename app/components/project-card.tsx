import {Link, useViewTransitionState} from 'react-router';
import {dayMonth} from '../lib/date-text';
import {projectPath} from '../lib/links';
import {categoryLabel} from '../lib/project-labels';
import {daysBetween, type ProjectCategory, type ProjectDates, projectProgress, projectState, projectStateText} from '../lib/project-state';
import {Cover} from './photo';

/** GB còn tối đa `week` ngày thì số ngày nổi lên trên thẻ; còn tối đa `soon` ngày thì hàng của nó trên timeline đỏ lên. */
export const CLOSING_DAYS = {week: 7, soon: 3};
/** Class theo trạng thái, thêm `is-closing` cho GB sắp đóng. */
export const projectClass = (p: ProjectDates, today: string) => {
  const state = projectState(p, today);
  return `s-${state}${state === 'open' && p.closesOn && daysBetween(today, p.closesOn) <= CLOSING_DAYS.week ? ' is-closing' : ''}`;
};

export interface ProjectSummary extends ProjectDates { topicId: number; category: ProjectCategory; name: string; summary: string; cover: string | null }

/** Thanh thời gian đã qua của GB. Chữ ngay trên đã nói còn mấy ngày, nên thanh chỉ để nhìn. */
export function ProgressRow({project, today}: {project: ProjectDates; today: string}) {
  const progress = projectProgress(project, today);
  if (progress === null) return null;
  return <span className="progress" aria-hidden="true"><i style={{width: `${progress * 100}%`}} /></span>;
}

export function ProjectCard({project: p, today}: {project: ProjectSummary; today: string}) {
  const dates = [p.opensOn, p.closesOn].filter(d => d !== null).map(dayMonth).join(' – ');
  // Chỉ thẻ đang mở mới mang tên này, để ảnh của nó phóng ra thành ảnh ở trang riêng.
  const isOpening = useViewTransitionState(projectPath(p.topicId));
  return (
    <article className={projectClass(p, today)}>
      <Cover file={p.cover} alt="" layout="TKL" style={isOpening ? {viewTransitionName: 'cover'} : undefined} />
      <div>
        <h3><Link viewTransition prefetch="intent" to={projectPath(p.topicId)}>{p.name}</Link></h3>
        <p>{p.summary}</p>
        <p className="gb-state"><b>{projectStateText(p, today)}</b><span>{p.kind}, {categoryLabel[p.category].toLowerCase()}{dates && `, ${dates}`}</span></p>
        <ProgressRow project={p} today={today} />
      </div>
    </article>
  );
}
