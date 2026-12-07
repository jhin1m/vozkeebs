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

const ORDER: ProjectState[] = ['open', 'soon', 'ic', 'closed', 'producing', 'shipped', 'cancelled'];
/** Đang mở trước, trong cùng trạng thái thì ngày gần nhất trước, chưa có ngày xuống cuối. */
export const sortProjects = <T extends ProjectDates>(projects: T[], today: string): T[] =>
  projects.toSorted((a, b) =>
    ORDER.indexOf(projectState(a, today)) - ORDER.indexOf(projectState(b, today))
    || (a.closesOn ?? a.opensOn ?? '9').localeCompare(b.closesOn ?? b.opensOn ?? '9'));
