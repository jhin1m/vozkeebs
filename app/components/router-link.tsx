import type {ComponentProps} from 'react';
import {Link} from 'react-router';
import {SUBMIT_PATH} from '../lib/links';

/**
 * Cho link của Astryx chuyển trang qua React Router. Link ra ngoài vẫn là thẻ a thường.
 * Form gửi thì tải cả trang: bản tĩnh có thể cũ hơn app, và app tắt thì trình duyệt báo lỗi đúng ở trang đó.
 * Trang công khai chuyển cảnh theo app/motion.css, trang quản trị thì không.
 */
export function RouterLink({href, ...props}: ComponentProps<'a'>) {
  return href?.startsWith('/') ? <Link to={href} reloadDocument={href.split('?')[0] === SUBMIT_PATH} viewTransition={!href.startsWith('/admin')} {...props} /> : <a href={href} {...props} />;
}
