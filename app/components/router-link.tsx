import type {ComponentProps} from 'react';
import {Link} from 'react-router';
import {SUBMIT_PATH} from '../lib/links';

/**
 * Cho link của Astryx chuyển trang qua React Router. Link ra ngoài vẫn là thẻ a thường.
 * Form gửi thì tải cả trang: bản tĩnh có thể cũ hơn app, và app tắt thì trình duyệt báo lỗi đúng ở trang đó.
 * Trang công khai chuyển cảnh theo app/motion.css, trang quản trị thì không.
 * Trang công khai tải trước dữ liệu khi rê chuột hoặc focus vào link: máy chủ ở xa, mỗi lần chuyển trang mất gần một giây.
 */
export function RouterLink({href, ...props}: ComponentProps<'a'>) {
  if (!href?.startsWith('/')) return <a href={href} {...props} />;
  const isSubmit = href.split('?')[0] === SUBMIT_PATH;
  const isPublic = !href.startsWith('/admin');
  return <Link to={href} reloadDocument={isSubmit} viewTransition={isPublic} prefetch={isPublic && !isSubmit ? 'intent' : 'none'} {...props} />;
}
