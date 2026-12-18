import { useEffect, useState } from 'react';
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
export default function Table({ columns, rows, getRowKey, sort, onSort, emptyMessage = 'No records found.', phoneCards = false, cardCols = 2 }) {
  const phone = usePhone();
  if (phoneCards && phone) {
    return <PhoneCards columns={columns} rows={rows} getRowKey={getRowKey} sort={sort} onSort={onSort} emptyMessage={emptyMessage} cardCols={cardCols} />;
  }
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

// ---------------------------------------------------------------------------------------------------------------------
// Phones: a table with `phoneCards` shows each row as a card instead of a table you swipe sideways, so every field and
// button of a record is on screen without scrolling. Same columns and render functions; column options:
//   card: 'title'   the card's heading (default: the first column)
//   card: 'aside'   shown at the right of the heading (a status badge, an amount)
//   card: 'full'    takes the whole width of the card (long text: asset names, notes)
//   card: 'hide'    left out on phones (only for something the card already shows another way)
// The column keyed 'actions' (or card: 'actions') becomes the card's button row. Empty values are left out, and
// sortable columns get a "Sort by" row above the cards, so sorting still works without the header row.

const PHONE_QUERY = '(max-width: 639.98px)';

function usePhone() {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

const isEmpty = (value) => value === '' || value === null || value === undefined || value === false;
const role = (column) => column.card ?? (column.key === 'actions' ? 'actions' : 'field');

function PhoneCards({ columns, rows, getRowKey, sort, onSort, emptyMessage, cardCols }) {
  const title = columns.find((c) => c.card === 'title') ?? columns.find((c) => role(c) === 'field' || role(c) === 'full');
  const asides = columns.filter((c) => c.card === 'aside');
  const fields = columns.filter((c) => c !== title && (role(c) === 'field' || role(c) === 'full'));
  const actions = columns.filter((c) => role(c) === 'actions');
  const sortable = onSort ? columns.filter((c) => c.sortable) : [];
  const cell = (column, row) => (column.render ? column.render(row) : row[column.key]);

  return (
    <div className={TABLE_TEXT}>
      {sortable.length > 0 && rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-steel-200 px-4 py-2.5">
          <span className="mr-0.5 text-[0.6875rem] font-semibold tracking-wide text-steel-500 uppercase">Sort by</span>
          {sortable.map((column) => {
            const active = sort?.field === column.key;
            const Arrow = !active ? ChevronsUpDown : sort.direction === 'asc' ? ArrowUp : ArrowDown;
            return (
              <button
                key={column.key}
                type="button"
                aria-pressed={active}
                onClick={() => onSort(column.key)}
                className={[
                  'inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors',
                  active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-steel-200 text-steel-600 hover:bg-steel-50',
                ].join(' ')}
              >
                {column.label}
                <Arrow aria-hidden="true" className={`size-3.5 shrink-0 ${active ? '' : 'opacity-40'}`} />
              </button>
            );
          })}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-steel-500">
          <Inbox aria-hidden="true" className="size-6 text-steel-300" />
          <div>{emptyMessage}</div>
        </div>
      ) : (
        <ul className="divide-y divide-steel-100">
          {rows.map((row) => {
            const shownFields = fields.map((column) => [column, cell(column, row)]).filter(([, value]) => !isEmpty(value));
            const shownAsides = asides.map((column) => [column, cell(column, row)]).filter(([, value]) => !isEmpty(value));
            const shownActions = actions.map((column) => [column, cell(column, row)]).filter(([, value]) => !isEmpty(value));
            return (
              <li key={getRowKey(row)} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm text-steel-900">{title && cell(title, row)}</div>
                  {shownAsides.length > 0 && (
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      {shownAsides.map(([column, value]) => (
                        <div key={column.key}>{value}</div>
                      ))}
                    </div>
                  )}
                </div>

                {shownFields.length > 0 && (
                  <dl className={`mt-2.5 grid gap-x-4 gap-y-2.5 ${cardCols === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                    {shownFields.map(([column, value]) => (
                      <div key={column.key} className={`min-w-0 ${role(column) === 'full' ? 'col-span-full' : ''}`}>
                        {column.label && (
                          <dt className="text-[0.6875rem] leading-4 font-semibold tracking-wide text-steel-500 uppercase">{column.label}</dt>
                        )}
                        {/* Values that line up right in a table column read left-aligned under their label here. */}
                        <dd className="mt-0.5 text-left wrap-break-word text-steel-700 [&_.items-end]:items-start [&_.justify-end]:justify-start [&_.text-right]:text-left">
                          {value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}

                {shownActions.length > 0 && (
                  // Text links get a finger-sized height here; buttons keep their own size.
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-steel-100 pt-2.5 text-sm [&_a:not([class*=rounded])]:inline-flex [&_a:not([class*=rounded])]:min-h-9 [&_a:not([class*=rounded])]:items-center [&_button:not([class*=rounded])]:min-h-9">
                    {shownActions.map(([column, value]) => (
                      <div key={column.key} className="contents">
                        {value}
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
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
