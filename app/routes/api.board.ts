import {findBoard} from '../db/boards';
import {getDb} from '../db/client';
import {toBoardDetails} from '../lib/board-details';
import type {Route} from './+types/api.board';

export const loader = ({params}: Route.LoaderArgs) => {
  const board = params.file.endsWith('.json') ? findBoard(getDb(), params.file.slice(0, -'.json'.length)) : null;
  return board ? Response.json(toBoardDetails(board)) : new Response('Không có phím này', {status: 404});
};
