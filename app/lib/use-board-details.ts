import {useEffect, useState} from 'react';
import type {BoardDetails} from './board-details.ts';
import {boardJsonPath} from './links.ts';

/**
 * Phần còn lại của phím đang xem nhanh. Không dùng `useFetcher` của React Router:
 * ở đó mất mạng là cả trang bị thay bằng trang báo lỗi.
 */
export const useBoardDetails = (slug: string | null) => {
  const [details, setDetails] = useState<BoardDetails | null>(null);
  const [failedSlug, setFailedSlug] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!slug) return;
    const request = new AbortController();
    setFailedSlug(null);
    void (async () => {
      try {
        const response = await fetch(boardJsonPath(slug), {cache: 'no-cache', signal: request.signal});
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const loaded = await response.json() as BoardDetails;
        if (!request.signal.aborted) setDetails(loaded);
      } catch {
        if (!request.signal.aborted) setFailedSlug(slug);
      }
    })();
    return () => request.abort();
  }, [slug, attempt]);
  const current = details?.slug === slug ? details : null;
  return {details: current, hasFailed: !current && slug !== null && failedSlug === slug, retry: () => setAttempt(n => n + 1)};
};
