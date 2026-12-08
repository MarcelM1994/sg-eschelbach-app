interface Option<T extends string> { value: T; label: string }

export function Segmented<T extends string>({
  options, value, onChange, ariaLabel,
}: { options: Option<T>[]; value: T; onChange: (v: T) => void; ariaLabel: string }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="flex w-full rounded-xl bg-slate-200/70 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium transition ${
            value === o.value ? 'bg-white text-club-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
