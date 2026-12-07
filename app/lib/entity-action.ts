import {z} from 'zod';
import type {Db} from '../db/client.ts';
import {addImages, arrangeImages, type Editable, IMAGE_MOVES, saveEntity} from './edit.ts';
import {type FieldName, readFields} from './fields.ts';
import {articleImagesDir, imagesDir} from './paths.ts';
import {check, webUrl} from './records.ts';
import {filesIn, saveUpload, type SentForm} from './upload.ts';
import {MAX_PHOTOS} from './upload-limits.ts';
import {UserError} from './user-error.ts';

/** Ảnh trong bài viết không có topic gốc để dẫn về, nên phải ghi rõ của ai. */
const articleCreditSchema = z.object({author: z.string().trim().min(1, 'Ghi ảnh của ai').max(80, 'Tối đa 80 ký tự'), sourceUrl: webUrl.nullable()});
const readCredit = (type: Editable, form: FormData) => {
  const text = (name: string) => String(form.get(name) ?? '').trim() || null;
  return type === 'article'
    ? check(articleCreditSchema, {author: text('author') ?? '', sourceUrl: text('sourceUrl')})
    : {author: text('author')?.slice(0, 80) ?? null, sourceUrl: null};
};

/** Tải ảnh lên, xếp lại và xoá ảnh, giống nhau ở mọi trang sửa. */
export const editPhotos = async (db: Db, type: Editable, id: number, form: SentForm, actor: string): Promise<string> => {
  switch (form.get('intent')) {
    case 'upload': {
      const files = filesIn(form, 'photos');
      if (!files.length) throw new UserError('Chưa chọn ảnh nào.');
      if (files.length > MAX_PHOTOS) throw new UserError(`Mỗi lần tối đa ${MAX_PHOTOS} ảnh.`);
      const credit = readCredit(type, form);
      const saved = [];
      for (const file of files) saved.push({...await saveUpload(file, type === 'article' ? articleImagesDir : imagesDir), ...credit});
      return addImages(db, type, id, saved, actor) ? `Đã thêm ${saved.length} ảnh.` : 'Các ảnh này đã có sẵn.';
    }
    case 'arrange': {
      const move = IMAGE_MOVES.find(m => m === form.get('move'));
      if (!move) throw new UserError('Không rõ thao tác này.');
      arrangeImages(db, type, id, String(form.get('file')), move, actor);
      return move === 'delete' ? 'Đã xoá ảnh. Muốn lấy lại thì khôi phục trong nhật ký.' : 'Đã xếp lại ảnh.';
    }
    default: throw new UserError('Không rõ thao tác này.');
  }
};

/** Các thao tác giống nhau giữa trang sửa phím và trang sửa IC/GB. */
export const editEntity = (db: Db, type: 'board' | 'project', id: number, names: readonly FieldName[], form: SentForm, actor: string): Promise<string> | string => {
  if (form.get('intent') !== 'save') return editPhotos(db, type, id, form, actor);
  return saveEntity(db, type, id, readFields(form, names), {updatedAt: String(form.get('updatedAt')), actor}) ? 'Đã lưu.' : 'Không có gì thay đổi.';
};
