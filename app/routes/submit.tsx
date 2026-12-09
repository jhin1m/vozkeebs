import {Button} from '@astryxdesign/core/Button';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {DateInput} from '@astryxdesign/core/DateInput';
import {FileInput} from '@astryxdesign/core/FileInput';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {type SearchableItem, Typeahead, TypeaheadItem} from '@astryxdesign/core/Typeahead';
import {type FormEvent, useMemo, useRef, useState} from 'react';
import {data, useFetcher, useSearchParams} from 'react-router';
import {KeyPicker} from '../components/key-picker';
import {Turnstile} from '../components/turnstile';
import {listBoardSummaries} from '../db/boards';
import {getDb} from '../db/client';
import {type BoardSummary, shortName} from '../lib/board-summary';
import {socketAddressContext} from '../lib/client-address';
import {dayMonthYear} from '../lib/date-text';
import {readExchangeRate} from '../lib/exchange-rate';
import {layoutLabel} from '../lib/layouts';
import {boardPath, SUBMIT_PATH, TURNSTILE_PARAM} from '../lib/links';
import {rangeText} from '../lib/price';
import {vietnamToday} from '../lib/project-state';
import {fold, searchBoards} from '../lib/search';
import {shrinkPhoto} from '../lib/shrink-photo';
import {admitSubmission, receiveSubmission, submissionKeys} from '../lib/submission';
import {assertRoom, skipForm, withForm} from '../lib/upload';
import {MAX_IMAGE_BYTES, MAX_PHOTOS, MAX_UPLOAD_BYTES, megabytes} from '../lib/upload-limits';
import {UserError} from '../lib/user-error';
import type {Route} from './+types/submit';

export const meta: Route.MetaFunction = () => [{title: 'Đóng góp ảnh hoặc giá | vozkeebs'}, {name: 'robots', content: 'noindex'}];
export const headers: Route.HeadersFunction = ({loaderHeaders}) => loaderHeaders;

export const loader = () => {
  const db = getDb();
  return data({siteKey: submissionKeys()?.siteKey ?? null, boards: listBoardSummaries(db), vndPerUsd: readExchangeRate(db)?.vndPerUsd ?? null},
    {headers: {'Cache-Control': 'private, no-store', 'X-Frame-Options': 'DENY'}});
};
export const shouldRevalidate = () => false;

const LIMITS = {images: MAX_PHOTOS};
interface Result { ok: boolean; message: string; fields: Record<string, string> }

export const action = async ({request, context}: Route.ActionArgs) => {
  const db = getDb();
  try {
    // Trước cả lúc tính lượt, để gặp lúc đông không mất một trong 10 lần gửi của ngày.
    assertRoom(request);
    await admitSubmission(db, request, context.get(socketAddressContext));
    await withForm(request, LIMITS, form => receiveSubmission(db, form));
    return data<Result>({ok: true, message: '', fields: {}});
  } catch (error) {
    if (!request.bodyUsed) void skipForm(request, LIMITS);
    if (!(error instanceof UserError)) throw error;
    return data<Result>({ok: false, message: error.message, fields: error.fields}, {status: error.status});
  }
};

/** Mất mạng hoặc app lỗi thì báo ngay trong form, để những gì đã điền không mất theo trang báo lỗi. */
export const clientAction = async ({serverAction}: Route.ClientActionArgs): Promise<Result> => {
  try {
    return await serverAction();
  } catch {
    return {ok: false, message: 'Chưa gửi được. Thử lại sau ít phút, nội dung bạn điền vẫn còn đây.', fields: {}};
  }
};

type Kind = 'photo' | 'price';
type Currency = 'USD' | 'VND';
interface Draft { item: SearchableItem | null; kind: Kind; photos: File[]; author: string; allowed: boolean; amount: string; currency: Currency; date: string; proof: string }

