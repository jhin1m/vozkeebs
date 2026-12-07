import {Link} from '@astryxdesign/core/Link';
import {VStack} from '@astryxdesign/core/VStack';
import {eq} from 'drizzle-orm';
import {data} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {EntityForm, EntityHeader} from '../../components/admin/entity-form';
import {PhotoManager} from '../../components/admin/photo-manager';
import {getDb} from '../../db/client';
import {projects} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {readId, runAction} from '../../lib/admin-action';
import {imagesOf} from '../../lib/edit';
import {editEntity} from '../../lib/entity-action';
import type {FieldName} from '../../lib/fields';
import {topicUrl} from '../../lib/geekhack';
import {MAX_PHOTOS} from '../../lib/upload-limits';
import type {Route} from './+types/project-edit';

const INFO = ['name', 'author', 'kind', 'category', 'opensOn', 'closesOn', 'stage', 'summary', 'isHidden'] as const satisfies FieldName[];

export const loader = ({params}: Route.LoaderArgs) => {
  const db = getDb();
  const project = db.select().from(projects).where(eq(projects.id, readId(params.id))).get();
  if (!project) throw data(null, {status: 404});
  return {project, photos: imagesOf(db, 'project', project.id)};
};

export const action = ({request, params, context}: Route.ActionArgs) => runAction(request,
  form => editEntity(getDb(), 'project', readId(params.id), INFO, form, context.get(adminContext).email), {images: MAX_PHOTOS});

export default function ProjectEdit({loaderData: {project, photos}, actionData}: Route.ComponentProps) {
  return (
    <VStack gap={5}>
      <ActionNotice result={actionData} />
      <EntityHeader type="project" id={project.id} name={project.name} back={{href: '/admin/ic-gb', label: 'Tất cả IC / GB'}} publicUrl={project.isHidden ? null : `/ic-gb/${project.topicId}`} />
      <Link href={topicUrl(project.topicId)} isExternalLink newTabLabel="(mở tab mới)">Topic gốc trên geekhack</Link>
      <section className="admin-columns">
        <EntityForm key={project.id} names={INFO} values={project} result={actionData} />
        <PhotoManager photos={photos} subject={project.name} />
      </section>
    </VStack>
  );
}
