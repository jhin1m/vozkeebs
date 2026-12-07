import {expect, test} from 'vitest';
import {daysBetween, type ProjectDates, projectProgress, projectState, projectStateText, sortProjects, vietnamToday} from './project-state.ts';

const gb = (over: Partial<ProjectDates> = {}): ProjectDates => ({kind: 'GB', stage: 'auto', opensOn: '2026-11-09', closesOn: '2026-12-09', ...over});

test('hôm nay tính theo giờ Việt Nam', () => {
  expect(vietnamToday(new Date('2026-12-09T16:59:59Z'))).toBe('2026-12-09');
  expect(vietnamToday(new Date('2026-12-09T17:00:00Z'))).toBe('2026-12-10');
});

test('GB chuyển trạng thái theo ngày, ngày đóng vẫn còn mở', () => {
  expect(projectState(gb(), '2026-11-08')).toBe('soon');
  expect(projectState(gb(), '2026-11-09')).toBe('open');
  expect(projectState(gb(), '2026-12-09')).toBe('open');
  expect(projectState(gb(), '2026-12-10')).toBe('closed');
});

test('thiếu ngày: IC là hỏi ý kiến, GB đã mở mà chưa có ngày đóng vẫn mở', () => {
  expect(projectState(gb({kind: 'IC', opensOn: null, closesOn: null}), '2026-12-08')).toBe('ic');
  expect(projectState(gb({closesOn: null}), '2026-12-08')).toBe('open');
  expect(projectState(gb({opensOn: null, closesOn: null}), '2026-12-08')).toBe('closed');
});

test('giai đoạn admin đặt thắng ngày', () => {
  expect(projectState(gb({stage: 'cancelled'}), '2026-11-20')).toBe('cancelled');
  expect(projectStateText(gb({stage: 'producing'}), '2027-01-01')).toBe('Đang sản xuất');
});

test('câu trạng thái', () => {
  expect(projectStateText(gb(), '2026-11-07')).toBe('Mở sau 2 ngày');
  expect(projectStateText(gb(), '2026-12-07')).toBe('Còn 2 ngày');
  expect(projectStateText(gb(), '2026-12-09')).toBe('Đóng hôm nay');
  expect(projectStateText(gb({closesOn: null}), '2026-12-09')).toBe('Đang mở');
  expect(projectStateText(gb(), '2026-12-10')).toBe('Đã đóng');
});

test('số ngày qua tháng và năm', () => {
  expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  expect(daysBetween('2026-12-08', '2026-12-08')).toBe(0);
});

test('xếp đang mở trước, gần đóng nhất lên đầu', () => {
  const list = [gb({closesOn: '2026-12-01'}), gb({kind: 'IC', opensOn: null, closesOn: null}), gb({closesOn: '2026-12-25'}), gb({opensOn: '2026-12-20', closesOn: '2027-01-20'}), gb()];
  expect(sortProjects(list, '2026-12-08').map(p => projectState(p, '2026-12-08'))).toEqual(['open', 'open', 'soon', 'ic', 'closed']);
  expect(sortProjects(list, '2026-12-08')[0]?.closesOn).toBe('2026-12-09');
});

test('phần thời gian đã qua của GB', () => {
  expect(projectProgress(gb(), '2026-11-01')).toBe(0);
  expect(projectProgress(gb(), '2026-11-24')).toBe(0.5);
  expect(projectProgress(gb(), '2026-12-09')).toBe(1);
  expect(projectProgress(gb(), '2026-12-10')).toBeNull();
  expect(projectProgress(gb({closesOn: null}), '2026-11-24')).toBeNull();
});

test('trong nhóm đã đóng, mục vừa đóng lên đầu', () => {
  const closed = ['2026-11-13', '2026-12-06', '2026-11-28'].map(closesOn => gb({opensOn: '2026-10-01', closesOn}));
  expect(sortProjects(closed, '2026-12-08').map(p => p.closesOn)).toEqual(['2026-12-06', '2026-11-28', '2026-11-13']);
});
