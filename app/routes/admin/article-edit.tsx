import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {HStack} from '@astryxdesign/core/HStack';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {eq} from 'drizzle-orm';
import {type MouseEvent, useEffect, useRef, useState} from 'react';
import {data, Form, useBeforeUnload, useBlocker, useNavigation} from 'react-router';
import {ActionNotice} from '../../components/admin/action-notice';
import {PhotoManager} from '../../components/admin/photo-manager';
import {ArticleView} from '../../components/article';
import {getDb} from '../../db/client';
import {articles} from '../../db/schema';
import {adminContext} from '../../lib/access';
import {type ActionResult, readId, runAction} from '../../lib/admin-action';
import {saveArticle, unpublishArticle} from '../../lib/article-edit';
import {type ArticlePreview, previewArticle} from '../../lib/article-preview';
import {ARTICLE_FIELDS, type ArticleText, textVersion} from '../../lib/article-rules';
import {dayMonthYear} from '../../lib/date-text';
import {imagesOf} from '../../lib/edit';
import {editPhotos} from '../../lib/entity-action';
import {readFields} from '../../lib/fields';
import {adminImageUrl, imageUrl} from '../../lib/image-url';
import {articlePath} from '../../lib/links';
import {vietnamToday} from '../../lib/project-state';
import {MAX_PHOTOS} from '../../lib/upload-limits';
import type {Route} from './+types/article-edit';

export const loader = ({params}: Route.LoaderArgs) => {
  const db = getDb();
  const article = db.select().from(articles).where(eq(articles.id, readId(params.id))).get();
  if (!article) throw data(null, {status: 404});
  const {id, slug, title, summary, author, body, status, publishedAt} = article;
  return {
    id, status, isSlugFixed: publishedAt !== null, version: textVersion(article),
    text: {title, slug, summary, author, body} satisfies ArticleText,
    date: publishedAt && dayMonthYear(vietnamToday(new Date(publishedAt))),
    photos: imagesOf(db, 'article', id), preview: previewArticle(db, id, body),
  };
};

export const action = ({request, params, context}: Route.ActionArgs) => runAction(request, (form, intent) => {
  const db = getDb();
  const id = readId(params.id);
  const actor = context.get(adminContext).email;
  if (intent === 'unpublish') return unpublishArticle(db, id, actor) ? 'Đã gỡ bài khỏi web, bài về lại trạng thái nháp.' : 'Bài này đang là nháp.';
  if (intent !== 'save' && intent !== 'publish') return editPhotos(db, 'article', id, form, actor);
  const isPublishing = intent === 'publish';
  const isChanged = saveArticle(db, id, readFields(form, ARTICLE_FIELDS), {version: String(form.get('version')), actor, isPublishing});
  return isChanged ? (isPublishing ? 'Đã đăng bài.' : 'Đã lưu.') : 'Không có gì thay đổi.';
}, {images: MAX_PHOTOS});

/** Mất mạng hoặc hết phiên đăng nhập thì báo tại chỗ, vì trang lỗi sẽ xoá mất phần đang viết. */
export const clientAction = async ({serverAction}: Route.ClientActionArgs) => {
  try {
    return await serverAction();
  } catch {
    return data<ActionResult>({ok: false, message: 'Chưa lưu được, phần bạn viết vẫn còn ở đây. Kiểm tra mạng, hoặc mở /admin ở tab khác để đăng nhập lại rồi lưu lần nữa.', fields: {}, intent: '', id: ''}, {status: 503});
  }
};

const isSame = (a: ArticleText, b: ArticleText) => (Object.keys(a) as (keyof ArticleText)[]).every(name => a[name].trim() === b[name].trim());

