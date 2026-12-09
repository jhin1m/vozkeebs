import {Button} from '@astryxdesign/core/Button';
import {FileInput} from '@astryxdesign/core/FileInput';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {Form, useNavigation, useSubmit} from 'react-router';
import type {ActionResult} from '../../lib/admin-action';
import {adminImageUrl} from '../../lib/image-url';
import {MAX_IMAGE_BYTES, MAX_PHOTOS, MAX_UPLOAD_BYTES, megabytes} from '../../lib/upload-limits';

interface Photo { largeFile: string; smallFile: string; width: number; height: number; author: string | null }

/** Chỉ bài viết có: ảnh phải ghi nguồn, và chèn được vào nội dung. */
interface ForArticle { onInsert: (largeFile: string) => void; result: ActionResult | undefined }

/** Thêm, xếp, xoá ảnh và chọn ảnh bìa. Ảnh đầu tiên là ảnh bìa. */
export function PhotoManager({photos, subject, forArticle}: {photos: Photo[]; subject: string; forArticle?: ForArticle}) {
  const isBusy = useNavigation().state !== 'idle';
  return (
    <VStack gap={4}>
      <Heading level={2}>Ảnh</Heading>
      {!photos.length && <Text color="secondary">Chưa có ảnh.</Text>}
      {photos.length > 0 && (
        <ol className="admin-photos">
          {photos.map((photo, i) => (
            <li key={photo.largeFile}>
              <a href={adminImageUrl(photo.largeFile)} target="_blank" rel="noreferrer">
                <img src={adminImageUrl(photo.smallFile)} width={photo.width} height={photo.height} alt={`Ảnh ${i + 1} của ${subject}, mở bản lớn`} loading="lazy" />
              </a>
              <Text>{i === 0 ? 'Ảnh bìa' : `Ảnh ${i + 1}`}{photo.author && `, của ${photo.author}`}</Text>
              <Form method="post" preventScrollReset className="admin-photo-actions">
                <input type="hidden" name="intent" value="arrange" />
                <input type="hidden" name="file" value={photo.largeFile} />
                {forArticle && <Button size="sm" label="Chèn vào bài" aria-label={`Chèn ảnh ${i + 1} vào bài`} onClick={() => forArticle.onInsert(photo.largeFile)} />}
                {i > 0 && <Button type="submit" size="sm" name="move" value="cover" label="Làm ảnh bìa" isDisabled={isBusy} />}
                {i > 0 && <Button type="submit" size="sm" variant="ghost" name="move" value="earlier" label="Lên trước" isDisabled={isBusy} />}
                {i < photos.length - 1 && <Button type="submit" size="sm" variant="ghost" name="move" value="later" label="Ra sau" isDisabled={isBusy} />}
                <Button type="submit" size="sm" variant="ghost" name="move" value="delete" label="Xoá" aria-label={`Xoá ảnh ${i + 1}`} isDisabled={isBusy} />
              </Form>
            </li>
          ))}
        </ol>
      )}
      <PhotoUpload key={photos.map(p => p.largeFile).join()} {...(forArticle ? {forArticle} : {})} />
    </VStack>
  );
}

function PhotoUpload({forArticle}: {forArticle?: ForArticle}) {
  const submit = useSubmit();
  const navigation = useNavigation();
  const [files, setFiles] = useState<File[]>([]);
  const [author, setAuthor] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const errors = forArticle?.result?.intent === 'upload' ? forArticle.result.fields : {};
  const status = (name: string) => (errors[name] ? {status: {type: 'error' as const, message: errors[name]}} : {});
  const isUploading = navigation.state !== 'idle' && navigation.formData?.get('intent') === 'upload';
  const upload = () => {
    const form = new FormData();
    form.set('intent', 'upload');
    form.set('author', author);
    if (forArticle) form.set('sourceUrl', sourceUrl);
    for (const file of files) form.append('photos', file);
    void submit(form, {method: 'post', encType: 'multipart/form-data', preventScrollReset: true});
  };
  return (
    <VStack gap={3}>
      <FileInput label="Thêm ảnh" description={`Tối đa ${MAX_PHOTOS} ảnh JPG, PNG hoặc WebP mỗi lần, mỗi ảnh dưới ${megabytes(MAX_IMAGE_BYTES)} MB, cả lần dưới ${megabytes(MAX_UPLOAD_BYTES)} MB.`} placeholder="Chọn ảnh" width="100%"
        accept="image/jpeg,image/png,image/webp" isMultiple maxFiles={MAX_PHOTOS} maxSize={MAX_IMAGE_BYTES}
        value={files} onChange={next => setFiles(Array.isArray(next) ? next : next ? [next] : [])} />
      <TextInput label="Ảnh của ai" isOptional={!forArticle} value={author} onChange={setAuthor} width="100%" autoComplete="off" {...status('author')} />
      {forArticle && <TextInput label="Link nguồn ảnh" isOptional type="url" value={sourceUrl} onChange={setSourceUrl} width="100%" autoComplete="off" {...status('sourceUrl')} />}
      <Button label={isUploading ? 'Đang tải lên' : 'Tải ảnh lên'} onClick={upload} isDisabled={!files.length || navigation.state !== 'idle'} isLoading={isUploading} />
    </VStack>
  );
}
