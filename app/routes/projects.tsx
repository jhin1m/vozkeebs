import {EmptyState} from '@astryxdesign/core/EmptyState';
import {KeyPicker} from '../components/key-picker';
import {ProjectCard} from '../components/project-card';
import {ProjectTimeline} from '../components/project-timeline';
import {Signals} from '../components/signals';
import {getDb} from '../db/client';
import {listProjects} from '../db/projects';
import {toParams} from '../lib/board-filters';
import {categoryLabel, stateLabel} from '../lib/project-labels';
import {PROJECT_CATEGORIES, type ProjectCategory, projectState, sortProjects, STATE_ORDER, vietnamToday} from '../lib/project-state';
import {drawingForShare, photoForShare, seoTags, siteUrl} from '../lib/seo';
import {keepDataOnFilter, useUrlFilters} from '../lib/use-url-filters';
import {useVietnamToday} from '../lib/use-vietnam-today';
import type {Route} from './+types/projects';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);
export const shouldRevalidate = keepDataOnFilter;

export const loader = () => {
  const today = vietnamToday();
  const projects = sortProjects(listProjects(getDb()), today);
  const cover = projects.find(p => p.cover)?.cover;
  return {
    today,
    projects: projects.map(({topicId, kind, category, name, opensOn, closesOn, stage, summary, cover: c}) => ({topicId, kind, category, name, opensOn, closesOn, stage, summary, cover: c?.smallFile ?? null})),
    seo: {
      title: 'IC và GB trên geekhack', description: 'Interest check và group buy keycap, phím và phụ kiện trên geekhack, tóm tắt tiếng Việt kèm ngày mở và ngày đóng.',
      url: siteUrl('/ic-gb'), image: cover ? photoForShare(cover) : drawingForShare(),
    },
  };
};

interface Filters { category: ProjectCategory | 'all' }
const readFilters = (params: URLSearchParams): Filters => ({category: PROJECT_CATEGORIES.find(c => c === params.get('loai')) ?? 'all'});
const writeFilters = ({category}: Filters) => toParams({loai: category === 'all' ? null : category});

export default function Projects({loaderData}: Route.ComponentProps) {
  const today = useVietnamToday(loaderData.today);
  const {filters: {category}, choose} = useUrlFilters(readFilters, writeFilters);
  const {projects} = loaderData;
  const shown = sortProjects(projects.filter(p => category === 'all' || p.category === category), today);
  const groups = STATE_ORDER.map(state => ({state, items: shown.filter(p => projectState(p, today) === state)})).filter(g => g.items.length > 0);
  return (
    <main className="wide">
      <section className="band deck">
        <Signals />
        <div className="deck-text">
          <h1>IC và GB trên geekhack</h1>
          <p>IC là hỏi ý kiến trước khi làm. GB là đặt mua chung, trả tiền trước rồi chờ sản xuất.</p>
          <KeyPicker label="Chọn loại" value={category} onChange={id => choose({category: id})}
            options={(['all', ...PROJECT_CATEGORIES] as const).map(id => (
              {id, label: id === 'all' ? 'Tất cả' : categoryLabel[id], count: id === 'all' ? projects.length : projects.filter(p => p.category === id).length}))} />
        </div>
        <ProjectTimeline projects={shown.filter(p => projectState(p, today) === 'open')} today={today} />
      </section>
      {shown.length === 0 && <EmptyState title="Chưa có mục nào" description={category === 'all' ? 'Mục mới hiện ở đây sau khi được duyệt.' : 'Thử chọn Tất cả.'} />}
      {groups.map(({state, items}) => (
        <section key={state} className="gbs-group">
          <h2>{stateLabel[state]} <small>{items.length}</small></h2>
          <div className="gbs">{items.map(p => <ProjectCard key={p.topicId} project={p} today={today} />)}</div>
        </section>
      ))}
    </main>
  );
}
