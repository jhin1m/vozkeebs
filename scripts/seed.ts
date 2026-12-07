import {resolve} from 'node:path';
import {getDb} from '../app/db/client.ts';
import {imagesDir} from '../app/lib/paths.ts';
import {seedDatabase} from '../app/lib/seed-data.ts';

const added = await seedDatabase(getDb(), resolve('seed'), imagesDir);
console.log(`Đã thêm ${added.boards} phím, ${added.projects} IC/GB, ${added.images} ảnh.`);
