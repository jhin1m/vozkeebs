export const PROJECT_KINDS = ['IC', 'GB'] as const;
export const PROJECT_CATEGORIES = ['keycap', 'keyboard', 'accessory'] as const;
/** `auto` là tính theo ngày; các giai đoạn còn lại do admin đặt và thắng ngày. */
export const PROJECT_STAGES = ['auto', 'producing', 'shipped', 'cancelled'] as const;

export type ProjectKind = (typeof PROJECT_KINDS)[number];
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];
export type ProjectStage = (typeof PROJECT_STAGES)[number];
export type ProjectState = 'open' | 'soon' | 'ic' | 'closed' | Exclude<ProjectStage, 'auto'>;

export interface ProjectDates {
  kind: ProjectKind;
  stage: ProjectStage;
  /** `YYYY-MM-DD` */
  opensOn: string | null;
  closesOn: string | null;
}

const vietnamDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
/** Ngày `YYYY-MM-DD` theo giờ Việt Nam, bất kể máy chủ hay trình duyệt đặt múi giờ nào. */
export const vietnamToday = (now: Date = new Date()) => vietnamDate.format(now);

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Ngày đóng vẫn tính là đang mở. */
export const projectState = (p: ProjectDates, today: string): ProjectState => {
  if (p.stage !== 'auto') return p.stage;
  if (p.opensOn && p.opensOn > today) return 'soon';
  if (p.closesOn) return p.closesOn >= today ? 'open' : 'closed';
  if (p.kind === 'IC') return 'ic';
  return p.opensOn ? 'open' : 'closed';
};

export const projectStateText = (p: ProjectDates, today: string) => {
  switch (projectState(p, today)) {
    case 'soon': return `Mở sau ${daysBetween(today, p.opensOn!)} ngày`;
    case 'open': {
      if (!p.closesOn) return 'Đang mở';
      const left = daysBetween(today, p.closesOn);
      return left === 0 ? 'Đóng hôm nay' : `Còn ${left} ngày`;
    }
    case 'ic': return 'Đang hỏi ý kiến';
    case 'closed': return 'Đã đóng';
    case 'producing': return 'Đang sản xuất';
    case 'shipped': return 'Đã trả hàng';
    case 'cancelled': return 'Đã huỷ';
  }
};

/** Thứ tự hiện trên trang IC / GB. */
export const STATE_ORDER: ProjectState[] = ['open', 'soon', 'ic', 'closed', 'producing', 'shipped', 'cancelled'];
/** Đang mở trước, trong cùng trạng thái thì ngày gần hôm nay nhất trước, chưa có ngày xuống cuối. */
export const sortProjects = <T extends ProjectDates>(projects: T[], today: string): T[] => {
  const order = (p: T) => STATE_ORDER.indexOf(projectState(p, today));
  const distance = (p: T) => { const date = p.closesOn ?? p.opensOn; return date ? Math.abs(daysBetween(today, date)) : 1e9; };
  return projects.toSorted((a, b) => order(a) - order(b) || distance(a) - distance(b));
};

/** GB đang chạy được mấy phần, từ 0 đến 1. Thiếu ngày hoặc không còn chạy thì null. */
export const projectProgress = (p: ProjectDates, today: string) => {
  const state = projectState(p, today);
  if (!p.opensOn || !p.closesOn || (state !== 'open' && state !== 'soon')) return null;
  const total = daysBetween(p.opensOn, p.closesOn);
  return total > 0 ? Math.min(1, Math.max(0, daysBetween(p.opensOn, today) / total)) : null;
};
