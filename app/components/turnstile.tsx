import {useEffect, useRef, useState} from 'react';

interface TurnstileApi {
  render: (target: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
}

let api: Promise<TurnstileApi> | undefined;
/** Chỉ tải script của Cloudflare ở trang có form. */
const loadApi = () => api ??= new Promise((resolve, reject) => {
  const script = document.createElement('script');
  const fail = () => { api = undefined; script.remove(); reject(new Error('Không tải được Turnstile')); };
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.onload = () => {
    const {turnstile} = window as {turnstile?: TurnstileApi};
    if (turnstile) resolve(turnstile); else fail();
  };
  script.onerror = fail;
  document.head.append(script);
});

/** Ô chống spam của Cloudflare. Mỗi token chỉ dùng một lần: gửi xong thì truyền `key` mới để lấy token khác. */
export function Turnstile({siteKey, onToken}: {siteKey: string; onToken: (token: string | null) => void}) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onToken);
  report.current = onToken;
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    let remove: (() => void) | undefined;
    let isGone = false;
    const lost = (failed: boolean) => { report.current(null); setHasFailed(failed); };
    loadApi().then(turnstile => {
      if (isGone || !box.current) return;
      const id = turnstile.render(box.current, {
        sitekey: siteKey, language: 'vi', theme: 'light', size: 'flexible', 'response-field': false,
        callback: (token: string) => { setHasFailed(false); report.current(token); },
        'expired-callback': () => lost(false), 'timeout-callback': () => lost(false), 'error-callback': () => lost(true),
      });
      remove = () => turnstile.remove(id);
    }).catch(() => { if (!isGone) lost(true); });
    return () => { isGone = true; remove?.(); };
  }, [siteKey]);
  return (
    <div className="send-check">
      <div ref={box} />
      {hasFailed && <p className="send-error" role="alert">Không chạy được phần kiểm tra chống spam. Kiểm tra mạng, tắt tiện ích chặn quảng cáo cho trang này rồi tải lại trang.</p>}
    </div>
  );
}
