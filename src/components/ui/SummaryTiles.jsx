import { breakable } from '../../utils/amount';

/**
 * A row of summary figures (totals above a report, counts above a list, stock figures in a form): every figure in
 * its own card. Phones show two cards a row (an odd last card takes the whole row); wider screens fit as many as
 * there is room for, each at least 10.5rem wide so a full rupee amount (₹13,50,018.00) shows on one line. A larger
 * amount wraps only after a digit-group comma (see `breakable`), so it never spills out of its card.
 * Not used on the Dashboard, which keeps its own layout.
 */
export default function SummaryTiles({ className = 'mb-4', children }) {
  return (
    <dl
      className={`grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] max-sm:[&>:last-child:nth-child(odd)]:col-span-2 ${className}`}
    >
      {children}
    </dl>
  );
}

/**
 * One figure. `detail` is a small grey line under the value; `tone` colours the value; `marker` is a colour class
 * for a small dot before the label; `surface` is the card's background (bg-steel-50 when the cards sit inside a
 * white card or form).
 */
export function SummaryTile({ label, value, detail, tone = 'text-steel-900', marker, surface = 'bg-surface' }) {
  return (
    <div className={`min-w-0 rounded border border-steel-200 px-3 py-2.5 sm:px-4 sm:py-3 ${surface}`}>
      <dt className="flex items-start gap-1.5 text-xs font-semibold tracking-wide text-steel-500 uppercase">
        {marker && <span aria-hidden="true" className={`mt-1 size-2 shrink-0 rounded-full ${marker}`} />}
        <span className="min-w-0 wrap-break-word">{label}</span>
      </dt>
      <dd className={`mt-1 text-base leading-snug font-semibold tabular-nums sm:text-lg ${tone}`}>{breakable(value)}</dd>
      {detail && <dd className="mt-0.5 text-xs text-steel-500">{breakable(detail)}</dd>}
    </div>
  );
}
