import {Button} from '@astryxdesign/core/Button';
import {FileInput} from '@astryxdesign/core/FileInput';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {Form, useNavigation, useSubmit} from 'react-router';
import {adminImageUrl} from '../../lib/image-url';
import {MAX_IMAGE_BYTES, MAX_PHOTOS} from '../../lib/upload-limits';

interface Photo { largeFile: string; smallFile: string; width: number; height: number; author: string | null }

/** Thêm, xếp, xoá ảnh và chọn ảnh bìa. Ảnh đầu tiên là ảnh bìa. */
export function PhotoManager({photos, subject}: {photos: Photo[]; subject: string}) {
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
                {i > 0 && <Button type="submit" size="sm" name="move" value="cover" label="Làm ảnh bìa" isDisabled={isBusy} />}
                {i > 0 && <Button type="submit" size="sm" variant="ghost" name="move" value="earlier" label="Lên trước" isDisabled={isBusy} />}
                {i < photos.length - 1 && <Button type="submit" size="sm" variant="ghost" name="move" value="later" label="Ra sau" isDisabled={isBusy} />}
                <Button type="submit" size="sm" variant="ghost" name="move" value="delete" label="Xoá" aria-label={`Xoá ảnh ${i + 1}`} isDisabled={isBusy} />
              </Form>
            </li>
          ))}
        </ol>
      )}
      <PhotoUpload key={photos.map(p => p.largeFile).join()} />
    </VStack>
  );
}

function PhotoUpload() {
  const submit = useSubmit();
  const navigation = useNavigation();
  const [files, setFiles] = useState<File[]>([]);
  const [author, setAuthor] = useState('');
  const isUploading = navigation.state !== 'idle' && navigation.formData?.get('intent') === 'upload';
  const upload = () => {
    const form = new FormData();
    form.set('intent', 'upload');
    form.set('author', author);
    for (const file of files) form.append('photos', file);
    void submit(form, {method: 'post', encType: 'multipart/form-data', preventScrollReset: true});
  };
  return (
    <VStack gap={3}>
      <FileInput label="Thêm ảnh" description={`Tối đa ${MAX_PHOTOS} ảnh JPG, PNG hoặc WebP mỗi lần, mỗi ảnh dưới 15 MB.`} placeholder="Chọn ảnh" width="100%"
        accept="image/jpeg,image/png,image/webp" isMultiple maxFiles={MAX_PHOTOS} maxSize={MAX_IMAGE_BYTES}
        value={files} onChange={next => setFiles(Array.isArray(next) ? next : next ? [next] : [])} />
      <TextInput label="Ảnh của ai" isOptional value={author} onChange={setAuthor} width="100%" autoComplete="off" />
      <Button label={isUploading ? 'Đang tải lên' : 'Tải ảnh lên'} onClick={upload} isDisabled={!files.length || navigation.state !== 'idle'} isLoading={isUploading} />
    </VStack>
  );
}
