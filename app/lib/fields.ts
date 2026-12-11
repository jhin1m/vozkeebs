import {codeLabel, type Colorway, GROUP_TEXT, KEY_GROUPS, PARTS} from './keycap-colors.ts';
import {LAYOUTS, layoutLabel} from './layouts.ts';
import {rangeText, toRange} from './price.ts';
import type {ProjectCategory, ProjectKind, ProjectStage} from './project-state.ts';
import {timeText} from './time-text.ts';
import {type BoardVideo, readVideo, videoText} from './videos.ts';

// Mô tả các trường admin sửa được, dùng chung cho form, hàng chờ và nhật ký.

type Option = {value: string; label: string};
export interface Field {
  label: string;
  /** `lines`: mỗi dòng một mục. `videos`: mỗi dòng một video. `flag`: ô đánh dấu. `colorway`: màu keycap, form gửi JSON. */
  input: 'text' | 'long' | 'lines' | 'videos' | 'integer' | 'date' | 'url' | 'choice' | 'flag' | 'colorway';
  /** Số dòng của ô nhiều dòng, khi cần khác mặc định. */
  rows?: number;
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
  typingAngle: {label: 'Góc gõ', input: 'text', isOptional: true},
  caseMaterial: {label: 'Chất liệu', input: 'text', isOptional: true},
  weight: {label: 'Trọng lượng', input: 'text', isOptional: true},
  pcb: {label: 'PCB', input: 'text', isOptional: true},
  plate: {label: 'Plate', input: 'text', isOptional: true},
  videos: {label: 'Video', input: 'videos', isOptional: true, description: 'Mỗi dòng một video: link YouTube | tiêu đề | kênh'},
  intro: {label: 'Giới thiệu', input: 'long', rows: 16, isOptional: true, description: 'Viết bằng Markdown, tiêu đề mục bắt đầu bằng ##'},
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
  colorway: {label: 'Màu keycap', input: 'colorway', isOptional: true, description: 'Chỉ cho bộ keycap: màu nền và màu chữ của ba nhóm phím. Có màu thì trang của mục này hiện phần thử trên layout.'},
  title: {label: 'Tiêu đề', input: 'text'},
  body: {label: 'Nội dung', input: 'long'},
  status: {label: 'Trạng thái', input: 'choice', options: options({draft: 'Nháp', published: 'Đã đăng'})},
  publishedAt: {label: 'Ngày đăng', input: 'text'},
} satisfies Record<string, Field>;
export type FieldName = keyof typeof FIELDS;
/** Thông số thêm ở trang phím; ô nào trống thì trang không có dòng đó. */
export const SPEC_FIELDS = ['typingAngle', 'caseMaterial', 'weight', 'pcb', 'plate'] as const satisfies FieldName[];
export type Values = Record<string, unknown>;

/** Xếp theo thứ tự trong `FIELDS`, để các ô đi cùng nhau luôn nằm cạnh nhau. */
export const inFieldOrder = (values: Values): [FieldName, unknown][] => (Object.keys(FIELDS) as FieldName[]).filter(name => name in values).map(name => [name, values[name]]);

/** Ô nhiều dòng chiếm cả hàng trong form. */
export const isWideField = (name: FieldName) => ['lines', 'videos', 'long', 'colorway'].includes(FIELDS[name].input);

export const fieldOf = (name: string): Field | undefined => (FIELDS as Record<string, Field>)[name];

const readInteger = (text: string) => (/^\d+$|^\d{1,3}(\.\d{3})+$/.test(text) ? Number(text.replaceAll('.', '')) : text);
const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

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
    const lines = () => text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    if (input === 'lines') values[name] = lines();
    else if (input === 'videos') values[name] = lines().map(readVideo);
    else if (input === 'long') values[name] = text.replace(/\r\n/g, '\n');
    else if (!text) values[name] = null;
    else if (input === 'colorway') values[name] = readJson(text);
    else values[name] = input === 'integer' ? readInteger(text) : text;
  }
  return values;
};

const dateText = (date: string) => date.split('-').reverse().join('/');
/** "Alpha CP/N9 · Mod N9/CP · Accent RO2/CP": màu nền rồi màu chữ của từng nhóm. */
const colorwayText = (colors: Colorway) =>
  KEY_GROUPS.map(group => `${GROUP_TEXT[group].name} ${PARTS.map(part => codeLabel(colors[group][part])).join('/')}`).join(' · ');

/** Chữ trong ô sửa; `readFields` đọc ngược lại được. */
export const inputText = (name: FieldName, value: unknown): string => {
  if (FIELDS[name].input === 'videos') return ((value ?? []) as BoardVideo[]).map(videoText).join('\n');
  if (FIELDS[name].input === 'colorway') return value ? JSON.stringify(value) : '';
  return Array.isArray(value) ? value.join('\n') : value === null || value === undefined ? '' : String(value);
};

const EMPTY = 'Để trống';
export const isEmptyValue = (name: string, value: unknown) => valueText(name, value) === EMPTY;
export const valueText = (name: string, value: unknown): string => {
  const field = fieldOf(name);
  if (field?.input === 'flag') return value ? 'Có' : 'Không';
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return EMPTY;
  if (field?.input === 'videos') return inputText('videos', value);
  if (field?.input === 'colorway') return colorwayText(value as Colorway);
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
    } else if ((key === 'body' || key === 'intro') && before?.[key] && after?.[key]) {
      const [was, is] = trimSameLines(String(before[key]), String(after[key]));
      changes.push({label: FIELDS[key].label, before: was, after: is});
    } else if (fieldOf(key)) {
      const show = (v: Values) => valueText(key, v[key]);
      changes.push({label: fieldOf(key)!.label, before: text(before, key, show), after: text(after, key, show)});
    }
  }
  // Ô bỏ trống ngay từ lúc tạo không phải là thay đổi.
  return changes.filter(change => change.before !== null || change.after !== EMPTY);
};
