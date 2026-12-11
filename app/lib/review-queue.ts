import {asc, eq, or} from 'drizzle-orm';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import type {Db} from '../db/client.ts';
import {boards, images, projects, reviewItems} from '../db/schema.ts';
import {valueText} from './fields.ts';
import {buildColorway, type CodeStatus, type ColorRow, defaultGroups, readCode, readColorRows} from './keycap-colors.ts';
import {pendingImagesDir} from './paths.ts';
import {rangeText} from './price.ts';
import {type ProjectDates, projectState, projectStateText, sortProjects} from './project-state.ts';
import {parseProposal} from './proposals.ts';
import {type ImageDirs, rejectReview} from './review.ts';
import {UserError} from './user-error.ts';

type ReviewRow = typeof reviewItems.$inferSelect;

/** Các nhóm của hàng chờ, việc gấp trước. */
export const QUEUE_GROUPS = {
  people: {title: 'Người xem gửi', hint: 'Ảnh và báo giá gửi từ trang Đóng góp'},
  open: {title: 'Đang mở hoặc sắp mở', hint: 'Sắp hết hạn xếp trước'},
  update: {title: 'Cập nhật IC / GB đã đăng', hint: 'Bài gốc vừa đổi thông tin'},
  board: {title: 'Thông tin phím', hint: 'Bài giới thiệu, thông số và thay đổi từ bảng giá'},
  colors: {title: 'Màu keycap', hint: 'Màu đọc từ bài GB, cần đối chiếu mã'},
  ic: {title: 'Đang hỏi ý kiến', hint: 'IC chưa mở bán'},
  undated: {title: 'Chưa rõ hạn', hint: 'Mở bài gốc để tìm ngày đóng'},
  closed: {title: 'Đã đóng', hint: 'Đã qua ngày đóng, thường không cần đăng nữa'},
  broken: {title: 'Dữ liệu hỏng', hint: 'Chỉ từ chối được'},
} as const;
export type QueueGroupKey = keyof typeof QUEUE_GROUPS;

export interface QueueRow {
  id: number;
  title: string;
  detail: string;
  /** Tên file ảnh nhỏ. */
  photo: string | null;
  hasWarning: boolean;
}
export interface QueueGroup { key: QueueGroupKey; rows: QueueRow[] }

interface Entry { row: QueueRow; group: QueueGroupKey; dates: ProjectDates; isPending: boolean }
const NO_DATES: ProjectDates = {kind: 'IC', stage: 'auto', opensOn: null, closesOn: null};

const SHEET_TEXT = {new: 'Phím mới từ bảng giá', update: 'Bảng giá đổi thông tin', missing: 'Không còn trong bảng giá'} as const;

const ALL_CODES = 'Đủ mã';
/** Tình trạng mã của bảng màu: mã không đổi được ra màu thì admin phải tự chọn, mã đoán thì cần đối chiếu. */
export const colorRowsText = (rows: ColorRow[]) => {
  // Chỉ tính mã của dòng được dùng mặc định: dòng bị bỏ qua (novelties ghi Pantone chẳng hạn) không cần admin chọn tay.
  const groups = defaultGroups(rows.map(row => row.group));
  const statuses = rows.filter((_, i) => groups[i] !== 'skip').flatMap(row => [readCode(row.base).status, readCode(row.legend).status]);
  const count = (status: CodeStatus) => statuses.filter(s => s === status).length;
  if (count('bad')) return `${count('bad')} mã không đổi được`;
  if (!buildColorway(readColorRows(rows, groups)).colorway) return 'Thiếu nhóm màu';
  if (count('guess')) return `${count('guess')} mã đoán`;
  return ALL_CODES;
};

