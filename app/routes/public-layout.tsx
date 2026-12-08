import '../public.css';
import '../motion.css';
import {Outlet, useRouteLoaderData} from 'react-router';
import {Problem} from '../components/problem';
import {PublicFrame} from '../components/public-frame';
import type {Route} from './+types/public-layout';

export const loader = () => ({contactUrl: process.env.CONTACT_URL || null});
export const shouldRevalidate = () => false;

export default function PublicLayout({loaderData}: Route.ComponentProps) {
  return <PublicFrame contactUrl={loaderData.contactUrl}><Outlet /></PublicFrame>;
}

export function ErrorBoundary({error}: Route.ErrorBoundaryProps) {
  const data = useRouteLoaderData<typeof loader>('routes/public-layout');
  return <PublicFrame contactUrl={data?.contactUrl ?? null}><Problem error={error} /></PublicFrame>;
}
