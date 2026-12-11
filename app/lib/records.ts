import {z} from 'zod';
import {colorwaySchema} from './keycap-colors.ts';
import {LAYOUTS} from './layouts.ts';
import {introProblems} from './markdown.ts';
import {PROJECT_CATEGORIES, PROJECT_KINDS, PROJECT_STAGES, vietnamToday} from './project-state.ts';
import {UserError} from './user-error.ts';
import {VIDEO_ID} from './videos.ts';

// Giới hạn của từng trường, dùng cho cả form admin lẫn dữ liệu đề xuất từ bên ngoài.

const text = (max: number) => z.string({error: 'Cần điền'}).trim().min(1, 'Cần điền').max(max, `Tối đa ${max} ký tự`);
const money = z.int({error: 'Nhập số nguyên, ví dụ 450'}).min(0, 'Không được âm').max(1_000_000, 'Số quá lớn').nullable();
export const topicNumber = z.int({error: 'Nhập số topic, ví dụ 125465'}).positive('Nhập số topic, ví dụ 125465');
export const calendarDate = z.iso.date({error: 'Chọn một ngày có thật'});
export const webUrl = z.url({protocol: /^https?$/, error: 'Link phải bắt đầu bằng http:// hoặc https://'}).max(500, 'Link quá dài');

const videoSchema = z.strictObject({
  id: z.string().regex(VIDEO_ID, 'Mỗi dòng cần bắt đầu bằng link một video YouTube'),
  title: z.string().min(1, 'Mỗi dòng cần đủ link, tiêu đề và kênh, cách nhau bằng dấu |').max(150, 'Tiêu đề video tối đa 150 ký tự'),
  channel: z.string().min(1, 'Mỗi dòng cần đủ link, tiêu đề và kênh, cách nhau bằng dấu |').max(80, 'Tên kênh tối đa 80 ký tự'),
});

/** Bài giới thiệu, thông số và video: phần sheet không có. */
export const profileSchema = z.strictObject({
  typingAngle: text(160).nullable(),
  caseMaterial: text(160).nullable(),
  weight: text(160).nullable(),
  pcb: text(160).nullable(),
  plate: text(160).nullable(),
  videos: z.array(videoSchema).max(6, 'Tối đa 6 video').refine(list => new Set(list.map(v => v.id)).size === list.length, 'Có video bị lặp'),
  intro: z.string().trim().max(6000, 'Tối đa 6.000 ký tự').superRefine((body, context) => {
    for (const message of introProblems(body)) context.addIssue({code: 'custom', message});
  }),
});

/** Các trường có trong sheet. */
export const sheetBoardSchema = z.strictObject({
  name: text(80),
  maker: text(80),
  layout: z.enum(LAYOUTS, {error: 'Chọn layout'}),
  mounting: text(120).nullable(),
  shipYears: text(160).nullable(),
  notes: z.array(text(600)).max(12, 'Tối đa 12 ý'),
  isRare: z.boolean(),
  retailMin: money,
  retailMax: money,
  marketMin: money,
  marketMax: money,
});

export const boardSchema = z.strictObject({
  ...sheetBoardSchema.shape,
  ...profileSchema.shape,
  topicId: topicNumber.nullable(),
  isHidden: z.boolean(),
});

export const projectSchema = z.strictObject({
  kind: z.enum(PROJECT_KINDS, {error: 'Chọn IC hoặc GB'}),
  category: z.enum(PROJECT_CATEGORIES, {error: 'Chọn loại'}),
  name: text(120),
  author: text(80).nullable(),
  opensOn: calendarDate.nullable(),
  closesOn: calendarDate.nullable(),
  stage: z.enum(PROJECT_STAGES, {error: 'Chọn giai đoạn'}),
  summary: z.string().trim().max(600, 'Tối đa 600 ký tự'),
  colorway: colorwaySchema.nullable(),
  isHidden: z.boolean(),
});

export const pricePointSchema = z.strictObject({
  marketMin: money.refine(value => value !== null, 'Cần điền giá'),
  marketMax: money,
  observedOn: calendarDate.refine(day => day <= vietnamToday(), 'Ngày này chưa tới'),
  evidenceUrl: webUrl.nullable(),
});

/** Kiểm tra bằng schema, lỗi thành câu tiếng Việt gắn với từng ô. */
export const check = <T extends z.ZodType>(schema: T, values: unknown, message = 'Chưa lưu. Xem lại các ô báo lỗi.'): z.output<T> => {
  const result = schema.safeParse(values);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[String(issue.path[0] ?? '')] ??= issue.message;
  throw new UserError(message, {fields});
};

/** Nhập một đầu khoảng giá nghĩa là chỉ có một mức. */
export const fillRange = <T extends Record<string, unknown>>(values: T, min: keyof T & string, max: keyof T & string): T =>
  min in values && max in values ? {...values, [min]: values[min] ?? values[max], [max]: values[max] ?? values[min]} : values;

/** Các điều kiện giữa hai trường, kiểm tra trên mục sau khi đã gộp thay đổi. */
export const checkPairs = (values: Record<string, unknown>) => {
  const fields: Record<string, string> = {};
  for (const [min, max] of [['retailMin', 'retailMax'], ['marketMin', 'marketMax']] as const) {
    const [low, high] = [values[min] ?? null, values[max] ?? null] as (number | null)[];
    if ((low === null) !== (high === null)) fields[min] = 'Cần cả hai đầu khoảng giá';
    else if (low! > high!) fields[max] = 'Phải từ giá thấp nhất trở lên';
  }
  if (values.opensOn && values.closesOn && values.opensOn > values.closesOn) fields.closesOn = 'Ngày đóng phải sau ngày mở';
  if (Object.keys(fields).length) throw new UserError('Chưa lưu. Xem lại các ô báo lỗi.', {fields});
};
