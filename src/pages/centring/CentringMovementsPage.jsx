import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { centringApi, listAll } from '../../api/client';
import { Alert, Button, Input, Pagination, Select, Spinner, Table, FilterBar, countActiveFilters, FilterDate, resetFilters, PageTitle } from '../../components/ui';
import Can from '../../components/Can';
import PrintReportButton from '../../components/PrintReport';
import { useAuth } from '../../context/AuthContext';
import useLastValidPage from '../../hooks/useLastValidPage';
import {
  DISPATCH_STATUSES,
  DispatchStatusBadge,
  IssueStatusBadge,
  NEW_ENTRY_TYPES,
  ENTRY_TYPES,
  EntryDateCell,
  EntryTypeBadge,
  dispatchStatusLabel,
  issueStatusLabel,
  entryDateTime,
  entryDetail,
  entryPlace,
  formatQuantity,
  useCentringSites,
} from '../../components/centring/centringCommon';
import { formatCurrency, formatDateOnly } from '../../config/fuel';
import { ValueChip, groupNeighboursByRate } from '../../components/BatchCost';

// All the items of a movement added up. Items counted in different units are totalled per unit, e.g. "20 Nos + 5 Sqm".
function totalQuantity(entry) {
  const totals = new Map();
  for (const l of entry.lines) {
    const signed = (l.direction === 'out' ? -1 : 1) * Number(l.quantity);
    totals.set(l.unit, (totals.get(l.unit) ?? 0) + signed);
  }
  if (!totals.size) return '—';
  return [...totals]
    .map(([unit, total]) => {
      const rounded = Math.round(total * 1000) / 1000;
      return `${rounded < 0 ? '−' : ''}${formatQuantity(Math.abs(rounded), unit)}`;
    })
    .join(' + ');
}

// The rates incl. GST of a movement, never an average: one value per purchase rate of each item, with the quantity
// at it. Neighbouring batches at the same rate count once.
function unitCostValues(entry) {
  const many = entry.lines.length > 1;
  return entry.lines.flatMap((l, lineIndex) =>
    groupNeighboursByRate(l.batches ?? []).map((g, index) => ({ key: `${lineIndex}-${index}`, item: many ? l.itemName : null, rate: g.unitCost, quantity: g.quantity }))
  );
}

// A value as everywhere in Centring — "₹1,652.00 (5)" — with its item's name above it when the movement has several.
function UnitCostValue({ value, children }) {
  return (
    <div className="flex flex-col items-end">
      {value.item && <span className="block max-w-36 truncate text-xs text-steel-500">{value.item}</span>}
      <div className="flex items-center gap-1.5">
        <ValueChip rate={value.rate} quantity={value.quantity} />
        {children}
      </div>
    </div>
  );
}

// Unit cost incl. GST of the movement: the first value only, and "+N more" beside it to open the rest in place.
function UnitCostCell({ entry }) {
  const [open, setOpen] = useState(false);
  const values = unitCostValues(entry);
  if (values.length === 0) return <span className="text-steel-400">—</span>;
  const shown = open ? values : values.slice(0, 1);
  const toggle = values.length > 1 && (
    <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs font-semibold whitespace-nowrap text-brand-600 hover:underline">
      {open ? 'Less' : `+${values.length - 1} more`}
    </button>
  );
  return (
    <div className="flex flex-col items-end gap-1">
      {shown.map((value, index) => (
        <UnitCostValue key={value.key} value={value}>
          {index === shown.length - 1 && toggle}
        </UnitCostValue>
      ))}
    </div>
  );
}

// The same for the printed report: every value on a line of its own, as "₹1,652.00 (5)", with no batch references.
function unitCostText(entry) {
  const values = unitCostValues(entry);
  if (values.length === 0) return '—';
  return values.map((value) => {
    const text = `${formatCurrency(value.rate)} (${Number(value.quantity).toLocaleString('en-IN', { maximumFractionDigits: 3 })})`;
    return value.item ? `${value.item}: ${text}` : text;
  });
}

const itemCount = (entry) => `${entry.lines.length} ${entry.lines.length === 1 ? 'item' : 'items'}`;

