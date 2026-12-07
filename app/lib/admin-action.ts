import {data} from 'react-router';
import {type SentForm, skipForm, withForm} from './upload.ts';
import {UserError} from './user-error.ts';

export interface ActionResult {
  ok: boolean;
  message: string;
  /** Lỗi theo tên ô. */
  fields: Record<string, string>;
  /** Form nào trên trang vừa gửi, để lỗi hiện đúng chỗ. */
  intent: string;
  id: string;
}

/** Đọc form rồi chạy một thao tác ghi; lỗi do người dùng thành thông báo trên trang, lỗi khác vẫn là lỗi 500. `work` trả về câu báo thành công. */
export const runAction = async (request: Request, work: (form: SentForm, intent: string) => Promise<string> | string, limits: {images?: number} = {}) => {
  const source = {intent: '', id: ''};
  try {
    const message = await withForm(request, limits, form => {
      source.intent = String(form.get('intent') ?? '');
      source.id = String(form.get('id') ?? '');
      return work(form, source.intent);
    });
    return data<ActionResult>({ok: true, message, fields: {}, ...source});
  } catch (error) {
    if (!request.bodyUsed) void skipForm(request, limits);
    if (!(error instanceof UserError)) throw error;
    return data<ActionResult>({ok: false, message: error.message, fields: error.fields, ...source}, {status: error.status});
  }
};

/** Số trong URL hoặc form; không phải số thì 404. */
export const readId = (value: unknown) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw data(null, {status: 404});
  return id;
};

export const readPage = (url: string) => Math.max(1, Math.trunc(Number(new URL(url).searchParams.get('trang'))) || 1);
