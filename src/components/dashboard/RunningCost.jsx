import { useEffect, useRef } from 'react';
import DashboardCard from './DashboardCard';
import { breakable, formatRupeesShort } from '../../utils/amount';
import { monthName, periodLabel, shortPeriodLabel } from './period';
import { Gauge, IndianRupee } from 'lucide-react';

export { monthName };

const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

const FUEL_COLOR = 'var(--color-chart-fuel)';
const PARTS_COLOR = 'var(--color-chart-parts)';
const FUEL_SELECTED_COLOR = 'var(--color-chart-fuel-selected)';
const PARTS_SELECTED_COLOR = 'var(--color-chart-parts-selected)';

function formatLitres(value) {
  return `${numberFormat.format(value)} L`;
}

// Visible bars: every bar is a sixth of the chart's width, whatever the period, so a longer period scrolls sideways
// instead of squeezing its bars.
const VISIBLE_BARS = 6;

// The chart always runs up to this month. Bars inside the Dashboard's period are highlighted, the rest stay as they
// are; clicking a bar makes that month the period.
function TrendChart({ trend, range, onSelect }) {
  const scrollerRef = useRef(null);
  const max = Math.max(...trend.map((m) => m.fuel + m.parts), 0);
  const grow = (value) => ({ flex: `${value} 1 0px` });
  const first = trend[0]?.month;
  const last = trend[trend.length - 1]?.month;

  // Keep the highlighted bars in view: when the period is not already on screen, centre it (the browser stops at
  // either end, so this month's period sits at the right edge). The scrollbar shows there are more months either side.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const selected = [...scroller.querySelectorAll('[aria-pressed="true"]')];
    if (selected.length === 0) return;
    // Bar positions from the chart's own left edge (it is `relative`, so it is their offsetParent).
    const start = selected[0].offsetLeft;
    const end = selected[selected.length - 1].offsetLeft + selected[selected.length - 1].offsetWidth;
    const inView = start >= scroller.scrollLeft && end <= scroller.scrollLeft + scroller.clientWidth;
    if (!inView) scroller.scrollLeft = (start + end) / 2 - scroller.clientWidth / 2;
  }, [first, last, range.from, range.to]);

  return (
    <div
      ref={scrollerRef}
      className="relative grid min-w-0 flex-1 grid-flow-col gap-(--bar-gap) overflow-x-auto overscroll-x-contain [--bar-gap:0.125rem] @lg:[--bar-gap:0.375rem] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-steel-300 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-steel-100"
      style={{
        gridAutoColumns: `calc((100% - ${VISIBLE_BARS - 1} * var(--bar-gap)) / ${VISIBLE_BARS})`,
        paddingBottom: trend.length > VISIBLE_BARS ? '0.25rem' : undefined,
      }}
    >
      {trend.map((m) => {
        const isSelected = m.month >= range.from && m.month <= range.to;
        const barTone = isSelected ? '' : 'opacity-45 group-hover:opacity-70';
        return (
          <button
            key={m.month}
            type="button"
            onClick={() => onSelect(m.month)}
            aria-pressed={isSelected}
            aria-label={`${monthName(m.month, 'long')}: ${rupees.format(m.total)}`}
            title={`${monthName(m.month, 'long')} · ${rupees.format(m.total)}`}
            className={`group flex min-w-0 flex-col rounded px-1 pt-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none ${
              isSelected ? 'bg-brand-50' : 'hover:bg-steel-50'
            }`}
          >
            <div className="flex flex-1 flex-col">
              <div style={grow(max > 0 ? max * 1.15 - (m.fuel + m.parts) : 1)} />
              <span
                // In a narrow card only the selected month is labelled, so neighbouring labels never run together;
                // `invisible` keeps the line's height, so every bar keeps the same scale.
                className={`mb-1 shrink-0 text-center text-[10px] whitespace-nowrap tabular-nums @lg:visible @lg:text-xs ${
                  isSelected ? 'font-semibold text-steel-900' : `invisible ${m.total > 0 ? 'text-steel-600' : 'text-steel-300'}`
                }`}
              >
                {m.total > 0 ? formatRupeesShort(m.total) : '—'}
              </span>
              {m.parts > 0 && (
                <div
                  className={`rounded-t-sm transition-opacity ${barTone}`}
                  style={{ ...grow(m.parts), background: isSelected ? PARTS_SELECTED_COLOR : PARTS_COLOR }}
                />
              )}
              {m.fuel > 0 && (
                <div
                  className={`transition-opacity ${m.parts > 0 ? '' : 'rounded-t-sm'} ${barTone}`}
                  style={{ ...grow(m.fuel), background: isSelected ? FUEL_SELECTED_COLOR : FUEL_COLOR }}
                />
              )}
            </div>
            <span className={`mt-1 mb-0.5 text-center text-xs ${isSelected ? 'font-semibold text-steel-900' : 'text-steel-500'}`}>
              {monthName(m.month)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LegendItem({ color, label, value }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
      <dt className="text-steel-600">{label}</dt>
      <dd className="min-w-0 font-semibold text-steel-900 tabular-nums">{breakable(value)}</dd>
    </div>
  );
}

// Totals of the months in the period, from the chart's month-by-month rows.
export function periodTotals(trend, range) {
  const keys = ['fuel', 'parts', 'total', 'fuelLitres', 'fills', 'issues', 'purchases', 'fuelBought', 'fuelBoughtLitres'];
  const totals = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const m of trend) if (m.month >= range.from && m.month <= range.to) for (const k of keys) totals[k] += m[k];
  return totals;
}

export function RunningCostCard({ trend, range, onSelect, showFuel = true, showParts = true, className = '' }) {
  const month = periodTotals(trend, range);
  const what = [showFuel && 'fuel', showParts && 'parts'].filter(Boolean).join(' + ');
  const shownMonths = { from: trend[0].month, to: trend[trend.length - 1].month };

  return (
    <DashboardCard title="Fleet running cost" icon={IndianRupee} aside={periodLabel(shownMonths)} className={`@container ${className}`}>
      <div className="grid flex-1 gap-x-4 gap-y-3 @sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <p className="text-xs text-steel-500">{range.from === range.to ? monthName(range.from, 'shortYear') : periodLabel(range)} · <span className="whitespace-nowrap">{what}</span></p>
          <p className="text-xl font-semibold tracking-tight text-steel-900 tabular-nums" title={rupees.format(month.total)}>
            {breakable(rupees.format(month.total))}
          </p>
          <dl className="mt-2 grid gap-1 text-xs">
            {showFuel && <LegendItem color={FUEL_SELECTED_COLOR} label="Fuel" value={rupees.format(month.fuel)} />}
            {showParts && <LegendItem color={PARTS_SELECTED_COLOR} label="Parts" value={rupees.format(month.parts)} />}
          </dl>
        </div>
        <div className="flex min-h-36 min-w-0">
          <TrendChart trend={trend} range={range} onSelect={onSelect} />
        </div>
      </div>
    </DashboardCard>
  );
}

function UsageFigure({ label, value, detail }) {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 py-1 @lg:flex-col @lg:flex-nowrap @lg:items-start @lg:py-0">
      <dt className="shrink-0 text-[13px] text-steel-600">{label}</dt>
      {detail && <dd className="min-w-0 text-xs text-steel-500 tabular-nums @lg:order-last">{breakable(detail)}</dd>}
      <dd className="ml-auto min-w-0 pl-2 text-right text-sm font-semibold text-steel-900 tabular-nums @lg:ml-0 @lg:pl-0 @lg:text-left">{breakable(value)}</dd>
    </div>
  );
}

// What was used and bought in the period: `month` holds the period's totals (see periodTotals).
export function UsageCard({ month, range, showFuel = true, showParts = true, className = '' }) {
  return (
    <DashboardCard title={`${shortPeriodLabel(range)} usage`} icon={Gauge} className={`@container ${className}`}>
      <dl className="flex flex-1 flex-col divide-y divide-steel-100 @lg:grid @lg:grid-cols-4 @lg:gap-x-4 @lg:divide-y-0">
        {showFuel && <UsageFigure label="Fuel used" value={formatLitres(month.fuelLitres)} detail={`${month.fills} fills`} />}
        {showParts && <UsageFigure label="Parts used" value={rupees.format(month.parts)} detail={`${month.issues} issues`} />}
        {showParts && <UsageFigure label="Purchases" value={rupees.format(month.purchases)} detail="received" />}
        {showFuel && (
          <UsageFigure label="Fuel bought" value={rupees.format(month.fuelBought)} detail={formatLitres(month.fuelBoughtLitres)} />
        )}
      </dl>
    </DashboardCard>
  );
}
