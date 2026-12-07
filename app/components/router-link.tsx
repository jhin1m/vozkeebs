import type {ComponentProps} from 'react';
import {Link} from 'react-router';

/** Cho link của Astryx chuyển trang qua React Router. Link ra ngoài vẫn là thẻ a thường. */
export function RouterLink({href, ...props}: ComponentProps<'a'>) {
  return href?.startsWith('/') ? <Link to={href} {...props} /> : <a href={href} {...props} />;
}