export default function CentringMovementsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const seesCost = can('CENTRING', 'VIEW_COST');
  const sites = useCentringSites();
  const [params, setParams] = useSearchParams();
  const itemId = params.get('item') ?? '';
  // Opened from a row of Centring Stock: start on that item at that site.
  const [filters, setFilters] = useState({ search: '', entryType: '', dispatchStatus: params.get('status') ?? '', siteId: params.get('site') ?? '', dateFrom: '', dateTo: '', page: 1 });
  const [incoming, setIncoming] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [notice] = useState(location.state?.message ?? null);

  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  // Dispatches on their way to the user's sites, waiting to be received.
  useEffect(() => {
    let cancelled = false;
    centringApi
      .listEntries({ incoming: 'true', limit: 1 })
      .then((r) => !cancelled && setIncoming(r.pagination.total))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setError(null);
      centringApi
        .listEntries({
          search: filters.search || undefined,
          entryType: filters.entryType || undefined,
          dispatchStatus: filters.dispatchStatus || undefined,
          siteId: filters.siteId || undefined,
          dateFrom: filters.dateFrom || undefined,
          dateTo: filters.dateTo || undefined,
          itemId: itemId || undefined,
          page: filters.page,
        })
        .then((r) => !cancelled && setResult(r))
        .catch((err) => !cancelled && setError(err.message));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, itemId]);

  useLastValidPage(result, filters.page, setFilters);
  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  const columns = [
    {
      key: 'reference',
      label: 'Reference',
      render: (r) => (
        <div className="flex flex-col items-start gap-1">
          <Link to={`/centring/movements/${r.id}`} className="font-semibold whitespace-nowrap text-brand-600 hover:underline">
            {r.entryNumber}
          </Link>
          <EntryTypeBadge type={r.entryType} />
        </div>
      ),
    },
    {
      key: 'date',
      label: 'Date',
      render: (r) => <EntryDateCell entry={r} by={r.createdByName ?? '—'} />,
    },
    { key: 'site', label: 'Site', wrap: true, render: (r) => <span className="block max-w-44 min-w-24 whitespace-normal">{entryPlace(r)}</span> },
    {
      key: 'details',
      label: 'Details',
      wrap: 'wide',
      render: (r) => (
        <div className="flex max-w-56 min-w-28 flex-col items-start gap-1">
          <span className="text-sm wrap-break-word whitespace-normal text-steel-700">{entryDetail(r) || (r.entryType === 'dispatch' ? '' : '—')}</span>
          {r.entryType === 'dispatch' && <DispatchStatusBadge entry={r} />}
          {r.entryType === 'issue' && <IssueStatusBadge entry={r} />}
        </div>
      ),
    },
    // The items themselves are on the movement's own page (click the reference).
    {
      key: 'quantity',
      label: 'Total quantity',
      align: 'right',
      render: (r) => (
        <div className="flex flex-col items-end whitespace-nowrap">
          <span className="font-semibold tabular-nums">{totalQuantity(r)}</span>
          {r.lines.length > 1 && <span className="text-xs text-steel-500">{itemCount(r)}</span>}
        </div>
      ),
    },
    ...(seesCost
      ? [{ key: 'unitCost', label: 'Unit cost (incl. GST)', align: 'right', render: (r) => <UnitCostCell entry={r} /> }]
      : []),
    ...(seesCost
      ? [{ key: 'amount', label: 'Amount', align: 'right', render: (r) => (r.totalAmount == null ? <span className="text-steel-400">—</span> : <span className="whitespace-nowrap tabular-nums">{formatCurrency(r.totalAmount)}</span>) }]
      : []),
  ];

  // Every movement matching the filters, not just this page of them.
  async function buildPrintReport() {
    const { data } = await listAll(centringApi.listEntries, {
      search: filters.search || undefined,
      entryType: filters.entryType || undefined,
      dispatchStatus: filters.dispatchStatus || undefined,
      siteId: filters.siteId || undefined,
      dateFrom: filters.dateFrom || undefined,
      dateTo: filters.dateTo || undefined,
      itemId: itemId || undefined,
    });
    const siteName = filters.siteId ? (sites?.own.find((s) => String(s.id) === String(filters.siteId))?.name ?? '—') : null;
    const itemName = itemId ? data[0]?.lines.find((l) => String(l.itemId) === itemId)?.itemName : null;
    return {
      title: 'Centring Movements',
      filters: [
        ...(filters.search.trim() ? [{ label: 'Search', value: filters.search.trim() }] : []),
        ...(filters.entryType ? [{ label: 'Type', value: ENTRY_TYPES[filters.entryType].label }] : []),
        ...(filters.dispatchStatus ? [{ label: 'Dispatch status', value: DISPATCH_STATUSES[filters.dispatchStatus].label }] : []),
        ...(siteName ? [{ label: 'Site', value: siteName }] : []),
        ...(itemName ? [{ label: 'Item', value: itemName }] : []),
        ...(filters.dateFrom ? [{ label: 'From', value: formatDateOnly(filters.dateFrom) }] : []),
        ...(filters.dateTo ? [{ label: 'To', value: formatDateOnly(filters.dateTo) }] : []),
      ],
      summary: [
        { label: 'Movements', value: String(data.length) },
        ...Object.entries(ENTRY_TYPES).map(([type, meta]) => ({ label: meta.label, value: String(data.filter((e) => e.entryType === type).length) })),
      ],
      sections: [
        {
          title: 'Movements',
          count: data.length,
          rows: data,
          getRowKey: (e) => e.id,
          emptyMessage: 'No movements match these filters.',
          columns: [
            { key: 'reference', label: 'Reference', width: seesCost ? '11%' : '13%', render: (e) => [e.entryNumber, ENTRY_TYPES[e.entryType]?.label] },
            { key: 'date', label: 'Date', width: seesCost ? '11%' : '13%', render: (e) => entryDateTime(e) },
            { key: 'site', label: 'Site', width: seesCost ? '14%' : '21%', render: (e) => entryPlace(e) },
            {
              key: 'details',
              label: 'Details',
              width: seesCost ? '15%' : '24%',
              render: (e) =>
                e.entryType === 'dispatch'
                  ? [entryDetail(e), dispatchStatusLabel(e)].filter(Boolean)
                  : e.entryType === 'issue'
                    ? [entryDetail(e), issueStatusLabel(e)].filter(Boolean)
                    : entryDetail(e) || '—',
            },
            {
              key: 'quantity',
              label: 'Total quantity',
              align: 'right',
              width: seesCost ? '11%' : '16%',
              render: (e) => (e.lines.length > 1 ? [totalQuantity(e), itemCount(e)] : totalQuantity(e)),
            },
            ...(seesCost ? [{ key: 'unitCost', label: 'Unit cost (incl. GST)', align: 'right', width: '16%', render: (e) => unitCostText(e) }] : []),
            ...(seesCost ? [{ key: 'amount', label: 'Amount', align: 'right', width: '11%', render: (e) => (e.totalAmount == null ? '—' : formatCurrency(e.totalAmount)) }] : []),
            { key: 'by', label: 'By', width: seesCost ? '11%' : '13%', render: (e) => e.createdByName ?? '—' },
          ],
        },
      ],
    };
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <PageTitle className="text-xl font-semibold text-steel-900">Centring Movements</PageTitle>
          <p className="mt-1 text-steel-500">Everything that happened to centring stock at your sites: bought, dispatched, scrapped, adjusted, or issued to workers and returned.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrintReportButton buildReport={buildPrintReport} onError={setError} />
          {NEW_ENTRY_TYPES.map(([type, meta]) => (
            <Can key={type} resource="CENTRING" action={meta.action}>
              <Button as={Link} to={`/centring/${type}/new`} variant="secondary" icon={meta.icon}>
                {meta.button}
              </Button>
            </Can>
          ))}
        </div>
      </div>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>
      {incoming > 0 && (
        <Alert tone="warning">
          {incoming === 1 ? '1 dispatch is' : `${incoming} dispatches are`} on the way to your {incoming === 1 ? 'site' : 'sites'}, waiting to be received.{' '}
          <Link to="/centring/stock?tab=transit" className="font-semibold underline">
            Receive in Centring Stock › In Transit
          </Link>
        </Alert>
      )}

      <FilterBar
        className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
        activeCount={countActiveFilters(filters, ['entryType', 'dispatchStatus', 'siteId', 'dateFrom', 'dateTo'])}
        onClear={countActiveFilters(filters, ['search', 'entryType', 'dispatchStatus', 'siteId', 'dateFrom', 'dateTo']) ? () => setFilters((f) => resetFilters(f, ['search', 'entryType', 'dispatchStatus', 'siteId', 'dateFrom', 'dateTo'])) : undefined}
        search={<Input placeholder="Reference, bill, vehicle, work" value={filters.search} onChange={(e) => setFilter('search', e.target.value)} />}
      >
        <Select aria-label="Type" value={filters.entryType} onChange={(e) => setFilter('entryType', e.target.value)}>
          <option value="">All types</option>
          {Object.entries(ENTRY_TYPES).map(([type, meta]) => (
            <option key={type} value={type}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Dispatch status" value={filters.dispatchStatus} onChange={(e) => setFilter('dispatchStatus', e.target.value)}>
          <option value="">Any status</option>
          {Object.entries(DISPATCH_STATUSES).map(([status, meta]) => (
            <option key={status} value={status}>
              {meta.label}
            </option>
          ))}
        </Select>
        <Select aria-label="Site" value={filters.siteId} onChange={(e) => setFilter('siteId', e.target.value)}>
          <option value="">All sites</option>
          {(sites?.own ?? []).map((s) => (
            <option key={s.id} value={s.id} data-added={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <FilterDate label="From" aria-label="From date" placeholder="From date" value={filters.dateFrom} onChange={(e) => setFilter('dateFrom', e.target.value)} />
        <FilterDate label="To" aria-label="To date" placeholder="To date" value={filters.dateTo} onChange={(e) => setFilter('dateTo', e.target.value)} />
      </FilterBar>

      {itemId && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-steel-600">
          Showing movements of one item{result?.data[0] ? ': ' : ''}
          <span className="font-semibold text-steel-900">{result?.data[0]?.lines.find((l) => String(l.itemId) === itemId)?.itemName}</span>
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setParams({}, { replace: true })}>
            Show all
          </button>
        </p>
      )}

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          <Spinner label="Loading movements" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(r) => r.id}
              emptyMessage={
                filters.search || filters.entryType || filters.dispatchStatus || filters.siteId || filters.dateFrom || filters.dateTo
                  ? 'No movements match these filters.'
                  : 'No movements yet. Start with a purchase.'
              }
            />
            <Pagination page={result.pagination.page} pages={result.pagination.pages} total={result.pagination.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </div>
    </div>
  );
}
