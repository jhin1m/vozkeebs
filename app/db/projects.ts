import {and, asc, desc, eq, isNotNull} from 'drizzle-orm';
import type {Db} from './client.ts';
import {images, projects} from './schema.ts';

/** IC/GB cho người xem: bảng này chỉ chứa mục đã duyệt (nháp của crawler nằm trong `review_items`), trừ mục admin đã ẩn. */
export const listProjects = (db: Db) => {
  const covers = new Map<number, typeof images.$inferSelect>();
  for (const image of db.select().from(images).where(isNotNull(images.projectId)).orderBy(asc(images.position), asc(images.id)).all()) {
    if (!covers.has(image.projectId!)) covers.set(image.projectId!, image);
  }
  return db.select().from(projects).where(eq(projects.isHidden, false)).orderBy(desc(projects.topicId)).all()
    .map(project => ({...project, cover: covers.get(project.id) ?? null}));
};

export const findProject = (db: Db, topicId: number) => {
  const project = db.select().from(projects).where(and(eq(projects.topicId, topicId), eq(projects.isHidden, false))).get();
  if (!project) return null;
  return {...project, images: db.select().from(images).where(eq(images.projectId, project.id)).orderBy(asc(images.position), asc(images.id)).all()};
};