const number = new Intl.NumberFormat('vi-VN');
const toItem = (b: BoardSummary): SearchableItem => ({id: b.slug, label: `${shortName(b.name)}, ${layoutLabel[b.layout]}`});
/** Dòng cuối của danh sách gợi ý: gửi cho phím chưa có trên web, lấy đúng chữ người gửi gõ làm tên. Đường dẫn phím không bao giờ bắt đầu bằng `+`. */
const NEW_ID = '+';
const isNewItem = (item: SearchableItem | null) => item?.id === NEW_ID;
const toNewItem = (name: string): SearchableItem => ({id: NEW_ID, label: name});
const isWebLink = (text: string) => /^https?:$/.test(URL.parse(text)?.protocol ?? '');
/** Nhận cả `12000000`, `12.000.000` và `12,000,000`. */
const readAmount = (text: string) => {
  const plain = text.trim();
  const amount = /^\d+$|^\d{1,3}([., ]\d{3})+$/.test(plain) ? Number(plain.replace(/\D/g, '')) : 0;
  return amount > 0 ? amount : null;
};

const findProblems = ({item, kind, photos, author, allowed, amount, date, proof}: Draft, hasBadDate: boolean) => {
  const problems: Record<string, string> = {};
  if (!item) problems.board = 'Chọn một phím trong danh sách, hoặc gõ tên phím mới'; else if (isNewItem(item) && item.label.trim().length > 80) problems.board = 'Tên phím tối đa 80 ký tự';
  if (kind === 'photo') {
    if (!photos.length) problems.photos = 'Chọn ít nhất một ảnh';
    if (author.trim().length > 80) problems.author = 'Tối đa 80 ký tự';
    if (!allowed) problems.allowed = 'Cần xác nhận trước khi gửi';
  } else {
    if (readAmount(amount) === null) problems.amount = amount.trim() ? 'Chỉ ghi số, ví dụ 450 hoặc 12.000.000' : 'Điền số tiền';
    if (hasBadDate) problems.observedOn = 'Ngày chưa đúng'; else if (!date) problems.observedOn = 'Chọn ngày thấy giá này'; else if (date > vietnamToday()) problems.observedOn = 'Ngày này chưa tới';
    if (proof.trim() && !isWebLink(proof.trim())) problems.evidenceUrl = 'Link phải bắt đầu bằng http:// hoặc https://';
  }
  return problems;
};

const toFormData = ({item, kind, photos, author, allowed, amount, currency, date, proof}: Draft) => {
  const form = new FormData();
  if (isNewItem(item)) form.set('newBoard', item!.label.trim()); else form.set('board', item!.id);
  form.set('kind', kind);
  const fields = kind === 'photo' ? {author, ...(allowed ? {allowed: 'on'} : {})} : {amount: String(readAmount(amount)), currency, observedOn: date, evidenceUrl: proof.trim()};
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  if (kind === 'photo') for (const photo of photos) form.append('photos', photo);
  return form;
};

export default function SubmitPage({loaderData: {boards, siteKey, vndPerUsd}}: Route.ComponentProps) {
  const [params] = useSearchParams();
  const asked = boards.find(b => b.slug === params.get('phim'));
  const [start, setStart] = useState<{round: number; draft: Draft}>({
    round: 0,
    draft: {item: asked ? toItem(asked) : null, kind: asked?.cover ? 'price' : 'photo', photos: [], author: '', allowed: false, amount: '', currency: 'USD', date: '', proof: ''},
  });
  if (!siteKey) {
    return (
      <main><section className="send">
        <h1>Đang tạm ngừng nhận đóng góp</h1>
        <p>Các trang khác vẫn xem được như thường. Bạn quay lại sau nhé.</p>
        <div className="send-end"><Button label="Xem tất cả phím" variant="primary" href="/" /></div>
      </section></main>
    );
  }
  const again = (draft: Draft) => setStart(({round}) => ({round: round + 1, draft: {...draft, photos: [], allowed: false, amount: '', date: '', proof: ''}}));
  return <main><SubmitForm key={start.round} boards={boards} siteKey={siteKey} vndPerUsd={vndPerUsd} initial={start.draft} onAgain={again} /></main>;
}

