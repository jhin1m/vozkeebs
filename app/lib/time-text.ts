const time = new Intl.DateTimeFormat('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'});
/** Thời điểm ISO thành "10:32 08/12/2026" theo giờ Việt Nam, giống nhau ở server và trình duyệt. */
export const timeText = (iso: string) => {
  const part = Object.fromEntries(time.formatToParts(new Date(iso)).map(p => [p.type, p.value]));
  return `${part.hour}:${part.minute} ${part.day}/${part.month}/${part.year}`;
};
