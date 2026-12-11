import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {DateInput} from '@astryxdesign/core/DateInput';
import {Selector} from '@astryxdesign/core/Selector';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useState} from 'react';
import {FIELDS, type Field, type FieldName, inputText, valueText} from '../../lib/fields';
import {ColorwayField} from './colorway-field';

interface Props { name: FieldName; value: unknown; error?: string | undefined; label?: string }

/** Một ô sửa, chọn loại ô theo `FIELDS` và gửi giá trị qua form thường. */
export function AdminField({name, value, error, label}: Props) {
  const field: Field = FIELDS[name];
  const [text, setText] = useState(inputText(name, value));
  const [isOn, setIsOn] = useState(value === true);
  // Ngày gõ dở không thành giá trị; gửi nguyên chữ đó để server báo lỗi thay vì âm thầm giữ ngày cũ.
  const [badDate, setBadDate] = useState<string | null>(null);
  const common = {
    label: label ?? field.label, width: '100%',
    ...(field.description ? {description: field.description} : {}),
    ...(error ? {status: {type: 'error' as const, message: error}} : {}),
  };
  switch (field.input) {
    case 'flag': return <CheckboxInput label={common.label} htmlName={name} value={isOn} onChange={setIsOn} />;
    case 'choice': return <Selector {...common} htmlName={name} options={field.options!} {...(text ? {value: text} : {})} onChange={setText} placeholder="Chọn" />;
    case 'long': return <TextArea {...common} htmlName={name} value={text} onChange={setText} rows={field.rows ?? 4} />;
    case 'lines':
    case 'videos': return <TextArea {...common} htmlName={name} value={text} onChange={setText} rows={5} />;
    case 'date': return (
      <>
        <DateInput {...common} placeholder="ngày/tháng/năm" weekStartsOn={1} format={date => valueText(name, date)} hasClear={!!field.isOptional}
          value={(text || undefined) as never} onChange={date => setText(date ?? '')} onEntryErrorChange={problem => setBadDate(problem?.text ?? null)} />
        <input type="hidden" name={name} value={badDate ?? text} />
      </>
    );
    case 'colorway': return <ColorwayField name={name} label={common.label} description={field.description} value={value} error={error} />;
    case 'integer': return <TextInput {...common} htmlName={name} value={text} onChange={setText} inputMode="numeric" autoComplete="off" />;
    default: return <TextInput {...common} htmlName={name} value={text} onChange={setText} type={field.input === 'url' ? 'url' : 'text'} autoComplete="off" />;
  }
}
