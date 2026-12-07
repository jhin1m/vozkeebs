import {useEffect, useRef, useState} from 'react';
import {type ShouldRevalidateFunction, useLocation, useNavigate, useNavigation, useNavigationType} from 'react-router';
import {useHydrated} from './use-hydrated.ts';

/** Bộ lọc chạy hết ở trình duyệt, nên đổi `?...` không cần tải lại dữ liệu trang. */
export const keepDataOnFilter: ShouldRevalidateFunction = ({currentUrl, nextUrl, defaultShouldRevalidate}) =>
  currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;

const TYPING_DELAY = 250;

/**
 * Bộ lọc ghi trong URL. HTML tĩnh không biết phần `?...`, nên lần vẽ đầu dùng bộ lọc trống rồi mới đọc URL.
 * `choose` thêm một bước cho nút Back; `type` dành cho ô chữ, ghi đè bước hiện tại sau khi ngừng gõ.
 * Giá trị hiện trên màn hình giữ trong state, vì ô nhập lấy thẳng từ URL sẽ làm hỏng bộ gõ tiếng Việt.
 */
export const useUrlFilters = <T extends object>(read: (params: URLSearchParams) => T, write: (filters: T) => URLSearchParams) => {
  const isHydrated = useHydrated();
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const [filters, setFilters] = useState(() => read(new URLSearchParams(isHydrated ? location.search : '')));
  const latest = useRef(filters);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isLeaving = useRef(false);

  useEffect(() => { isLeaving.current = navigation.state !== 'idle'; }, [navigation.state]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    // Chỉ `type` dùng REPLACE, và khi đó state đã mới hơn URL.
    if (navigationType === 'REPLACE') return;
    clearTimeout(timer.current);
    latest.current = read(new URLSearchParams(location.search));
    setFilters(latest.current);
  }, [location.key]);

  const save = (replace: boolean) => {
    clearTimeout(timer.current);
    void navigate({search: write(latest.current).toString()}, {replace, preventScrollReset: true});
  };
  const apply = (patch: Partial<T>) => {
    latest.current = {...latest.current, ...patch};
    setFilters(latest.current);
  };
  return {
    filters,
    choose: (patch: Partial<T>) => { apply(patch); save(false); },
    type: (patch: Partial<T>) => {
      apply(patch);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { if (!isLeaving.current) save(true); }, TYPING_DELAY);
    },
    latest,
  };
};
