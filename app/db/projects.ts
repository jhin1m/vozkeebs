import {asc, desc, eq, isNotNull} from 'drizzle-orm';
import type {Db} from './client.ts';
import {images, projects} from './schema.ts';

/** Bảng này chỉ chứa IC/GB đã duyệt; bản nháp của crawler nằm trong `review_items`. */
export const listProjects = (db: Db) => {
  const covers = new Map<number, typeof images.$inferSelect>();
  for (const image of db.select().from(images).where(isNotNull(images.projectId)).orderBy(asc(images.position), asc(images.id)).all()) {
    if (!covers.has(image.projectId!)) covers.set(image.projectId!, image);
  }
  return db.select().from(projects).orderBy(desc(projects.topicId)).all()
    .map(project => ({...project, cover: covers.get(project.id) ?? null}));
};

export const findProject = (db: Db, topicId: number) => {
  const project = db.select().from(projects).where(eq(projects.topicId, topicId)).get();
  if (!project) return null;
  return {...project, images: db.select().from(images).where(eq(images.projectId, project.id)).orderBy(asc(images.position), asc(images.id)).all()};
};
