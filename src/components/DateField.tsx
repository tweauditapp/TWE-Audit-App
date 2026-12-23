import { useRef } from 'react';
import { isoToDisplay, todayIsoDate } from '../lib/dates';

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
}

export function DateField({ label, value, onChange, disabled = false }: DateFieldProps) {
  const pickerRef = useRef<HTMLInputElement>(null);

  function openPicker() {
    if (disabled) return;
    const picker = pickerRef.current;
    if (!picker) return;
    if (typeof picker.showPicker === 'function') picker.showPicker();
    else picker.click();
  }

  return (
    <label className="grid gap-1 text-sm font-medium">
      {label}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onClick={openPicker}
            className="flex min-h-12 w-full items-center rounded-xl border border-line px-3 text-left font-normal disabled:bg-slate-bg"
          >
            {value ? isoToDisplay(value) : 'DD/MM/YYYY'}
          </button>
          <input
            ref={pickerRef}
            type="date"
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className="pointer-events-none absolute h-0 w-0 opacity-0"
            tabIndex={-1}
          />
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          className="min-h-12 rounded-xl border border-line px-3 text-sm font-semibold disabled:opacity-50"
        >
          Calendar
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(todayIsoDate())}
          className="min-h-12 rounded-xl border border-line px-3 text-sm font-semibold disabled:opacity-50"
        >
          Today
        </button>
      </div>
      <span className="text-xs font-normal text-muted">
        {value ? `Shown as ${isoToDisplay(value)}` : 'Choose a date. The report uses DD/MM/YYYY.'}
      </span>
    </label>
  );
}
