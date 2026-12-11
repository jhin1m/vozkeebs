import {Button} from '@astryxdesign/core/Button';
import {Link} from '@astryxdesign/core/Link';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {data} from 'react-router';
import {KeycapTryOn} from '../components/keycap-try-on';
import {Gallery, toGalleryPhoto} from '../components/photo';
import {ProgressRow, projectClass} from '../components/project-card';
import {getDb} from '../db/client';
import {findProject} from '../db/projects';
import {dayMonthYear} from '../lib/date-text';
import {topicUrl} from '../lib/geekhack';
import {projectPath} from '../lib/links';
import {categoryLabel} from '../lib/project-labels';
import {projectStateText, vietnamToday} from '../lib/project-state';
import {drawingForShare, photoForShare, seoTags, siteUrl} from '../lib/seo';
import {useVietnamToday} from '../lib/use-vietnam-today';
import type {Route} from './+types/project';

export const meta: Route.MetaFunction = ({loaderData}) => seoTags(loaderData?.seo);

export const loader = ({params}: Route.LoaderArgs) => {
  const project = /^\d+$/.test(params.topic) ? findProject(getDb(), Number(params.topic)) : null;
  if (!project) throw data(null, {status: 404});
  const {topicId, kind, category, name, author, opensOn, closesOn, stage, summary, colorway, images} = project;
  // Không ghi "còn mấy ngày" ở đây, vì nơi được dán link giữ lại câu này rất lâu.
  const dates = [opensOn && `mở ${dayMonthYear(opensOn)}`, closesOn && `đóng ${dayMonthYear(closesOn)}`].filter(Boolean).join(', ');
  return {
    today: vietnamToday(),
    project: {topicId, kind, category, name, author, opensOn, closesOn, stage, summary, colorway, photos: images.map(toGalleryPhoto)},
    seo: {
      title: `${name} (${kind})`, description: `${kind} ${categoryLabel[category].toLowerCase()}${dates && `, ${dates}`}. ${summary}`.trim(),
      url: siteUrl(projectPath(topicId)), image: images[0] ? photoForShare(images[0]) : drawingForShare('TKL'),
    },
  };
};

const KIND_TEXT = {IC: 'Interest check (hỏi ý kiến)', GB: 'Group buy (đặt mua chung)'};

export default function ProjectPage({loaderData}: Route.ComponentProps) {
  const {project: p} = loaderData;
  const today = useVietnamToday(loaderData.today);
  return (
    <main className="wide">
      <p className="back"><Link href="/ic-gb">Tất cả IC / GB</Link></p>
      <article className="board">
        <Gallery key={p.topicId} photos={p.photos} name={p.name} layout="TKL" topicId={null} />
        <div className="board-side">
          <div className="info">
            <div>
              <h1>{p.name}</h1>
              {p.author && <p className="detail-maker">{p.author}</p>}
            </div>
            <div className={`project-state ${projectClass(p, today)}`}>
              <p className="gb-state"><b>{projectStateText(p, today)}</b></p>
              <ProgressRow project={p} today={today} />
            </div>
            {p.summary && <p className="notes">{p.summary}</p>}
            <MetadataList>
              <MetadataListItem label="Hình thức">{KIND_TEXT[p.kind]}</MetadataListItem>
              <MetadataListItem label="Sản phẩm">{categoryLabel[p.category]}</MetadataListItem>
              {p.kind === 'GB' || p.opensOn ? <MetadataListItem label="Mở">{p.opensOn ? dayMonthYear(p.opensOn) : 'Chưa rõ'}</MetadataListItem> : null}
              {p.kind === 'GB' || p.closesOn ? <MetadataListItem label="Đóng">{p.closesOn ? dayMonthYear(p.closesOn) : 'Chưa rõ'}</MetadataListItem> : null}
            </MetadataList>
          </div>
          <div><Button label="Xem topic trên geekhack" variant="primary" href={topicUrl(p.topicId)} target="_blank" rel="noopener noreferrer" /></div>
        </div>
      </article>
      {p.colorway && <KeycapTryOn colorway={p.colorway} />}
    </main>
  );
}
