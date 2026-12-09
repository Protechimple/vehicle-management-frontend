import { ArrowDown, ArrowUp, ChevronsUpDown, Inbox } from 'lucide-react';

// Sizing shared by every data table (also used by the hand-built Users table), so they all read the same: 13px
// cells, 11px uppercase headers, 10px either side of each column and 16px at the table's outer edges.
export const TABLE_TEXT = 'text-[0.8125rem] leading-5';
export const TH_CLASS =
  'px-2.5 py-2.5 align-bottom text-[0.6875rem] leading-4 font-semibold tracking-wide text-steel-500 uppercase first:pl-4 last:pr-4';
export const TD_CLASS = 'px-2.5 py-2 align-middle text-steel-700 first:pl-4 last:pr-4';

/**
 * Columns: `{ key, label, render?, align?: 'right', wrap?, sortable? }`.
 * Cells stay on one line (codes, dates, amounts, badges). A column with `wrap` holds longer text — an asset or site
 * name, a party, a note — and wraps it onto more lines when the table would otherwise be wider than the screen; it
 * keeps a readable minimum width (`wrap: 'wide'`, a wider one, for asset names and free text such as details and
 * notes). Headers wrap between words when their column is narrower than the label, so a long header no longer sets
 * the column's width.
 */
export default function Table({ columns, rows, getRowKey, sort, onSort, emptyMessage = 'No records found.' }) {
  return (
    // `relative` keeps absolutely positioned content inside the scroll box, so it can't widen the whole page.
    <div className="scroll-shadow-x relative @container overflow-x-auto">
      <table className={`w-full text-left ${TABLE_TEXT}`}>
        <thead>
          <tr className="border-b border-steel-200">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`${TH_CLASS}${column.align === 'right' ? ' text-right' : ''}`}>
                {column.sortable ? (
                  <button
                    type="button"
                    className={`inline-flex items-end gap-1 uppercase hover:text-steel-900${column.align === 'right' ? ' text-right' : ' text-left'}`}
                    onClick={() => onSort(column.key)}
                  >
                    <span>{headerLabel(column.label)}</span>
                    {sort?.field === column.key ? (
                      sort.direction === 'asc' ? (
                        <ArrowUp aria-hidden="true" className="size-3.5 shrink-0 text-brand-600" />
                      ) : (
                        <ArrowDown aria-hidden="true" className="size-3.5 shrink-0 text-brand-600" />
                      )
                    ) : (
                      <ChevronsUpDown aria-hidden="true" className="size-3.5 shrink-0 opacity-40" />
                    )}
                  </button>
                ) : (
                  headerLabel(column.label)
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-steel-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="p-0 text-sm text-steel-500">
                {/* As wide as the visible table and pinned left, so the message stays centred on screen while a wide
                    table scrolls sideways (on a phone it would otherwise be centred off-screen). */}
                <div className="sticky left-0 flex w-[100cqw] max-w-full flex-col items-center gap-2 px-4 py-10 text-center">
                  <Inbox aria-hidden="true" className="size-6 text-steel-300" />
                  <div>{emptyMessage}</div>
                </div>
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={getRowKey(row)} className="hover:bg-steel-50">
                {columns.map((column) => (
                  <td key={column.key} className={`${TD_CLASS} ${cellWrap(column.wrap)}${column.align === 'right' ? ' text-right' : ''}`}>
                    {column.render ? column.render(row) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// Two lines in one cell — a date over its time — the second line smaller and grey. Keeps date columns narrow.
export function StackedCell({ primary, secondary }) {
  return (
    <div className="flex flex-col">
      <span>{primary}</span>
      {secondary && <span className="text-xs text-steel-500 tabular-nums">{secondary}</span>}
    </div>
  );
}

// A header may wrap between words, but a short unit stays with the word before it ("Cost / L", not "Cost /" over "L").
function headerLabel(label) {
  return typeof label === 'string' ? label.replace(/ ([/&·]) (\S{1,3})$/, '\u00a0$1\u00a0$2') : label;
}

// A saved timestamp as its date, with the time on a second line.
export function DateTimeCell({ value }) {
  if (!value) return '—';
  const date = new Date(value);
  return (
    <StackedCell
      primary={date.toLocaleDateString(undefined, { dateStyle: 'medium' })}
      secondary={date.toLocaleTimeString(undefined, { timeStyle: 'short' })}
    />
  );
}

// min-w on the cell (table cells honour it) keeps a wrapping column from being squeezed to a word or two per line.
// Words are never split: a single word longer than that widens its column instead.
function cellWrap(wrap) {
  if (!wrap) return 'whitespace-nowrap';
  return `whitespace-normal ${wrap === 'wide' ? 'min-w-40' : 'min-w-28'}`;
}