function SubmitForm({boards, siteKey, vndPerUsd, initial, onAgain}: {
  boards: BoardSummary[]; siteKey: string; vndPerUsd: number | null; initial: Draft; onAgain: (draft: Draft) => void;
}) {
  const fetcher = useFetcher<typeof clientAction>();
  const [draft, setDraft] = useState(initial);
  const [hasBadDate, setHasBadDate] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  /** Lỗi server trả về chỉ đúng với nội dung lúc gửi. */
  const [isEdited, setIsEdited] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);
  /** Ảnh đã thu nhỏ mà cộng lại vẫn quá giới hạn của một lần gửi. */
  const [isTooHeavy, setIsTooHeavy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const source = useMemo(() => {
    const names = new Set(boards.flatMap(b => [fold(b.name), fold(shortName(b.name))]));
    return {
      search: (query: string) => {
        const name = query.trim().replace(/\s+/g, ' ');
        const found = searchBoards(boards, query).map(toItem);
        return name.length >= 2 && !names.has(fold(name)) ? [...found, toNewItem(name)] : found;
      },
      bootstrap: () => boards.slice(0, 10).map(toItem),
    };
  }, [boards]);

  const {item, kind, photos, author, allowed, amount, currency, date, proof} = draft;
  const board = boards.find(b => b.slug === item?.id);
  const isBusy = fetcher.state !== 'idle' || isPreparing;
  const result = isBusy ? undefined : fetcher.data;
  const change = (patch: Partial<Draft>) => { setDraft(current => ({...current, ...patch})); setIsEdited(true); setIsTooHeavy(false); };
  const problems: Record<string, string> = {
    ...(isEdited ? {} : result?.fields),
    ...(hasTried ? findProblems(draft, hasBadDate) : {}),
    ...(isTooHeavy ? {photos: `Các ảnh cộng lại vẫn quá ${megabytes(MAX_UPLOAD_BYTES)} MB. Bớt vài ảnh rồi gửi phần còn lại ở lần sau nhé.`} : {}),
  };
  const statusOf = (name: string) => (problems[name] ? {status: {type: 'error' as const, message: problems[name]}} : {});

  const focusProblem = () => requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus());
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setHasTried(true);
    if (Object.keys(findProblems(draft, hasBadDate)).length) {
      focusProblem();
      return;
    }
    if (!token) return;
    let sent = draft;
    if (kind === 'photo') {
      setIsPreparing(true);
      const small: File[] = [];
      // Từng ảnh một, để điện thoại không phải giữ nhiều ảnh đã giải mã cùng lúc.
      for (const photo of photos) small.push(await shrinkPhoto(photo));
      setIsPreparing(false);
      if (small.reduce((total, photo) => total + photo.size, 0) > MAX_UPLOAD_BYTES) {
        setIsTooHeavy(true);
        focusProblem();
        return;
      }
      sent = {...draft, photos: small};
    }
    void fetcher.submit(toFormData(sent), {method: 'post', encType: 'multipart/form-data', action: `${SUBMIT_PATH}?${new URLSearchParams({[TURNSTILE_PARAM]: token})}`});
    setIsEdited(false);
    setToken(null);
    setAttempt(n => n + 1);
  };

  if (result?.ok) {
    return (
      <section className="send" role="status">
        <h1>{kind === 'photo' ? 'Đã nhận ảnh, cảm ơn bạn!' : 'Đã nhận giá, cảm ơn bạn!'}</h1>
        <p>{kind === 'photo'
          ? 'Admin xem qua xong là ảnh lên trang của phím. Ảnh chưa được duyệt sau 60 ngày thì tự xoá.'
          : 'Admin xem qua xong là giá lên trang của phím.'} Có thêm ảnh hay giá nào khác thì cứ gửi tiếp nhé.</p>
        <div className="send-end">
          <Button label="Gửi thêm" variant="primary" onClick={() => onAgain(draft)} />
          {board && <Button label={`Về trang ${shortName(board.name)}`} href={boardPath(board.slug)} />}
        </div>
      </section>
    );
  }

  const usd = currency === 'VND' && vndPerUsd ? Math.round((readAmount(amount) ?? 0) / vndPerUsd) : 0;
  const amountHint = [board?.market && `Giá chợ đang ghi: ${rangeText(board.market)}.`, usd > 0 && `Bạn đang báo khoảng ${rangeText([usd, usd])}.`].filter(Boolean).join(' ');
  return (
    <section className="send">
      <h1>Đóng góp ảnh hoặc giá</h1>
      <p>vozkeebs lớn lên nhờ anh em cùng góp: một tấm ảnh phím bạn đang dùng hay mức giá bạn vừa thấy trên chợ đều giúp người sau rất nhiều. Không cần tài khoản, điền vài ô là xong, admin xem qua rồi đăng lên web.</p>
      <noscript><p className="send-error">Form này cần bật JavaScript để chống spam.</p></noscript>
      <form ref={form} onSubmit={event => void submit(event)} noValidate>
        <FormLayout>
          <Typeahead label="Phím" placeholder="Gõ tên phím hoặc maker" description="Phím chưa có trên web thì gõ đủ tên rồi chọn dòng Phím mới." searchSource={source} value={item}
            onChange={next => change({item: next})} debounceMs={0} emptySearchText="Không có phím nào khớp"
            renderItem={option => (isNewItem(option) ? <TypeaheadItem item={option} description="Phím mới, chưa có trên web" /> : <TypeaheadItem item={option} />)} {...statusOf('board')} />
          <KeyPicker label="Bạn muốn gửi gì" value={kind} onChange={next => { change({kind: next}); setHasTried(false); }} options={[{id: 'photo', label: 'Ảnh'}, {id: 'price', label: 'Giá chợ'}]} />
          {kind === 'photo' ? <>
            <FileInput label="Ảnh" description={`Tối đa ${MAX_PHOTOS} ảnh JPG, PNG hoặc WebP, mỗi ảnh dưới ${megabytes(MAX_IMAGE_BYTES)} MB.`} mode="dropzone" placeholder="Chọn ảnh hoặc kéo vào đây"
              isMultiple maxFiles={MAX_PHOTOS} maxSize={MAX_IMAGE_BYTES} accept="image/jpeg,image/png,image/webp" value={photos} onChange={next => change({photos: [next ?? []].flat()})} {...statusOf('photos')} />
            <TextInput label="Credit" isOptional description="Tên hoặc nick hiện cạnh ảnh trên web. Bỏ trống cũng được." value={author} onChange={next => change({author: next})} {...statusOf('author')} />
            <CheckboxInput label="Ảnh do tôi chụp, hoặc người chụp đã đồng ý cho dùng" value={allowed} onChange={next => change({allowed: next})} {...statusOf('allowed')} />
          </> : <>
            <div className="send-amount">
              <TextInput label="Số tiền" {...(amountHint ? {description: amountHint} : {})} value={amount} onChange={next => change({amount: next})} inputMode="numeric" autoComplete="off" {...statusOf('amount')} />
              {vndPerUsd
                ? <KeyPicker label="Đơn vị tiền" value={currency} onChange={next => change({currency: next})} options={[{id: 'USD', label: 'USD'}, {id: 'VND', label: 'VND'}]} />
                : <p className="send-unit">USD</p>}
              <p className="send-note">{vndPerUsd ? `Giá VND được đổi sang USD theo tỷ giá ${number.format(vndPerUsd)}.` : 'Web chưa có tỷ giá nên chỉ nhận giá bằng USD, chưa nhận VND.'}</p>
              {problems.currency && <p className="send-error" role="alert">{problems.currency}</p>}
            </div>
            <DateInput label="Ngày thấy giá này" placeholder="ngày/tháng/năm" weekStartsOn={1} format={dayMonthYear} value={(date || undefined) as never} onChange={next => change({date: next ?? ''})}
              onEntryErrorChange={problem => setHasBadDate(!!problem)} {...statusOf('observedOn')} />
            <TextInput label="Link bằng chứng" isOptional type="url" description="Bài bán trên voz, mechmarket hay nhóm Facebook. Có link thì dễ duyệt hơn." placeholder="https://" value={proof} onChange={next => change({proof: next})} {...statusOf('evidenceUrl')} />
          </>}
          <Turnstile key={attempt} siteKey={siteKey} onToken={setToken} />
          {result && !result.ok && !isEdited && <p className="send-error" role="alert">{result.message}</p>}
          <div className="send-end">
            <Button type="submit" variant="primary" size="lg" label="Gửi đóng góp" isLoading={isBusy} />
            {isPreparing && <p role="status">Đang thu nhỏ ảnh để gửi cho nhanh…</p>}
            {hasTried && !token && !isBusy && !Object.keys(problems).length && <p role="status">Đang kiểm tra chống spam, xong thì bấm gửi lại.</p>}
          </div>
        </FormLayout>
      </form>
    </section>
  );
}
