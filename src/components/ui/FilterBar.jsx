import { Children, cloneElement, isValidElement, useState } from 'react';
import Input from './Input';

// A list page's filter row.
// From the `sm` breakpoint up it is the same grid the pages always used: `className` carries the page's own grid columns
// (e.g. "sm:grid-cols-2 lg:grid-cols-4"), and the wrappers below become `display: contents`, so they do not affect it.
// On phones only the search box stays visible; the other filters fold behind a "Filters" button, in a two-column panel.
// `base` is the row's own spacing (default `mb-4 grid gap-3`), for pages that place the row differently.
// `onClear`, passed only while a filter or the search is set, shows a "Clear filters" button that resets them all.
export default function FilterBar({ search, activeCount = 0, className = '', base = 'mb-4 grid gap-3', onClear, children }) {
  // A page opened with a filter already set (a link such as ?docsMissing=true) shows the panel, so the filter is visible.
  const [open, setOpen] = useState(activeCount > 0);
  // Some filters only exist for some users (the site list is hidden for a single-site user): with none left there is
  // no Filters button, just the search box.
  const filters = Children.toArray(children);
  const hasFilters = filters.length > 0;

  return (
    <div className={`${base} ${className}`}>
      <div className="flex min-w-0 gap-2 sm:contents">
        {search && <div className="min-w-0 flex-1 sm:contents">{search}</div>}
        {hasFilters && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded border px-3 py-2 text-sm font-semibold transition-colors sm:hidden ${
              search ? '' : 'flex-1'
            } ${open ? 'border-brand-600/40 bg-brand-50 text-brand-700' : 'border-steel-200 bg-surface text-steel-700 hover:bg-steel-50'}`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4">
              <path d="M3 4.75A.75.75 0 0 1 3.75 4h12.5a.75.75 0 0 1 .53 1.28L12 10.06v4.19a.75.75 0 0 1-.33.62l-2.5 1.67A.75.75 0 0 1 8 15.92v-5.86L3.22 5.28A.75.75 0 0 1 3 4.75Z" />
            </svg>
            Filters
            {activeCount > 0 && (
              <span className="rounded-full bg-accent px-1.5 text-xs leading-5 text-white tabular-nums">
                {activeCount}
              </span>
            )}
          </button>
        )}
      </div>
      {hasFilters && (
        <div className={`${open ? 'grid' : 'hidden'} min-w-0 grid-cols-2 gap-3 sm:contents max-sm:[&>*]:min-w-0`}>
          {phoneLayout(filters)}
          {onClear && (
            // Phones: the last row of the panel. From `sm` up: its own row under the filters, on the right.
            <button
              type="button"
              onClick={onClear}
              className="col-span-full justify-self-end rounded px-1 text-sm font-semibold text-brand-600 hover:text-brand-700 hover:underline max-sm:order-last"
            >
              Clear filters
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Arranges the phone panel (two columns) so nothing lines up badly, without changing the order of the controls:
// - the From / To dates go last and always share a row of their own (their captions would otherwise push one of them
//   out of line with a dropdown beside it);
// - when the dropdowns don't fill their last row, the one left on its own takes the full width.
// Every wrapper and class here applies below `sm` only, so the tablet / desktop grid is untouched.
function phoneLayout(filters) {
  const isDate = (child) => isValidElement(child) && child.type === FilterDate;
  const others = filters.filter((child) => !isDate(child));
  const loneLast = others.length % 2 === 1 ? others[others.length - 1] : null;
  let firstDate = true;
  return filters.map((child) => {
    if (isDate(child)) {
      const className = `max-sm:order-last ${firstDate ? 'max-sm:col-start-1' : ''} ${child.props.className ?? ''}`;
      firstDate = false;
      return cloneElement(child, { className });
    }
    if (child === loneLast) {
      return (
        <div key={child.key} className="col-span-2 min-w-0 sm:contents">
          {child}
        </div>
      );
    }
    return child;
  });
}

// A date filter with a visible "From" / "To" caption on phones (where an empty date box shows only "dd/mm/yyyy").
// From `sm` up the caption is for screen readers only and the wrapper is `display: contents`, so the grid is unchanged.
export function FilterDate({ label, className = '', ...props }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1 sm:contents ${className}`}>
      <span className="text-xs font-medium text-steel-500 sm:sr-only">{label}</span>
      <Input type="date" {...props} />
    </label>
  );
}

// `values` with each of `keys` back at its default ('' unless given in `defaults`), and back on page 1 when paged.
export function resetFilters(values, keys, defaults = {}) {
  const reset = { ...values };
  for (const key of keys) reset[key] = defaults[key] ?? '';
  if ('page' in reset) reset.page = 1;
  return reset;
}

// How many of `keys` differ from their default ('' unless given in `defaults`), for the "Filters" button's badge.
export function countActiveFilters(values, keys, defaults = {}) {
  return keys.filter((key) => (values[key] ?? '') !== (defaults[key] ?? '')).length;
}
