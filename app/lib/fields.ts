import {LAYOUTS, layoutLabel} from './layouts.ts';
import {rangeText, toRange} from './price.ts';
import type {ProjectCategory, ProjectKind, ProjectStage} from './project-state.ts';
import {timeText} from './time-text.ts';

// Mô tả các trường admin sửa được, dùng chung cho form, hàng chờ và nhật ký.

type Option = {value: string; label: string};
export interface Field {
  label: string;
  /** `lines`: mỗi dòng một mục. `flag`: ô đánh dấu. */
  input: 'text' | 'long' | 'lines' | 'integer' | 'date' | 'url' | 'choice' | 'flag';
  isOptional?: boolean;
  options?: Option[];
  description?: string;
}

const options = <T extends string>(labels: Record<T, string>): Option[] => Object.entries<string>(labels).map(([value, label]) => ({value, label}));
const kindLabel: Record<ProjectKind, string> = {IC: 'IC (hỏi ý kiến)', GB: 'GB (gom đơn)'};
const categoryLabel: Record<ProjectCategory, string> = {keycap: 'Keycap', keyboard: 'Phím', accessory: 'Phụ kiện'};
const stageLabel: Record<ProjectStage, string> = {auto: 'Tự tính theo ngày', producing: 'Đang sản xuất', shipped: 'Đã trả hàng', cancelled: 'Đã huỷ'};

export const FIELDS = {
  slug: {label: 'Đường dẫn', input: 'text'},
  name: {label: 'Tên', input: 'text'},
  maker: {label: 'Maker', input: 'text'},
  layout: {label: 'Layout', input: 'choice', options: LAYOUTS.map(value => ({value, label: layoutLabel[value]}))},
  mounting: {label: 'Mounting', input: 'text', isOptional: true},
  shipYears: {label: 'Trả hàng', input: 'text', isOptional: true},
  notes: {label: 'Nhận xét', input: 'lines', isOptional: true, description: 'Mỗi dòng là một ý'},
  isRare: {label: 'Hàng hiếm', input: 'flag'},
  retailMin: {label: 'Retail từ (USD)', input: 'integer', isOptional: true},
  retailMax: {label: 'Retail đến (USD)', input: 'integer', isOptional: true},
  marketMin: {label: 'Giá chợ từ (USD)', input: 'integer', isOptional: true},
  marketMax: {label: 'Giá chợ đến (USD)', input: 'integer', isOptional: true},
  topicId: {label: 'Số topic geekhack', input: 'integer', isOptional: true},
  isHidden: {label: 'Ẩn khỏi web', input: 'flag'},
  observedOn: {label: 'Ngày thấy giá', input: 'date'},
  evidenceUrl: {label: 'Link bằng chứng', input: 'url', isOptional: true},
  vndPerUsd: {label: 'Số VND cho 1 USD', input: 'integer'},
  author: {label: 'Người làm', input: 'text', isOptional: true},
  kind: {label: 'IC hay GB', input: 'choice', options: options(kindLabel)},
  category: {label: 'Loại', input: 'choice', options: options(categoryLabel)},
  opensOn: {label: 'Ngày mở', input: 'date', isOptional: true},
  closesOn: {label: 'Ngày đóng', input: 'date', isOptional: true},
  stage: {label: 'Giai đoạn', input: 'choice', options: options(stageLabel)},
  summary: {label: 'Tóm tắt', input: 'long', isOptional: true},
  title: {label: 'Tiêu đề', input: 'text'},
  body: {label: 'Nội dung', input: 'long'},
  status: {label: 'Trạng thái', input: 'choice', options: options({draft: 'Nháp', published: 'Đã đăng'})},
  publishedAt: {label: 'Ngày đăng', input: 'text'},
} satisfies Record<string, Field>;
export type FieldName = keyof typeof FIELDS;
export type Values = Record<string, unknown>;

/** Xếp theo thứ tự trong `FIELDS`, để các ô đi cùng nhau luôn nằm cạnh nhau. */
export const inFieldOrder = (values: Values): [FieldName, unknown][] => (Object.keys(FIELDS) as FieldName[]).filter(name => name in values).map(name => [name, values[name]]);

export const fieldOf = (name: string): Field | undefined => (FIELDS as Record<string, Field>)[name];

