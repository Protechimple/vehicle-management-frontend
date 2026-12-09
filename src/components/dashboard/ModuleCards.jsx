import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardCard from './DashboardCard';
import { periodHeading } from './period';
import { breakable } from '../../utils/amount';
import { SECTION_ICONS } from '../ui/icons';

// Dashboard sections for Tyres, AdBlue and Centring. Every card has the same shape: the Dashboard's period as a row of boxes
// with the key figure of each kind of entry, then "In store now" as a two-column list of what is held.

const numberFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const litreFormat = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

const count = (value, word, plural = `${word}s`) => `${numberFormat.format(value)} ${value === 1 ? word : plural}`;
const litres = (value) => `${litreFormat.format(value)} L`;

// Loads one section for the chosen site (or all sites in scope) and period, and reloads when the dashboard refreshes.
// While a new period loads, the last one stays on screen; its heading names its own period, so it never misleads.
export function useDashboardSection(load, { enabled, siteId, range, refreshKey }) {
  const [state, setState] = useState({ siteId: null, data: null, error: null });
  const { from, to } = range;

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setState((current) => ({ siteId, data: current.siteId === siteId ? current.data : null, error: null }));
    load({ siteId: siteId || undefined, from, to })
      .then((response) => !cancelled && setState({ siteId, data: response.data, error: null }))
      .catch((err) => !cancelled && setState({ siteId, data: null, error: err.message }));
    return () => {
      cancelled = true;
    };
  }, [load, enabled, siteId, from, to, refreshKey]);

  return state;
}

function SectionLabel({ children, className = '' }) {
  return <h3 className={`mb-1.5 text-[11px] font-semibold tracking-wider text-steel-500 uppercase ${className}`}>{children}</h3>;
}

const BOX_COLUMNS = { 2: 'grid-cols-2', 3: 'grid-cols-3' };

// The period: one box per kind of entry, its key figure large. The figure is one size in every card and only shrinks
// (container units) when a box is too narrow for it, such as three boxes on a phone.
function MonthBoxes({ range, boxes }) {
  return (
    <>
      <SectionLabel>{periodHeading(range)}</SectionLabel>
      <div className={`grid gap-2 ${BOX_COLUMNS[boxes.length]}`}>
        {boxes.map(({ label, value, detail, to, state }) => (
          <Link
            key={label}
            to={to}
            state={state}
            className="@container flex min-w-0 flex-col rounded border border-l-[3px] border-steel-200 bg-surface px-2.5 py-1.5 transition-colors hover:bg-steel-50"
            style={{ borderLeftColor: 'var(--color-chart-fuel-selected)' }}
          >
            <span className="truncate text-[13px] text-steel-700">{label}</span>
            {/* Wraps after a digit-group comma rather than cutting a long (crore) amount short. */}
            <span className="text-[length:min(1.0625rem,16cqi)] leading-tight font-semibold tracking-tight text-steel-900 tabular-nums" title={value}>
              {breakable(value)}
            </span>
            {/* A list of details is shown one per line. */}
            {(Array.isArray(detail) ? detail : [detail]).map((line, index) => (
              <span key={line} className={`${index === 0 ? 'mt-0.5' : ''} text-xs leading-snug text-steel-500`}>
                {breakable(line)}
              </span>
            ))}
          </Link>
        ))}
      </div>
    </>
  );
}

