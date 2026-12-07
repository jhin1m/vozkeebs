import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import type {Db} from '../db/client.ts';
import {boards, images, pricePoints, projects} from '../db/schema.ts';
import {topicUrl} from './geekhack.ts';
import {storeImage} from './image-store.ts';
import type {ProjectCategory, ProjectKind} from './project-state.ts';
import {readSheet} from './sheet.ts';

/** Ngày lấy sheet, dùng làm ngày của mốc giá đầu tiên. */
const SHEET_DATE = '2026-12-07';

interface SeedTopic { topic: number; author: string; photos: string[] }
interface SeedProject {
  id: number; kind: ProjectKind; what: 'Keycap' | 'Phím' | 'Phụ kiện'; name: string; author: string;
  start: string | null; end: string | null; note: string; cover: string | null;
}
const CATEGORY: Record<SeedProject['what'], ProjectCategory> = {Keycap: 'keycap', 'Phím': 'keyboard', 'Phụ kiện': 'accessory'};

/**
 * Nạp dữ liệu ban đầu. Phím và IC/GB đã có thì bỏ qua trọn mục, kể cả giá và ảnh,
 * vì từ sau lần nạp đầu SQLite là bản gốc và có thể đã được admin sửa.
 */
export const seedDatabase = async (db: Db, seedDir: string, imagesDir: string) => {
  const json = async (file: string) => JSON.parse(await readFile(join(seedDir, file), 'utf8'));
  const sheet = readSheet(await json('boards.json'));
  const topics: Record<string, SeedTopic> = await json('board-topics.json');
  const seedProjects: SeedProject[] = await json('projects.json');

  // Ảnh trong seed đã là WebP tối đa 1200px, không có EXIF: giữ nguyên làm bản lớn, chỉ tạo thêm bản nhỏ.
  const photos = [...new Set([...Object.values(topics).flatMap(t => t.photos), ...seedProjects.flatMap(p => p.cover ?? [])])];
  const stored = new Map(await Promise.all(photos.map(async photo => {
    const large = await readFile(join(seedDir, 'img', photo));
    const {width, height} = await sharp(large).metadata();
    const small = await sharp(large).resize({width: 600, height: 600, fit: 'inside', withoutEnlargement: true}).webp({quality: 78}).toBuffer();
    return [photo, {...await storeImage(imagesDir, large, small), width, height}] as const;
  })));

  return db.transaction(tx => {
    const added = {boards: 0, projects: 0, images: 0};
    const addImages = (owner: {boardId: number} | {projectId: number}, files: string[], topic: number, author: string) => {
      files.forEach((file, position) => {
        tx.insert(images).values({...owner, ...stored.get(file)!, position, author, sourceUrl: topicUrl(topic)}).run();
        added.images++;
      });
    };

    for (const board of sheet) {
      const topic = topics[board.slug];
      const row = tx.insert(boards).values({...board, topicId: topic?.topic}).onConflictDoNothing({target: boards.slug}).returning({id: boards.id}).get();
      if (!row) continue;
      added.boards++;
      if (board.marketMin !== null && board.marketMax !== null) {
        tx.insert(pricePoints).values({boardId: row.id, marketMin: board.marketMin, marketMax: board.marketMax, source: 'sheet', observedOn: SHEET_DATE}).run();
      }
      if (topic) addImages({boardId: row.id}, topic.photos, topic.topic, topic.author);
    }

    for (const p of seedProjects) {
      const row = tx.insert(projects).values({
        topicId: p.id, kind: p.kind, category: CATEGORY[p.what], name: p.name, author: p.author, opensOn: p.start, closesOn: p.end, summary: p.note,
      }).onConflictDoNothing({target: projects.topicId}).returning({id: projects.id}).get();
      if (!row) continue;
      added.projects++;
      if (p.cover) addImages({projectId: row.id}, [p.cover], p.id, p.author);
    }
    return added;
  });
};
