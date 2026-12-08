export interface KeyOption<T extends string> { id: T; label: string; count?: number; className?: string | undefined }

/** Nút chọn một, dáng keycap. */
export function KeyPicker<T extends string>({label, options, value, onChange}: {
  label: string; options: KeyOption<T>[]; value: T; onChange: (value: T) => void;
}) {
  return (
    <div className="pick" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" className={o.className} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>
          {o.label}{o.count !== undefined && <> <small>{o.count}</small></>}
        </button>
      ))}
    </div>
  );
}
