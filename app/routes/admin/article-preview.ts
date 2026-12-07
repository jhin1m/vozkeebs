import {getDb} from '../../db/client';
import {readId} from '../../lib/admin-action';
import {previewArticle} from '../../lib/article-preview';
import {readForm} from '../../lib/upload';
import {UserError} from '../../lib/user-error';
import type {Route} from './+types/article-preview';

export const loader = () => new Response(null, {status: 405});

export const action = async ({request, params}: Route.ActionArgs) => {
  try {
    return Response.json(previewArticle(getDb(), readId(params.id), String((await readForm(request)).get('body') ?? '')));
  } catch (error) {
    if (error instanceof UserError) return new Response(null, {status: error.status});
    throw error;
  }
};