/** Gửi nội dung đang viết lên server để dựng lại sau mỗi lần ngừng gõ. Lỗi thì giữ bản xem trước cũ. */
const usePreview = (id: number, body: string, initial: ArticlePreview, photos: string) => {
  const [preview, setPreview] = useState(initial);
  const [isStale, setIsStale] = useState(false);
  const isFirst = useRef(true);
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/admin/bai-viet/${id}/xem-truoc`, {method: 'POST', body: new URLSearchParams({body}), signal: abort.signal});
        if (!response.ok) throw new Error(String(response.status));
        setPreview(await response.json() as ArticlePreview);
        setIsStale(false);
      } catch {
        if (!abort.signal.aborted) setIsStale(true);
      }
    }, 400);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [id, body, photos]);
  return {preview, isStale};
};

/** Link trong bản xem trước mở tab mới, để không rời trang đang viết dở. */
const openOutside = (event: MouseEvent) => {
  const link = (event.target as Element).closest('a');
  if (!link || link.target === '_blank' || link.getAttribute('href')?.startsWith('#')) return;
  event.preventDefault();
  event.stopPropagation();
  window.open(link.href, '_blank', 'noopener');
};

export default function ArticleEdit({loaderData, actionData}: Route.ComponentProps) {
  return <Editor key={loaderData.id} article={loaderData} result={actionData} />;
}

function Editor({article, result}: {article: Route.ComponentProps['loaderData']; result: ActionResult | undefined}) {
  const navigation = useNavigation();
  const isBusy = navigation.state !== 'idle';
  const [text, setText] = useState<ArticleText>(article.text);
  const [version, setVersion] = useState(article.version);
  const [seenResult, setSeenResult] = useState(result);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const {preview, isStale} = usePreview(article.id, text.body, article.preview, article.photos.map(p => p.largeFile).join());

  // Chỉ nhận mốc mới sau khi chính form này lưu xong. Nhận cả lúc tải ảnh thì sẽ đè lên bản người khác vừa sửa.
  if (!isBusy && result !== seenResult) {
    setSeenResult(result);
    if (result?.ok && (result.intent === 'save' || result.intent === 'publish')) setVersion(article.version);
  }

  const isDirty = !isSame(text, article.text);
  useBeforeUnload(event => { if (isDirty) event.preventDefault(); });
  const blocker = useBlocker(({currentLocation, nextLocation}) =>
    isDirty && currentLocation.pathname !== nextLocation.pathname && !window.confirm('Phần vừa viết chưa được lưu. Rời trang này?'));
  useEffect(() => { if (blocker.state === 'blocked') blocker.reset(); }, [blocker]);

  const errors = result && ['save', 'publish'].includes(result.intent) ? result.fields : {};
  const field = (name: keyof ArticleText, label: string) => ({
    label, htmlName: name, width: '100%', value: text[name], onChange: (value: string) => setText(current => ({...current, [name]: value})),
    ...(errors[name] ? {status: {type: 'error' as const, message: errors[name]}} : {}),
  });

  const insertPhoto = (file: string) => {
    const at = bodyRef.current?.selectionEnd ?? text.body.length;
    const before = `${text.body.slice(0, at).trimEnd()}\n\n![`.trimStart();
    setText(current => ({...current, body: `${before}](${imageUrl(file)})\n\n${current.body.slice(at).trimStart()}`}));
    // Đặt con trỏ vào chỗ viết mô tả ảnh, sau khi ô đã nhận nội dung mới.
    requestAnimationFrame(() => { bodyRef.current?.focus(); bodyRef.current?.setSelectionRange(before.length, before.length); });
  };

  const isPublished = article.status === 'published';
  const submitButton = (intent: string, label: string, variant?: 'primary') => (
    <Button type="submit" name="intent" value={intent} label={label} {...(variant ? {variant} : {})} isDisabled={isBusy} isLoading={navigation.formData?.get('intent') === intent} />
  );
  return (
    <VStack gap={5}>
      <ActionNotice result={result} />
      <VStack gap={2}>
        <Link href="/admin/bai-viet">Tất cả bài viết</Link>
        <Heading level={1}>{article.text.title}</Heading>
        <HStack gap={4} wrap="wrap">
          {isPublished ? <Link href={articlePath(article.text.slug)} target="_blank">Xem trên web</Link> : <Text color="secondary">Nháp, người xem chưa thấy</Text>}
          <Link href={`/admin/nhat-ky?loai=article&id=${article.id}`}>Nhật ký của bài này</Link>
        </HStack>
      </VStack>
      <section className="admin-article">
        <Form method="post" preventScrollReset>
          <input type="hidden" name="version" value={version} />
          <VStack gap={4}>
            <TextInput {...field('title', 'Tiêu đề')} autoComplete="off" />
            <TextInput {...field('slug', 'Đường dẫn')} autoComplete="off" isReadOnly={article.isSlugFixed}
              description={article.isSlugFixed ? 'Bài đã từng đăng nên đường dẫn giữ nguyên.' : `Bài sẽ nằm ở ${articlePath(text.slug)}`} />
            <TextInput {...field('author', 'Người viết')} autoComplete="off" />
            <TextArea {...field('summary', 'Tóm tắt')} rows={3} description="Hiện ở danh sách bài và khi dán link. Cần có trước khi đăng." />
            <TextArea {...field('body', 'Nội dung')} ref={bodyRef} rows={24}
              description="Viết bằng Markdown: ## là đề mục, [chữ](https://...) là link. Muốn chèn thẻ phím, viết [[60-unikorn]] trên một dòng riêng, với phần sau /phim/ trong link của phím đó." />
            <HStack gap={3} wrap="wrap">
              {submitButton('save', isPublished ? 'Lưu' : 'Lưu nháp', 'primary')}
              {isPublished ? submitButton('unpublish', 'Gỡ khỏi web') : submitButton('publish', 'Lưu và đăng')}
            </HStack>
          </VStack>
        </Form>
        <section className="admin-article-preview" aria-label="Xem trước">
          <VStack gap={4}>
            <Heading level={2}>Xem trước</Heading>
            {isStale && <Banner status="warning" title="Bản xem trước chưa cập nhật được. Phần bạn viết vẫn còn." />}
            {preview.problems.length > 0 && <Banner status="error" title="Cần sửa trước khi lưu" description={preview.problems.join(' ')} />}
            {preview.hidden.length > 0 && <Banner status="warning" title={`Đang ẩn khỏi web: ${preview.hidden.join(', ')}. Người xem không thấy thẻ này.`} />}
          </VStack>
          <div onClickCapture={openOutside}>
            <ArticleView heading="h2" photoUrl={adminImageUrl} article={{...text, date: article.date, photos: article.photos, blocks: preview.blocks, toc: preview.toc}} />
          </div>
        </section>
        <section className="admin-article-photos">
          <PhotoManager photos={article.photos} subject={article.text.title} forArticle={{onInsert: insertPhoto, result}} />
        </section>
      </section>
    </VStack>
  );
}
