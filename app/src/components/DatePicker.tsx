import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface DatePickerProps {
  value: string; // YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  clearable?: boolean;
  size?: 'md' | 'sm';
  hasError?: boolean;
  align?: 'left' | 'right';
  className?: string;
  ariaLabel?: string;
}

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

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIso(iso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatReadable(iso: string): string {
  const dt = parseIso(iso);
  if (!dt) return '';
  return `${String(dt.getDate()).padStart(2, '0')} ${MONTHS_SHORT[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function DatePicker({
  value,
  onChange,
  minDate,
  maxDate,
  placeholder = 'Select date',
  clearable = false,
  size = 'md',
  hasError = false,
  align = 'left',
  className = '',
  ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const todayIso = useMemo(() => toIso(new Date()), []);
  const initialDate = parseIso(value) || new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const dt = parseIso(value);
    if (dt) {
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, iso: toIso(new Date(viewYear, viewMonth, d)) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDisabled = (iso: string) => {
    if (minDate && iso < minDate) return true;
    if (maxDate && iso > maxDate) return true;
    return false;
  };

  const canPickToday = !isDisabled(todayIso);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel || placeholder}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`gb-field-box ${size === 'sm' ? 'gb-field-sm' : ''} ${
          hasError ? 'gb-input-error' : ''
        } cursor-pointer justify-between text-left`}
        style={{
          borderColor: open ? 'var(--accent)' : undefined,
          boxShadow: open ? '0 0 0 2.5px var(--accent-ring)' : undefined,
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Calendar size={14} className="shrink-0" style={{ color: open ? 'var(--accent)' : 'var(--fg-muted)' }} />
          <span
            className={`truncate tabular ${size === 'sm' ? 'text-xs' : 'text-[13px]'}`}
            style={{ color: value ? 'var(--fg-primary)' : 'var(--fg-muted)' }}
          >
            {value ? formatReadable(value) : placeholder}
          </span>
        </span>
        {clearable && value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setOpen(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange('');
                setOpen(false);
              }
            }}
            className="rounded p-0.5 hover:bg-[var(--bg-hover)]"
            style={{ color: 'var(--fg-muted)' }}
          >
            <X size={12} />
          </span>
        )}
      </button>

      {open && (
        <div
          className={`gb-pop-enter absolute z-50 mt-1.5 w-[272px] rounded-xl border p-3 select-none ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            boxShadow: 'var(--shadow-lg), var(--card-top-sheen)',
          }}
        >
          {/* Month / Year Navigation */}
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={prevMonth}
              className="gb-icon-btn h-7 min-w-7 p-0"
              aria-label="Previous month"
            >
              <ChevronLeft size={15} />
            </button>

            <div className="text-xs font-semibold tracking-tight">
              {MONTHS[viewMonth]} {viewYear}
            </div>

            <button
              type="button"
              onClick={nextMonth}
              className="gb-icon-btn h-7 min-w-7 p-0"
              aria-label="Next month"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mb-1 grid grid-cols-7 text-center">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1 text-[10.5px] font-semibold" style={{ color: 'var(--fg-muted)' }}>
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} className="h-8" />;
              const selected = value === cell.iso;
              const isToday = cell.iso === todayIso;
              const disabled = isDisabled(cell.iso);
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    onChange(cell.iso);
                    setOpen(false);
                  }}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-xs tabular border cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
                    !selected && !disabled ? 'hover:bg-[var(--bg-hover)]' : ''
                  }`}
                  style={{
                    background: selected
                      ? 'var(--btn-primary-bg)'
                      : isToday
                        ? 'var(--tab-active-bg)'
                        : 'transparent',
                    borderColor: selected
                      ? 'var(--btn-primary-border)'
                      : isToday
                        ? 'var(--tab-active-border)'
                        : 'transparent',
                    boxShadow: selected ? 'var(--btn-primary-shadow)' : undefined,
                    color: selected
                      ? '#ffffff'
                      : isToday
                        ? 'var(--tab-active-fg)'
                        : 'var(--fg-primary)',
                    fontWeight: selected || isToday ? 600 : 400,
                  }}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer Shortcuts */}
          <div
            className="mt-2.5 flex items-center justify-between pt-2 text-[11px]"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <button
              type="button"
              disabled={!canPickToday}
              onClick={() => {
                onChange(todayIso);
                setOpen(false);
              }}
              className="rounded px-2 py-1 font-medium bg-transparent border-0 cursor-pointer disabled:opacity-40"
              style={{ color: 'var(--accent)' }}
            >
              Today
            </button>

            {clearable ? (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className="rounded px-2 py-1 font-medium bg-transparent border-0 cursor-pointer"
                style={{ color: 'var(--fg-muted)' }}
              >
                Clear
              </button>
            ) : (
              <span className="tabular" style={{ color: 'var(--fg-muted)' }}>
                {value ? formatReadable(value) : ''}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
