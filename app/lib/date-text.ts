/** `2026-12-09` thành `9/12`. */
export const dayMonth = (date: string) => { const [, m, d] = date.split('-'); return `${Number(d)}/${Number(m)}`; };
/** `2026-12-09` thành `9/12/2026`. */
export const dayMonthYear = (date: string) => `${dayMonth(date)}/${date.slice(0, 4)}`;
