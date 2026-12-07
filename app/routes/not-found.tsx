import {data} from 'react-router';
import {NotFound} from '../components/problem';
import {NOT_FOUND_PATH} from '../lib/links';
import type {Route} from './+types/not-found';

export const meta: Route.MetaFunction = () => [{title: 'Không có trang này | vozkeebs'}, {name: 'robots', content: 'noindex'}];

export const loader = ({request}: Route.LoaderArgs) => {
  if (new URL(request.url).pathname !== NOT_FOUND_PATH) throw data(null, {status: 404});
  return null;
};

export default NotFound;