// In store now: label and figure per row, two columns when the card is wide enough.
function StoreList({ rows }) {
  return (
    <div className="@container mt-4">
      <SectionLabel className="mb-0.5">In store now</SectionLabel>
      <dl className="grid gap-x-6 @[20rem]:grid-cols-2">
        {rows.map(({ label, value, to, state }) => (
          <div key={label} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-steel-100 py-1.5 text-sm">
            <dt className="min-w-0 truncate text-steel-700">
              <Link to={to} state={state} className="hover:text-brand-700 hover:underline">
                {label}
              </Link>
            </dt>
            <dd className="min-w-0 text-right font-semibold text-steel-900 tabular-nums">{breakable(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ViewLink({ to, children }) {
  return (
    <Link to={to} className="font-semibold text-brand-600 hover:underline">
      {children}
    </Link>
  );
}

export function TyreCard({ data, className = '' }) {
  const { counts, scrapped, inPeriod } = data;
  const stores = (status) => ({ to: '/tyres/stores', state: { status } });
  return (
    <DashboardCard title="Tyres" icon={SECTION_ICONS.Tyres} className={className} aside={<ViewLink to="/tyres/stores">Tyre stores</ViewLink>}>
      <MonthBoxes
        range={data.range}
        boxes={[
          { label: 'Bought', value: rupees.format(inPeriod.purchased.cost), detail: count(inPeriod.purchased.count, 'tyre'), to: '/tyres/purchases' },
          {
            label: 'Repairs',
            value: rupees.format(inPeriod.repairCost),
            detail: [count(inPeriod.punctures, 'puncture'), count(inPeriod.remoulds, 'remould')],
            to: '/tyres/history',
          },
          {
            label: 'Scrapped',
            value: rupees.format(inPeriod.scrapped.cost),
            detail: [count(inPeriod.scrapped.count, 'tyre'), `Scrap ${rupees.format(inPeriod.scrapped.scrapValue)}`],
            ...stores('scrapped'),
          },
        ]}
      />
      <StoreList
        rows={[
          { label: 'Fitted', value: numberFormat.format(counts.fitted), to: '/tyres/assets' },
          { label: 'New store', value: numberFormat.format(counts.new), ...stores('new') },
          { label: 'Spare store', value: numberFormat.format(counts.spare), ...stores('spare') },
          { label: 'Scrapped cost', value: rupees.format(scrapped.cost), ...stores('scrapped') },
        ]}
      />
    </DashboardCard>
  );
}

export function AdBlueCard({ data, className = '' }) {
  const { stock, inPeriod } = data;
  return (
    <DashboardCard title="AdBlue" icon={SECTION_ICONS.AdBlue} className={className} aside={<ViewLink to="/adblue/overview">Overview</ViewLink>}>
      <MonthBoxes
        range={data.range}
        boxes={[
          {
            label: 'Purchased',
            value: rupees.format(inPeriod.purchased.cost),
            detail: `${count(inPeriod.purchased.entries, 'bill')} · ${litres(inPeriod.purchased.quantity)}`,
            to: '/adblue/purchases',
          },
          {
            label: 'Filled',
            value: rupees.format(inPeriod.filled.cost),
            detail: `${count(inPeriod.filled.entries, 'fill')} · ${litres(inPeriod.filled.quantity)}`,
            to: '/adblue/fillings',
          },
        ]}
      />
      <StoreList
        rows={[
          { label: 'In stock', value: litres(stock.quantity), to: '/adblue/overview' },
          { label: 'Stock value', value: rupees.format(stock.value), to: '/adblue/overview' },
        ]}
      />
    </DashboardCard>
  );
}

export function CentringCard({ data, className = '' }) {
  const { withCost, stock, inPeriod } = data;
  // Users who may not see costs get the number of entries as the key figure instead of their value.
  const figure = (move) =>
    withCost
      ? { value: rupees.format(move.value), detail: count(move.entries, 'entry', 'entries') }
      : { value: numberFormat.format(move.entries), detail: move.entries === 1 ? 'entry' : 'entries' };
  return (
    <DashboardCard
      title="Centring"
      icon={SECTION_ICONS['Centring Inventory']}
      className={className}
      aside={<ViewLink to={withCost ? '/centring/reports' : '/centring/movements'}>{withCost ? 'Reports' : 'Movements'}</ViewLink>}
    >
      <MonthBoxes
        range={data.range}
        boxes={[
          { label: 'Purchased', ...figure(inPeriod.purchase), to: '/centring/movements' },
          {
            label: 'Dispatched',
            value: numberFormat.format(inPeriod.dispatch.entries),
            detail: inPeriod.dispatch.entries === 1 ? 'dispatch' : 'dispatches',
            to: '/centring/movements',
          },
          { label: 'Scrapped', ...figure(inPeriod.scrap), to: '/centring/movements' },
        ]}
      />
      <StoreList
        rows={[
          withCost && { label: 'Stock value', value: rupees.format(stock.value), to: '/centring/stock' },
          { label: 'Items in stock', value: numberFormat.format(stock.items), to: '/centring/stock' },
          { label: 'In transit now', value: numberFormat.format(stock.inTransit), to: '/centring/stock?tab=transit' },
          { label: 'Lost', value: numberFormat.format(inPeriod.loss.entries), to: '/centring/movements' },
        ].filter(Boolean)}
      />
    </DashboardCard>
  );
}
