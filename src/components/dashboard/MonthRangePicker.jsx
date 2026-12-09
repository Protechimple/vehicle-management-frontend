import { useEffect, useRef, useState } from 'react';
import { MAX_MONTHS, currentMonth, isSameRange, monthName, monthsBetween, periodLabel } from './period';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';

// One calendar for the whole Dashboard: pick a start month and an end month. Up to MAX_MONTHS months,
// never past the current month.

const MONTH_INDEXES = Array.from({ length: 12 }, (_, i) => i + 1);
const pad = (n) => String(n).padStart(2, '0');

function CalendarIcon() {
  return <Calendar aria-hidden="true" className="size-4 shrink-0 text-steel-500" />;
}

function Chevron({ direction }) {
  const Icon = direction === 'left' ? ChevronLeft : ChevronRight;
  return <Icon aria-hidden="true" className="size-4" />;
}

export default function MonthRangePicker({ value, onChange }) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(value.to.slice(0, 4)));
  // The start month chosen so far, while waiting for the end month.
  const [start, setStart] = useState(null);
  const [hovered, setHovered] = useState(null);

  const now = currentMonth();
  const nowYear = Number(now.slice(0, 4));

  function openPicker() {
    setYear(Number(value.to.slice(0, 4)));
    setStart(null);
    setHovered(null);
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    setStart(null);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }

  function apply(range) {
    close();
    if (!isSameRange(range, value)) onChange({ from: range.from, to: range.to });
  }

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
        setStart(null);
      }
    };
    document.addEventListener('mousedown', onPointer, true);
    document.addEventListener('touchstart', onPointer, true);
    return () => {
      document.removeEventListener('mousedown', onPointer, true);
      document.removeEventListener('touchstart', onPointer, true);
    };
  }, [open]);

  function pick(key) {
    if (!start) {
      setStart(key);
      return;
    }
    apply(key < start ? { from: key, to: start } : { from: start, to: key });
  }

  // What the grid highlights: the range being picked (start to the hovered month), or the current period.
  const shown = start ? (hovered ? (hovered < start ? { from: hovered, to: start } : { from: start, to: hovered }) : { from: start, to: start }) : value;
  const tooFar = (key) => start && monthsBetween(key < start ? key : start, key < start ? start : key).length > MAX_MONTHS;

  return (
    <div ref={rootRef} className="relative w-full min-w-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Dashboard period: ${periodLabel(value)}`}
        onClick={() => (open ? close() : openPicker())}
        className="flex w-full items-center gap-2 rounded border border-steel-200 bg-surface px-3 py-1.5 text-left text-sm text-steel-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/25 focus:outline-none"
      >
        <CalendarIcon />
        <span className="min-w-0 flex-1 truncate">{periodLabel(value)}</span>
        <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-steel-500 transition-transform duration-150 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        // Opens from the box's left edge on phones and tablets, where the box is the left one of two side by side;
        // from its right edge on wide screens, where it sits at the right of the header.
        <div
          role="dialog"
          aria-label="Choose the Dashboard period"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
          className="absolute left-0 z-50 mt-1 w-[min(20rem,calc(100vw-1.5rem))] md:right-0 md:left-auto rounded border border-steel-200 bg-surface p-3 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Previous year"
              onClick={() => setYear((y) => y - 1)}
              disabled={year <= nowYear - 5}
              className="rounded p-1 text-steel-600 hover:bg-steel-100 disabled:opacity-30"
            >
              <Chevron direction="left" />
            </button>
            <span className="text-sm font-semibold text-steel-900 tabular-nums">{year}</span>
            <button
              type="button"
              aria-label="Next year"
              onClick={() => setYear((y) => y + 1)}
              disabled={year >= nowYear}
              className="rounded p-1 text-steel-600 hover:bg-steel-100 disabled:opacity-30"
            >
              <Chevron direction="right" />
            </button>
          </div>

          <div className="mt-1 grid grid-cols-4 gap-1" onMouseLeave={() => setHovered(null)}>
            {MONTH_INDEXES.map((m) => {
              const key = `${year}-${pad(m)}`;
              const disabled = key > now || tooFar(key);
              const inRange = key >= shown.from && key <= shown.to;
              const isEdge = key === shown.from || key === shown.to;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  aria-pressed={inRange}
                  aria-label={monthName(key, 'long')}
                  onClick={() => pick(key)}
                  onMouseEnter={() => start && !disabled && setHovered(key)}
                  className={`rounded py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:text-steel-300 ${
                    isEdge
                      ? 'bg-brand-600 font-semibold text-white'
                      : inRange
                        ? 'bg-brand-50 text-brand-700'
                        : 'text-steel-700 hover:bg-steel-100'
                  } ${key === now && !isEdge ? 'ring-1 ring-steel-300 ring-inset' : ''}`}
                >
                  {monthName(key)}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex min-h-7 items-center justify-between gap-2 border-t border-steel-100 pt-2 text-xs text-steel-500">
            {start ? (
              <>
                <span>Now pick the end month</span>
                <button type="button" onClick={() => apply({ from: start, to: start })} className="font-semibold text-brand-600 hover:underline">
                  Just {monthName(start, 'shortYear')}
                </button>
              </>
            ) : (
              <span>Pick the start month, then the end month (up to {MAX_MONTHS}).</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
