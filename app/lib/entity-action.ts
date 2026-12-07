import type {Db} from '../db/client.ts';
import {addImages, arrangeImages, type Editable, IMAGE_MOVES, saveEntity} from './edit.ts';
import {type FieldName, readFields} from './fields.ts';
import {imagesDir} from './paths.ts';
import {filesIn, saveUpload} from './upload.ts';
import {MAX_PHOTOS} from './upload-limits.ts';
import {UserError} from './user-error.ts';

/** Các thao tác giống nhau giữa trang sửa phím và trang sửa IC/GB. */
export const editEntity = async (db: Db, type: Editable, id: number, names: readonly FieldName[], form: FormData, actor: string): Promise<string> => {
  switch (form.get('intent')) {
    case 'save':
      return saveEntity(db, type, id, readFields(form, names), {updatedAt: String(form.get('updatedAt')), actor}) ? 'Đã lưu.' : 'Không có gì thay đổi.';
    case 'upload': {
      const files = filesIn(form, 'photos');
      if (!files.length) throw new UserError('Chưa chọn ảnh nào.');
      if (files.length > MAX_PHOTOS) throw new UserError(`Mỗi lần tối đa ${MAX_PHOTOS} ảnh.`);
      const author = String(form.get('author') ?? '').trim().slice(0, 80) || null;
      const saved = [];
      for (const file of files) saved.push({...await saveUpload(file, imagesDir), author, sourceUrl: null});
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
