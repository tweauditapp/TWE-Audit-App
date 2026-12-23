import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isoToDisplay, todayIsoDate } from '../lib/dates';
import { hapticLight } from '../utils/haptics';

interface DateFieldProps {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  disabled?: boolean;
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIso(iso: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
}

function toIso(y: number, m: number, d: number): string {
  return y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

export function DateField({ label, value, onChange, disabled = false }: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const initial = parseIso(value) ?? parseIso(todayIsoDate())!;
  const [viewYear, setViewYear] = useState(initial.y);
  const [viewMonth, setViewMonth] = useState(initial.m);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const parsed = parseIso(value) ?? parseIso(todayIsoDate())!;
    setViewYear(parsed.y);
    setViewMonth(parsed.m);
    const onPointer = (event: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
    // Only reset the visible month when the popover opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const offset = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: Array<number | null> = [];
    for (let i = 0; i < offset; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  const today = todayIsoDate();
  const selected = parseIso(value);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function toggle() {
    if (disabled) return;
    hapticLight();
    setOpen((current) => !current);
  }

  const years = useMemo(() => {
    const base = new Date().getFullYear();
    const set = new Set<number>();
    for (let y = base - 6; y <= base + 3; y += 1) set.add(y);
    set.add(viewYear);
    return [...set].sort((a, b) => a - b);
  }, [viewYear]);

  return (
    <div className="grid min-w-0 gap-1 text-sm font-medium">
      <span id={popoverId + '-label'}>{label}</span>
      <div ref={wrapRef} className="relative min-w-0">
        <div className="flex min-w-0 items-stretch gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={toggle}
            aria-labelledby={popoverId + '-label'}
            aria-haspopup="dialog"
            aria-expanded={open}
            className="flex min-h-11 min-w-0 flex-1 items-center rounded-xl border border-line bg-white px-3 text-left font-normal disabled:bg-slate-bg"
          >
            <span className={value ? 'truncate' : 'truncate text-muted'}>{value ? isoToDisplay(value) : 'DD/MM/YYYY'}</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={toggle}
            aria-label={'Open calendar for ' + label}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={popoverId}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-line bg-white px-2.5 text-sm font-semibold disabled:opacity-50"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" />
            </svg>
            <span className="hidden xs:inline sm:inline">Calendar</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              hapticLight();
              onChange(todayIsoDate());
              setOpen(false);
            }}
            className="min-h-11 shrink-0 rounded-xl border border-line bg-white px-3 text-sm font-semibold disabled:opacity-50"
          >
            Today
          </button>
        </div>

        {open ? (
          <div
            id={popoverId}
            role="dialog"
            aria-label={'Choose ' + label}
            className="absolute left-0 z-40 mt-2 w-[min(20rem,calc(100vw-2.5rem))] max-w-full rounded-2xl border border-line bg-white p-3 font-normal shadow-xl"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-lg"
              >
                ‹
              </button>
              <select
                value={viewMonth}
                onChange={(event) => setViewMonth(Number(event.target.value))}
                aria-label="Month"
                className="min-h-10 min-w-0 flex-1 rounded-lg border border-line px-2 text-sm"
              >
                {MONTHS.map((month, index) => (
                  <option key={month} value={index}>
                    {month}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(event) => setViewYear(Number(event.target.value))}
                aria-label="Year"
                className="min-h-10 w-[5.5rem] shrink-0 rounded-lg border border-line px-2 text-sm"
                style={{ width: '5.5rem' }}
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line text-lg"
              >
                ›
              </button>
            </div>

            <div className="mt-2 grid grid-cols-7 gap-0.5 text-center text-[11px] font-semibold text-muted">
              {WEEKDAYS.map((day) => (
                <span key={day} className="py-1">
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {cells.map((day, index) => {
                if (day === null) return <span key={'blank-' + index} className="h-10" />;
                const iso = toIso(viewYear, viewMonth, day);
                const isSelected =
                  selected !== null && selected.y === viewYear && selected.m === viewMonth && selected.d === day;
                const isToday = iso === today;
                return (
                  <button
                    key={iso}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={isoToDisplay(iso)}
                    onClick={() => {
                      hapticLight();
                      onChange(iso);
                      setOpen(false);
                    }}
                    className={
                      'flex h-10 items-center justify-center rounded-lg text-sm ' +
                      (isSelected
                        ? 'bg-teal font-bold text-white'
                        : isToday
                          ? 'bg-teal/10 font-semibold text-teal-dark ring-1 ring-teal/40'
                          : 'text-ink hover:bg-slate-bg')
                    }
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onChange(todayIsoDate());
                  setOpen(false);
                }}
                className="min-h-9 rounded-lg px-2 text-sm font-semibold text-teal"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="min-h-9 rounded-lg px-2 text-sm font-semibold text-muted"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <span className="text-xs font-normal text-muted">
        {value ? 'Shown as ' + isoToDisplay(value) : 'Choose a date. The report uses DD/MM/YYYY.'}
      </span>
    </div>
  );
}
