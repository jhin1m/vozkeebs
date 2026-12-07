import {listBoardSummaries} from '../db/boards';
import {getDb} from '../db/client';

export const loader = () => Response.json(listBoardSummaries(getDb()));