const readEntries = (db: Db, items: ReviewRow[], today: string, pendingDir: string): Entry[] => {
  const boardNames = new Map(db.select({id: boards.id, name: boards.name}).from(boards).all().map(b => [b.id, b.name]));
  const byTopic = new Map(db.select().from(projects).all().map(p => [p.topicId, p]));
  const covers = new Map<number, string>();
  const projectCovers = new Map<number, string>();
  for (const image of db.select({boardId: images.boardId, projectId: images.projectId, file: images.smallFile}).from(images).orderBy(asc(images.position), asc(images.id)).all()) {
    if (image.boardId !== null && !covers.has(image.boardId)) covers.set(image.boardId, image.file);
    if (image.projectId !== null && !projectCovers.has(image.projectId)) projectCovers.set(image.projectId, image.file);
  }

  return items.map(item => {
    const base = {id: item.id, hasWarning: item.flags.length > 0};
    const isPending = item.status === 'pending';
    const parsed = parseProposal(item);
    if (!parsed) return {isPending, group: 'broken', dates: NO_DATES, row: {...base, title: 'Đề xuất bị hỏng', detail: `Mục số ${item.id}`, photo: null}};

    const pendingPhoto = 'photos' in parsed.proposal ? parsed.proposal.photos.find(p => existsSync(join(pendingDir, p.smallFile)))?.smallFile ?? null : null;
    if (parsed.kind === 'crawl') {
      const {change, topicId, fields} = parsed.proposal;
      const current = byTopic.get(topicId);
      const merged = change === 'update' ? {...current, ...fields} : fields;
      const dates: ProjectDates = {kind: merged.kind ?? 'GB', stage: 'auto', opensOn: merged.opensOn ?? null, closesOn: merged.closesOn ?? null};
      const state = projectState(dates, today);
      // `projectState` coi GB thiếu ngày đóng là đã đóng hoặc mở mãi. Ở đây cả hai đều là chưa biết, vì admin còn phải đi tìm ngày.
      const isUndated = state !== 'soon' && dates.kind === 'GB' && !dates.closesOn;
      const group = change === 'update' ? 'update' : isUndated ? 'undated' : state === 'ic' ? 'ic' : state === 'closed' ? 'closed' : 'open';
      const closedOn = state === 'closed' && dates.closesOn ? `Đóng ${valueText('closesOn', dates.closesOn)}` : null;
      const stateText = isUndated ? 'Chưa rõ hạn' : closedOn ?? projectStateText(dates, today);
      return {
        isPending, group, dates,
        row: {
          ...base, title: merged.name ?? `Topic ${topicId}`, photo: pendingPhoto,
          detail: [merged.kind, merged.category && valueText('category', merged.category), stateText].filter(Boolean).join(' · '),
        },
      };
    }

    if (parsed.kind === 'colorway') {
      const {topicId, rows} = parsed.proposal;
      const project = byTopic.get(topicId);
      const status = colorRowsText(rows);
      return {
        isPending, group: 'colors', dates: NO_DATES,
        row: {
          ...base, hasWarning: base.hasWarning || status !== ALL_CODES, title: project?.name ?? `Topic ${topicId}`,
          photo: (project && projectCovers.get(project.id)) ?? null, detail: `${rows.length} dòng màu · ${status}`,
        },
      };
    }

    const newName = parsed.kind === 'sheet' ? (parsed.proposal.change === 'new' ? parsed.proposal.board.name : null) : 'boardName' in parsed.proposal ? parsed.proposal.boardName : null;
    const title = (item.boardId !== null && boardNames.get(item.boardId)) || (newName ?? 'Phím không còn trên web');
    const photo = pendingPhoto ?? (item.boardId === null ? null : covers.get(item.boardId) ?? null);
    const isNewBoard = item.boardId === null && newName !== null;
    const sent = (text: string) => (isNewBoard ? `${text} · Phím mới` : text);
    switch (parsed.kind) {
      case 'photo': return {isPending, group: 'people', dates: NO_DATES, row: {...base, title, photo, detail: sent(`Gửi ${parsed.proposal.photos.length} ảnh`)}};
      case 'price': return {isPending, group: 'people', dates: NO_DATES, row: {...base, title, photo, detail: sent(`Báo giá ${rangeText([parsed.proposal.marketMin, parsed.proposal.marketMax])}`)}};
      case 'profile': return {isPending, group: 'board', dates: NO_DATES, row: {...base, title, photo, detail: 'Bài giới thiệu và thông số'}};
      case 'sheet': return {isPending, group: 'board', dates: NO_DATES, row: {...base, title, photo, detail: SHEET_TEXT[parsed.proposal.change]}};
    }
  });
};

const DATED: readonly QueueGroupKey[] = ['open', 'update', 'closed'];
const inGroups = (entries: Entry[], today: string) => (Object.keys(QUEUE_GROUPS) as QueueGroupKey[]).map(key => {
  const found = entries.filter(entry => entry.group === key);
  return {key, entries: DATED.includes(key) ? sortProjects(found.map(entry => ({...entry.dates, entry})), today).map(({entry}) => entry) : found};
});

/**
 * Hàng chờ đã chia nhóm, và mục cần mở. Mục được hỏi mà vừa xử lý xong thì mở mục đứng ngay sau nó, nên duyệt liên tục
 * không phải quay lại danh sách. `isFound` là `false` khi không hỏi mục nào, hoặc mục đó không tồn tại.
 */
export const readQueue = (db: Db, askedId: number | null, today: string, pendingDir = pendingImagesDir) => {
  const isPending = eq(reviewItems.status, 'pending');
  const items = db.select().from(reviewItems).where(askedId === null ? isPending : or(isPending, eq(reviewItems.id, askedId)))
    .orderBy(asc(reviewItems.createdAt), asc(reviewItems.id)).all();
  const grouped = inGroups(readEntries(db, items, today, pendingDir), today);
  const all = grouped.flatMap(group => group.entries);
  const at = all.findIndex(entry => entry.row.id === askedId);
  const selected = all.slice(Math.max(at, 0)).find(entry => entry.isPending) ?? all.findLast(entry => entry.isPending);
  const groups: QueueGroup[] = grouped.map(({key, entries}) => ({key, rows: entries.filter(entry => entry.isPending).map(entry => entry.row)})).filter(group => group.rows.length > 0);
  return {
    groups, isFound: at >= 0, total: all.filter(entry => entry.isPending).length,
    selected: selected ? items.find(item => item.id === selected.row.id)! : null,
  };
};

/**
 * Từ chối các IC/GB đã đóng mà admin vừa thấy trong danh sách. Nhóm được tính lại ở đây: mục vừa có đề xuất mới, vừa được
 * người khác xử lý hoặc không thuộc nhóm này thì để yên. Trả về số mục đã từ chối.
 */
export const rejectClosed = (db: Db, ids: number[], actor: string, today: string, dirs?: ImageDirs) => {
  const closed = readQueue(db, null, today, dirs?.pending).groups.find(group => group.key === 'closed')?.rows ?? [];
  let rejected = 0;
  for (const {id} of closed.filter(row => ids.includes(row.id))) {
    try {
      rejectReview(db, id, actor, dirs);
      rejected++;
    } catch (error) {
      if (!(error instanceof UserError)) throw error;
    }
  }
  return rejected;
};