const readInteger = (text: string) => (/^\d+$|^\d{1,3}(\.\d{3})+$/.test(text) ? Number(text.replaceAll('.', '')) : text);

/** Đổi dữ liệu form sang kiểu của database. Chữ không đọc được thì giữ nguyên để bước kiểm tra báo lỗi đúng ô. */
export const readFields = (form: FormData, names: readonly FieldName[]): Values => {
  const values: Values = {};
  for (const name of names) {
    const {input} = FIELDS[name];
    if (input === 'flag') {
      values[name] = form.has(name);
      continue;
    }
    const raw = form.get(name);
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (input === 'lines') values[name] = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    else if (input === 'long') values[name] = text.replace(/\r\n/g, '\n');
    else if (!text) values[name] = null;
    else values[name] = input === 'integer' ? readInteger(text) : text;
  }
  return values;
};

const dateText = (date: string) => date.split('-').reverse().join('/');

const EMPTY = 'Để trống';
export const valueText = (name: string, value: unknown): string => {
  const field = fieldOf(name);
  if (field?.input === 'flag') return value ? 'Có' : 'Không';
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return EMPTY;
  if (Array.isArray(value)) return value.join('\n');
  if (name === 'publishedAt') return timeText(String(value));
  if (field?.input === 'choice') return field.options?.find(o => o.value === value)?.label ?? String(value);
  if (field?.input === 'date') return dateText(String(value));
  if (field?.label.endsWith('(USD)')) return rangeText([Number(value), Number(value)]);
  return String(value);
};

const RANGES = [{label: 'Retail', min: 'retailMin', max: 'retailMax'}, {label: 'Giá chợ', min: 'marketMin', max: 'marketMax'}];
/** `photos` là tên file bản nhỏ, để thấy được cả lần chỉ đổi thứ tự ảnh. */
export interface Change { label: string; before: string | null; after: string | null; photos?: {before: string[]; after: string[]} }

/** Chỉ giữ các dòng từ chỗ khác đầu tiên tới chỗ khác cuối cùng, vì nội dung bài viết dài nhiều trang. */
const trimSameLines = (before: string, after: string): [string, string] => {
  const [a, b] = [before.split('\n'), after.split('\n')];
  const shorter = Math.min(a.length, b.length);
  let start = 0;
  while (start < shorter && a[start] === b[start]) start++;
  let end = 0;
  while (end < shorter - start && a.at(-1 - end) === b.at(-1 - end)) end++;
  const show = (lines: string[]) => [...(start ? ['…'] : []), ...lines.slice(start, lines.length - end), ...(end ? ['…'] : [])].join('\n');
  return [show(a), show(b)];
};

/** Các dòng "trước, sau" cho nhật ký. Hai đầu khoảng giá gộp thành một dòng. */
export const describeChanges = (before: Values | null, after: Values | null): Change[] => {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const changes: Change[] = [];
  const text = (values: Values | null, key: string, show: (values: Values) => string) => (values && key in values ? show(values) : null);
  for (const {label, min, max} of RANGES) {
    if (!keys.has(min)) continue;
    const show = (v: Values) => rangeText(toRange(v[min] as number | null, v[max] as number | null));
    changes.push({label, before: text(before, min, show), after: text(after, min, show)});
    keys.delete(min);
    keys.delete(max);
  }
  for (const key of keys) {
    if (key === 'images') {
      const show = (v: Values) => `${(v.images as unknown[]).length} ảnh`;
      const files = (v: Values | null) => ((v?.images ?? []) as {smallFile: string}[]).map(image => image.smallFile);
      changes.push({label: 'Ảnh', before: text(before, key, show), after: text(after, key, show), photos: {before: files(before), after: files(after)}});
    } else if (key === 'body' && before?.body && after?.body) {
      const [was, is] = trimSameLines(String(before.body), String(after.body));
      changes.push({label: FIELDS.body.label, before: was, after: is});
    } else if (fieldOf(key)) {
      const show = (v: Values) => valueText(key, v[key]);
      changes.push({label: fieldOf(key)!.label, before: text(before, key, show), after: text(after, key, show)});
    }
  }
  // Ô bỏ trống ngay từ lúc tạo không phải là thay đổi.
  return changes.filter(change => change.before !== null || change.after !== EMPTY);
};
