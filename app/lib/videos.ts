/** Video YouTube của một phím. Chỉ giữ mã video, để link, ảnh xem trước và khung phát luôn khớp nhau. */
export interface BoardVideo { id: string; title: string; channel: string }

export const VIDEO_ID = /^[\w-]{11}$/;
export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** Hai địa chỉ này phải có trong CSP của `Caddyfile`. */
export const videoThumbUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const videoEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&hl=vi`;

const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];
const videoId = (link: string) => {
  if (!URL.canParse(link)) return '';
  const url = new URL(link);
  const id = url.hostname === 'youtu.be' ? url.pathname.slice(1)
    : HOSTS.includes(url.hostname) ? url.searchParams.get('v') ?? /^\/shorts\/([^/]+)/.exec(url.pathname)?.[1] : null;
  return id && VIDEO_ID.test(id) ? id : '';
};

/** Đọc một dòng `link | tiêu đề | kênh`; tiêu đề được có dấu |. Phần không đọc được để trống, bước kiểm tra sẽ báo lỗi. */
export const readVideo = (line: string): BoardVideo => {
  const [link = '', ...rest] = line.split('|').map(part => part.trim());
  const channel = rest.length > 1 ? rest.pop()! : '';
  return {id: videoId(link), title: rest.join(' | '), channel};
};
export const videoText = ({id, title, channel}: BoardVideo) => `${videoUrl(id)} | ${title} | ${channel}`;
