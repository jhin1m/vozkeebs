import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {TextArea} from '@astryxdesign/core/TextArea';
import {VStack} from '@astryxdesign/core/VStack';
import {useState} from 'react';
import {FIELDS} from '../../lib/fields';
import {introHtml} from '../../lib/markdown';
import '../article.css';
import {openOutside} from './open-outside';

/** Bài giới thiệu, mở ra là bản đọc như trên web. Ô sửa chỉ hiện khi cần, và khi có lỗi ở ô này. */
export function IntroField({value, error}: {value: string; error: string | undefined}) {
  const [text, setText] = useState(value);
  const [mode, setMode] = useState('read');
  const [seenError, setSeenError] = useState(error);
  if (error !== seenError) {
    setSeenError(error);
    if (error) setMode('edit');
  }
  return (
    <VStack gap={3} align="stretch">
      <SegmentedControl label="Bài giới thiệu" value={mode} onChange={setMode} size="sm">
        <SegmentedControlItem value="read" label="Đọc bài giới thiệu" />
        <SegmentedControlItem value="edit" label="Sửa" />
      </SegmentedControl>
      {mode === 'read' ? (
        <>
          <input type="hidden" name="intro" value={text} />
          <article className="article-text admin-intro" onClickCapture={openOutside} dangerouslySetInnerHTML={{__html: introHtml(text)}} />
        </>
      ) : (
        <TextArea label={FIELDS.intro.label} description={FIELDS.intro.description} htmlName="intro" value={text} onChange={setText} rows={FIELDS.intro.rows} width="100%"
          {...(error ? {status: {type: 'error' as const, message: error}} : {})} />
      )}
    </VStack>
  );
}
