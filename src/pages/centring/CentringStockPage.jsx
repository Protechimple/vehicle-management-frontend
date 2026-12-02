import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { centringApi, listAll } from '../../api/client';
import { Alert, Badge, Input, Pagination, Select, Spinner, Table, Tabs, FilterBar, countActiveFilters, FilterDate, resetFilters } from '../../components/ui';
import PrintReportButton from '../../components/PrintReport';
import { useAuth } from '../../context/AuthContext';
import {
  ENTRY_TYPES,
  EntryDateCell,
  EntryTypeBadge,
  coversSite,
  entryDateTime,
  formatQuantity,
  useCentringSites,
  vehicleText,
} from '../../components/centring/centringCommon';
import { formatCurrency, formatDateOnly } from '../../config/fuel';

const PAGE_SIZE = 20;

const TABS = [
  { value: 'balances', label: 'Stock Balances' },
  { value: 'transit', label: 'In Transit' },
  { value: 'missing', label: 'Missing Items' },
  { value: 'transactions', label: 'Transaction History' },
];
const TAB_VALUES = TABS.map((t) => t.value);

// What one history row was for, in words.
function transactionDetail(t) {
  if (t.entryType === 'purchase') return [t.supplierName, t.billNumber && `Bill ${t.billNumber}`].filter(Boolean).join(' · ');
  if (t.entryType === 'dispatch') {
    if (t.leg === 'out') return [`To ${t.otherSiteName}`, t.vehicleLabel].filter(Boolean).join(' · ');
    return [`From ${t.otherSiteName}`, t.shortQuantity > 0 && `${formatQuantity(t.shortQuantity, t.unit)} missing`].filter(Boolean).join(' · ');
  }
  if (t.entryType === 'scrap') return t.scrapValue != null ? `Scrap value ${formatCurrency(t.scrapValue)}` : 'Scrapped';
  if (t.reason === 'Found') return `Found · missing from ${t.relatedEntryNumber ?? 'a dispatch'}`;
  return t.reason ?? '';
}

// A dispatch is "Dispatched" where it left and "Received" where it arrived.
const transactionLabel = (t) => (t.entryType === 'dispatch' ? (t.leg === 'out' ? 'Dispatched' : 'Received') : (ENTRY_TYPES[t.entryType]?.label ?? t.entryType));

const signedValue = (t) => `${t.amount < 0 ? '−' : ''}${formatCurrency(Math.abs(t.amount))}`;

const signedQuantity = (t) => `${t.quantity > 0 ? '+' : t.quantity < 0 ? '−' : ''}${formatQuantity(Math.abs(t.quantity), t.unit)}`;

// The items of a dispatch in words, e.g. "MS Plate × 40 Nos, Prop × 10 Nos".
const dispatchItems = (e) => e.lines.map((l) => `${l.itemName} × ${formatQuantity(l.quantity, l.unit)}`).join(', ');

export default function CentringStockPage() {
  const { can, siteIds } = useAuth();
  const seesCost = can('CENTRING', 'VIEW_COST');
  const canReceive = can('CENTRING', 'RECEIVE');
  const sites = useCentringSites();
  const [params, setParams] = useSearchParams();
  const tab = TAB_VALUES.includes(params.get('tab')) ? params.get('tab') : 'balances';
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [filters, setFilters] = useState({ search: '', siteId: '', categoryId: '' });
  const [history, setHistory] = useState({ siteId: '', itemId: '', entryType: '', dateFrom: '', dateTo: '', page: 1 });
  const [transitSite, setTransitSite] = useState('');
  const [missingFilter, setMissingFilter] = useState({ siteId: '', page: 1 });
  const [data, setData] = useState(null);
  const [transactions, setTransactions] = useState(null);
  const [transit, setTransit] = useState(null);
  const [missing, setMissing] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    listAll(centringApi.categories.list)
      .then((r) => setCategories(r.data))
      .catch(() => setCategories([]));
    listAll(centringApi.items.list)
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  }, []);

  useEffect(() => {
    if (tab !== 'balances') return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setError(null);
      centringApi
        .stock({ search: filters.search || undefined, siteId: filters.siteId || undefined, categoryId: filters.categoryId || undefined })
        .then((r) => !cancelled && setData(r.data))
        .catch((err) => !cancelled && setError(err.message));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [tab, filters]);

  const historyParams = (h) => ({
    siteId: h.siteId || undefined,
    itemId: h.itemId || undefined,
    entryType: h.entryType || undefined,
    dateFrom: h.dateFrom || undefined,
    dateTo: h.dateTo || undefined,
  });

  useEffect(() => {
    if (tab !== 'transactions') return undefined;
    let cancelled = false;
    setError(null);
    centringApi
      .transactions({ ...historyParams(history), page: history.page, limit: PAGE_SIZE })
      .then((r) => !cancelled && setTransactions(r))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [tab, history]);

  // Every dispatch on its way, to or from the user's sites.
  const transitParams = () => ({ entryType: 'dispatch', dispatchStatus: 'in_transit', siteId: transitSite || undefined });
  useEffect(() => {
    if (tab !== 'transit') return undefined;
    let cancelled = false;
    setError(null);
    setTransit(null);
    listAll(centringApi.listEntries, { entryType: 'dispatch', dispatchStatus: 'in_transit', siteId: transitSite || undefined })
      .then((r) => !cancelled && setTransit(r.data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [tab, transitSite]);

  useEffect(() => {
    if (tab !== 'missing') return undefined;
    let cancelled = false;
    setError(null);
    centringApi
      .missing({ siteId: missingFilter.siteId || undefined, page: missingFilter.page, limit: PAGE_SIZE })
      .then((r) => !cancelled && setMissing(r))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [tab, missingFilter]);

  const setFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value }));
  const setHistoryFilter = (key, value) => setHistory((h) => ({ ...h, [key]: value, page: 1 }));
  const siteNameOf = (id) => (id ? (sites?.own.find((s) => String(s.id) === String(id))?.name ?? '—') : null);

  // One row for each item at each site, so an item held at many sites reads as plainly as one held at a single site.
  // Each row shows that site's own rate and value, and what is on its way there.
  const toRows = (list) =>
    list.flatMap((item) =>
      item.sites.map((s) => ({ ...item, key: `${item.id}-${s.siteId}`, siteId: s.siteId, siteName: s.siteName, siteQuantity: s.quantity, siteIncoming: s.incoming, siteRate: s.averageRate, siteValue: s.value }))
    );
  const rows = toRows(data?.items ?? []);
  const anyIncoming = rows.some((r) => r.siteIncoming > 0);

  async function buildBalancesReport() {
    const stock = (await centringApi.stock({ search: filters.search || undefined, siteId: filters.siteId || undefined, categoryId: filters.categoryId || undefined })).data;
    const printRows = toRows(stock.items);
    const categoryName = filters.categoryId ? (categories.find((c) => String(c.id) === String(filters.categoryId))?.categoryName ?? '—') : null;
    return {
      title: 'Centring Stock',
      filters: [
        ...(filters.search.trim() ? [{ label: 'Search', value: filters.search.trim() }] : []),
        ...(filters.siteId ? [{ label: 'Site', value: siteNameOf(filters.siteId) }] : []),
        ...(categoryName ? [{ label: 'Category', value: categoryName }] : []),
      ],
      summary: [
        { label: 'Items', value: String(stock.items.length) },
        { label: 'Sites', value: String(new Set(printRows.map((r) => r.siteId)).size) },
        ...(seesCost ? [{ label: 'Stock value', value: formatCurrency(stock.totalValue) }] : []),
      ],
      sections: [
        {
          title: 'Stock by site',
          rows: printRows,
          getRowKey: (r) => r.key,
          emptyMessage: 'No stock matches these filters.',
          columns: [
            { key: 'item', label: 'Item', width: seesCost ? '20%' : '26%', render: (r) => r.itemName },
            { key: 'category', label: 'Category', width: '12%', render: (r) => r.categoryName },
            { key: 'subCategory', label: 'Sub category', width: seesCost ? '14%' : '18%', render: (r) => r.subCategoryName },
            { key: 'site', label: 'Site', width: seesCost ? '16%' : '20%', render: (r) => r.siteName },
            { key: 'quantity', label: 'At site', align: 'right', width: seesCost ? '10%' : '12%', render: (r) => formatQuantity(r.siteQuantity, r.unit) },
            { key: 'incoming', label: 'Incoming', align: 'right', width: seesCost ? '9%' : '12%', render: (r) => (r.siteIncoming > 0 ? formatQuantity(r.siteIncoming, r.unit) : '—') },
            ...(seesCost
              ? [
                  { key: 'rate', label: 'Avg rate', align: 'right', width: '9%', render: (r) => formatCurrency(r.siteRate) },
                  { key: 'value', label: 'Value', align: 'right', width: '10%', render: (r) => formatCurrency(r.siteValue) },
                ]
              : []),
          ],
        },
      ],
    };
  }

  async function buildTransitReport() {
    const { data: list } = await listAll(centringApi.listEntries, transitParams());
    return {
      title: 'Centring In Transit',
      filters: transitSite ? [{ label: 'Site', value: siteNameOf(transitSite) }] : [],
      summary: [
        { label: 'Dispatches on the way', value: String(list.length) },
        ...(seesCost ? [{ label: 'Value', value: formatCurrency(list.reduce((sum, e) => sum + (e.totalAmount ?? 0), 0)) }] : []),
      ],
      sections: [
        {
          title: 'In transit',
          rows: list,
          getRowKey: (e) => e.id,
          emptyMessage: 'Nothing is in transit.',
          columns: [
            { key: 'reference', label: 'Dispatch', width: '12%', render: (e) => e.entryNumber },
            { key: 'route', label: 'From → To', width: '20%', render: (e) => `${e.fromSiteName} → ${e.siteName}` },
            { key: 'sent', label: 'Sent', width: '13%', render: (e) => entryDateTime(e) },
            { key: 'vehicle', label: 'Vehicle', width: '15%', render: (e) => vehicleText(e) || '—' },
            { key: 'items', label: 'Items', width: seesCost ? '28%' : '40%', render: (e) => dispatchItems(e) },
            ...(seesCost ? [{ key: 'value', label: 'Value', align: 'right', width: '12%', render: (e) => formatCurrency(e.totalAmount) }] : []),
          ],
        },
      ],
    };
  }

  async function buildMissingReport() {
    const result = await listAll(centringApi.missing, { siteId: missingFilter.siteId || undefined });
    const list = result.data;
    return {
      title: 'Centring Missing Items',
      filters: missingFilter.siteId ? [{ label: 'Site', value: siteNameOf(missingFilter.siteId) }] : [],
      summary: [
        { label: 'Items missing', value: String(list.length) },
        ...(seesCost ? [{ label: 'Value missing', value: formatCurrency(list.reduce((sum, m) => sum + (m.missingValue ?? 0), 0)) }] : []),
      ],
      sections: [
        {
          title: 'Still missing',
          rows: list,
          getRowKey: (m) => m.id,
          emptyMessage: 'Nothing is missing.',
          columns: [
            { key: 'reference', label: 'Dispatch', width: '10%', render: (m) => m.entryNumber },
            { key: 'route', label: 'From → To', width: '16%', render: (m) => `${m.fromSiteName} → ${m.toSiteName}` },
            { key: 'item', label: 'Item', width: '14%', render: (m) => m.itemName },
            { key: 'sent', label: 'Sent / received', align: 'right', width: '11%', render: (m) => `${formatQuantity(m.sentQuantity, m.unit)} / ${formatQuantity(m.receivedQuantity, m.unit)}` },
            { key: 'missing', label: 'Missing', align: 'right', width: '9%', render: (m) => formatQuantity(m.missingQuantity, m.unit) },
            ...(seesCost ? [{ key: 'value', label: 'Value', align: 'right', width: '9%', render: (m) => formatCurrency(m.missingValue) }] : []),
            { key: 'vehicle', label: 'Vehicle', width: '12%', render: (m) => [m.vehicleLabel, m.driverName].filter(Boolean).join(' · ') || '—' },
            { key: 'received', label: 'Received', width: seesCost ? '10%' : '13%', render: (m) => [formatDateOnly(m.receivedDate), m.receivedByName && `by ${m.receivedByName}`].filter(Boolean) },
            { key: 'note', label: 'What happened', width: seesCost ? '9%' : '15%', render: (m) => m.shortageNote || '—' },
          ],
        },
      ],
    };
  }

  // Every row matching the filters, not just this page of them.
  async function buildTransactionsReport() {
    const { data: list } = await listAll(centringApi.transactions, historyParams(history));
    const itemName = history.itemId ? (items.find((i) => String(i.id) === String(history.itemId))?.itemName ?? '—') : null;
    return {
      title: 'Centring Transaction History',
      filters: [
        ...(history.siteId ? [{ label: 'Site', value: siteNameOf(history.siteId) }] : []),
        ...(itemName ? [{ label: 'Item', value: itemName }] : []),
        ...(history.entryType ? [{ label: 'Type', value: ENTRY_TYPES[history.entryType].label }] : []),
        ...(history.dateFrom ? [{ label: 'From', value: formatDateOnly(history.dateFrom) }] : []),
        ...(history.dateTo ? [{ label: 'To', value: formatDateOnly(history.dateTo) }] : []),
      ],
      summary: [
        { label: 'Transactions', value: String(list.length) },
        ...Object.entries(ENTRY_TYPES).map(([type, meta]) => ({ label: meta.label, value: String(list.filter((t) => t.entryType === type).length) })),
      ],
      sections: [
        {
          title: 'Transactions',
          rows: list,
          getRowKey: (t) => t.id,
          emptyMessage: 'No transactions match these filters.',
          columns: [
            { key: 'reference', label: 'Reference', width: seesCost ? '10%' : '11%', render: (t) => t.entryNumber },
            { key: 'type', label: 'Type', width: seesCost ? '8%' : '9%', render: transactionLabel },
            { key: 'item', label: 'Item', width: seesCost ? '12%' : '16%', render: (t) => t.itemName ?? '—' },
            { key: 'site', label: 'Site', width: seesCost ? '10%' : '13%', render: (t) => t.siteName },
            { key: 'details', label: 'Details', width: seesCost ? '12%' : '16%', render: (t) => transactionDetail(t) || '—' },
            { key: 'quantity', label: 'Quantity', align: 'right', width: seesCost ? '8%' : '10%', render: signedQuantity },
            ...(seesCost
              ? [
                  { key: 'rate', label: 'Unit cost (incl. tax)', align: 'right', width: '10%', render: (t) => formatCurrency(t.rate) },
                  { key: 'amount', label: 'Total cost (incl. tax)', align: 'right', width: '11%', render: signedValue },
                ]
              : []),
            { key: 'date', label: 'Date', width: seesCost ? '11%' : '13%', render: (t) => entryDateTime(t) },
            { key: 'by', label: 'By', width: seesCost ? '8%' : '12%', render: (t) => t.createdByName ?? '—' },
          ],
        },
      ],
    };
  }

  const balanceColumns = [
    { key: 'item', label: 'Item', render: (r) => <span className="font-semibold whitespace-nowrap text-steel-900">{r.itemName}</span> },
    { key: 'category', label: 'Category', render: (r) => <span className="whitespace-nowrap">{r.categoryName}</span> },
    { key: 'subCategory', label: 'Sub category', render: (r) => <span className="whitespace-nowrap">{r.subCategoryName}</span> },
    { key: 'site', label: 'Site', render: (r) => <span className="whitespace-nowrap">{r.siteName}</span> },
    { key: 'quantity', label: 'At site', align: 'right', render: (r) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatQuantity(r.siteQuantity, r.unit)}</span> },
    ...(anyIncoming
      ? [
          {
            key: 'incoming',
            label: 'Incoming',
            align: 'right',
            render: (r) =>
              r.siteIncoming > 0 ? (
                <span className="whitespace-nowrap text-warning-600 tabular-nums">+{formatQuantity(r.siteIncoming, r.unit)}</span>
              ) : (
                <span className="text-steel-400">—</span>
              ),
          },
        ]
      : []),
    ...(seesCost
      ? [
          { key: 'rate', label: 'Avg rate', align: 'right', render: (r) => <span className="whitespace-nowrap text-steel-600 tabular-nums">{formatCurrency(r.siteRate)}</span> },
          { key: 'value', label: 'Value', align: 'right', render: (r) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatCurrency(r.siteValue)}</span> },
        ]
      : []),
    {
      key: 'history',
      label: '',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          className="text-sm font-semibold whitespace-nowrap text-brand-600 hover:underline"
          onClick={() => {
            setHistory({ siteId: String(r.siteId), itemId: String(r.id), entryType: '', dateFrom: '', dateTo: '', page: 1 });
            setParams({ tab: 'transactions' }, { replace: true });
          }}
        >
          History
        </button>
      ),
    },
  ];

  const transitColumns = [
    {
      key: 'reference',
      label: 'Dispatch',
      render: (e) => (
        <Link to={`/centring/movements/${e.id}`} className="font-semibold whitespace-nowrap text-brand-600 hover:underline">
          {e.entryNumber}
        </Link>
      ),
    },
    { key: 'route', label: 'From → To', render: (e) => <span className="block max-w-56 min-w-32 whitespace-normal">{`${e.fromSiteName} → ${e.siteName}`}</span> },
    { key: 'sent', label: 'Sent', render: (e) => <EntryDateCell entry={e} by={e.createdByName} /> },
    { key: 'vehicle', label: 'Vehicle', render: (e) => <span className="block max-w-44 min-w-24 text-sm whitespace-normal text-steel-700">{vehicleText(e) || '—'}</span> },
    {
      key: 'items',
      label: 'Items',
      render: (e) => <span className="block max-w-72 min-w-32 text-sm whitespace-normal">{dispatchItems(e)}</span>,
    },
    ...(seesCost ? [{ key: 'value', label: 'Value', align: 'right', render: (e) => <span className="whitespace-nowrap tabular-nums">{formatCurrency(e.totalAmount)}</span> }] : []),
    {
      key: 'action',
      label: '',
      align: 'right',
      render: (e) =>
        canReceive && coversSite(siteIds, e.toSiteId) ? (
          <Link to={`/centring/movements/${e.id}/receive`} className="text-sm font-semibold whitespace-nowrap text-brand-600 hover:underline">
            Receive
          </Link>
        ) : (
          <span className="text-xs whitespace-nowrap text-steel-500">Waiting for {e.siteName}</span>
        ),
    },
  ];

  const missingColumns = [
    {
      key: 'reference',
      label: 'Dispatch',
      render: (m) => (
        <Link to={`/centring/movements/${m.entryId}`} className="font-semibold whitespace-nowrap text-brand-600 hover:underline">
          {m.entryNumber}
        </Link>
      ),
    },
    {
      key: 'route',
      label: 'From → To · Vehicle',
      render: (m) => (
        <div className="flex max-w-48 min-w-28 flex-col whitespace-normal">
          <span>{`${m.fromSiteName} → ${m.toSiteName}`}</span>
          {(m.vehicleLabel || m.driverName) && <span className="text-xs text-steel-500">{[m.vehicleLabel, m.driverName].filter(Boolean).join(' · ')}</span>}
        </div>
      ),
    },
    { key: 'item', label: 'Item', render: (m) => <span className="block max-w-40 min-w-24 font-semibold whitespace-normal text-steel-900">{m.itemName}</span> },
    {
      key: 'counts',
      label: 'Sent / received',
      align: 'right',
      render: (m) => (
        <div className="flex flex-col items-end whitespace-nowrap tabular-nums">
          <span>
            {formatQuantity(m.sentQuantity, m.unit)} / {formatQuantity(m.receivedQuantity, m.unit)}
          </span>
          {m.foundQuantity > 0 && <span className="text-xs text-success-600">{formatQuantity(m.foundQuantity, m.unit)} found later</span>}
        </div>
      ),
    },
    { key: 'missing', label: 'Missing', align: 'right', render: (m) => <span className="font-semibold whitespace-nowrap text-danger-600 tabular-nums">{formatQuantity(m.missingQuantity, m.unit)}</span> },
    ...(seesCost ? [{ key: 'value', label: 'Value', align: 'right', render: (m) => <span className="whitespace-nowrap tabular-nums">{formatCurrency(m.missingValue)}</span> }] : []),
    { key: 'note', label: 'What happened', render: (m) => <span className="block max-w-40 min-w-24 text-sm whitespace-normal text-steel-700">{m.shortageNote || '—'}</span> },
    {
      key: 'received',
      label: 'Received',
      render: (m) => <EntryDateCell entry={{ entryDate: m.receivedDate, createdAt: m.receivedAt }} by={m.receivedByName} />,
    },
  ];

  // Like Inventory's ledger: one row per item moved, each fact in its own column.
  const transactionColumns = [
    {
      key: 'reference',
      label: 'Reference',
      render: (t) => (
        <Link to={`/centring/movements/${t.entryId}`} className="font-semibold whitespace-nowrap text-brand-600 hover:underline">
          {t.entryNumber}
        </Link>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (t) => (t.entryType === 'dispatch' ? <Badge tone={t.leg === 'out' ? 'warning' : 'success'}>{transactionLabel(t)}</Badge> : <EntryTypeBadge type={t.entryType} />),
    },
    { key: 'item', label: 'Item', render: (t) => <span className="block max-w-52 min-w-24 font-semibold whitespace-normal text-steel-900">{t.itemName ?? '—'}</span> },
    { key: 'site', label: 'Site', render: (t) => <span className="block max-w-40 min-w-20 whitespace-normal">{t.siteName}</span> },
    { key: 'details', label: 'Details', render: (t) => <span className="block max-w-48 min-w-24 text-sm whitespace-normal text-steel-700">{transactionDetail(t) || '—'}</span> },
    {
      key: 'quantity',
      label: 'Quantity',
      align: 'right',
      render: (t) => <span className={`font-semibold whitespace-nowrap tabular-nums ${t.quantity < 0 ? 'text-danger-600' : 'text-success-600'}`}>{signedQuantity(t)}</span>,
    },
    ...(seesCost
      ? [
          { key: 'rate', label: 'Unit cost', align: 'right', render: (t) => <span className="whitespace-nowrap text-steel-600 tabular-nums">{formatCurrency(t.rate)}</span> },
          { key: 'amount', label: 'Total cost', align: 'right', render: (t) => <span className="font-semibold whitespace-nowrap tabular-nums">{signedValue(t)}</span> },
        ]
      : []),
    { key: 'date', label: 'Date', render: (t) => <EntryDateCell entry={t} /> },
  ];

  const siteOptions = (
    <>
      <option value="">All sites</option>
      {(sites?.own ?? []).map((s) => (
        <option key={s.id} value={s.id} data-added={s.id}>
          {s.name}
        </option>
      ))}
    </>
  );

  const historyFiltered = history.siteId || history.itemId || history.entryType || history.dateFrom || history.dateTo;
  const buildReport = { balances: buildBalancesReport, transit: buildTransitReport, missing: buildMissingReport, transactions: buildTransactionsReport }[tab];

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <h1 className="text-xl font-semibold text-steel-900">Centring Stock</h1>
          <p className="mt-1 text-steel-500">How much of each item is at each site, what is on the way, what went missing, and every movement.{seesCost ? ' Costs include tax.' : ''}</p>
        </div>
        <PrintReportButton key={tab} buildReport={buildReport} onError={setError} />
      </div>

      <Tabs tabs={TABS} active={tab} onChange={(value) => setParams(value === 'balances' ? {} : { tab: value }, { replace: true })} />

      <Alert tone="error">{error}</Alert>

      {tab === 'balances' && (
        <>
          <FilterBar
            className="sm:grid-cols-3 lg:max-w-4xl"
            activeCount={countActiveFilters(filters, ['siteId', 'categoryId'])}
            onClear={countActiveFilters(filters, ['search', 'siteId', 'categoryId']) ? () => setFilters((f) => resetFilters(f, ['search', 'siteId', 'categoryId'])) : undefined}
            search={<Input placeholder="Search item" value={filters.search} onChange={(e) => setFilter('search', e.target.value)} />}
          >
            <Select aria-label="Site" value={filters.siteId} onChange={(e) => setFilter('siteId', e.target.value)}>
              {siteOptions}
            </Select>
            <Select aria-label="Category" value={filters.categoryId} onChange={(e) => setFilter('categoryId', e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id} data-added={c.id}>
                  {c.categoryName}
                </option>
              ))}
            </Select>
          </FilterBar>

          {data && data.items.length > 0 && (
            <p className="mb-3 text-sm text-steel-600">
              {data.items.length} {data.items.length === 1 ? 'item' : 'items'} at {new Set(rows.map((r) => r.siteId)).size}{' '}
              {new Set(rows.map((r) => r.siteId)).size === 1 ? 'site' : 'sites'}
              {seesCost && (
                <>
                  {' · '}Stock value <span className="font-semibold text-steel-900 tabular-nums">{formatCurrency(data.totalValue)}</span>
                </>
              )}
              {anyIncoming && (
                <>
                  {' · '}
                  <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setParams({ tab: 'transit' }, { replace: true })}>
                    Incoming material is in transit
                  </button>
                </>
              )}
            </p>
          )}

          <div className="rounded border border-steel-200 bg-surface">
            {!data ? (
              <Spinner label="Loading stock" />
            ) : (
              <Table
                columns={balanceColumns}
                rows={rows}
                getRowKey={(r) => r.key}
                emptyMessage={filters.search || filters.siteId || filters.categoryId ? 'No stock matches these filters.' : 'No centring stock yet. Record a purchase to begin.'}
              />
            )}
          </div>
        </>
      )}

      {tab === 'transit' && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:max-w-4xl">
            <Select aria-label="Site" value={transitSite} onChange={(e) => setTransitSite(e.target.value)}>
              {siteOptions}
            </Select>
          </div>
          <p className="mb-3 text-sm text-steel-600">Material that has left one site and not yet been received at the other. It counts at neither site until it is received.</p>
          <div className="rounded border border-steel-200 bg-surface">
            {!transit ? (
              <Spinner label="Loading dispatches in transit" />
            ) : (
              <Table columns={transitColumns} rows={transit} getRowKey={(e) => e.id} emptyMessage="Nothing is in transit." />
            )}
          </div>
        </>
      )}

      {tab === 'missing' && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:max-w-4xl">
            <Select aria-label="Site" value={missingFilter.siteId} onChange={(e) => setMissingFilter({ siteId: e.target.value, page: 1 })}>
              {siteOptions}
            </Select>
          </div>
          <p className="mb-3 text-sm text-steel-600">
            Material that was dispatched but did not arrive, and has not been found since.
            {seesCost && missing?.totals?.value > 0 && (
              <>
                {' '}
                Worth <span className="font-semibold text-steel-900 tabular-nums">{formatCurrency(missing.totals.value)}</span>.
              </>
            )}{' '}
            Open the dispatch to mark material found.
          </p>
          <div className="rounded border border-steel-200 bg-surface">
            {!missing ? (
              <Spinner label="Loading missing items" />
            ) : (
              <>
                <Table columns={missingColumns} rows={missing.data} getRowKey={(m) => m.id} emptyMessage="Nothing is missing." />
                <Pagination
                  page={missing.pagination.page}
                  pages={missing.pagination.pages}
                  total={missing.pagination.total}
                  pageSize={missing.pagination.limit}
                  showPageNumbers
                  onPageChange={(page) => setMissingFilter((f) => ({ ...f, page }))}
                />
              </>
            )}
          </div>
        </>
      )}

      {tab === 'transactions' && (
        <>
          <FilterBar
            className="sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            activeCount={countActiveFilters(history, ['siteId', 'itemId', 'entryType', 'dateFrom', 'dateTo'])}
            onClear={countActiveFilters(history, ['siteId', 'itemId', 'entryType', 'dateFrom', 'dateTo']) ? () => setHistory((f) => resetFilters(f, ['siteId', 'itemId', 'entryType', 'dateFrom', 'dateTo'])) : undefined}
          >
            <Select aria-label="Site" value={history.siteId} onChange={(e) => setHistoryFilter('siteId', e.target.value)}>
              {siteOptions}
            </Select>
            <Select aria-label="Item" value={history.itemId} onChange={(e) => setHistoryFilter('itemId', e.target.value)}>
              <option value="">All items</option>
              {items.map((i) => (
                <option key={i.id} value={i.id} data-added={i.id}>
                  {i.itemName}
                </option>
              ))}
            </Select>
            <Select aria-label="Type" value={history.entryType} onChange={(e) => setHistoryFilter('entryType', e.target.value)}>
              <option value="">All types</option>
              {Object.entries(ENTRY_TYPES).map(([type, meta]) => (
                <option key={type} value={type}>
                  {meta.label}
                </option>
              ))}
            </Select>
            <FilterDate label="From" aria-label="From date" title="From date" value={history.dateFrom} max={history.dateTo || undefined} onChange={(e) => setHistoryFilter('dateFrom', e.target.value)} />
            <FilterDate label="To" aria-label="To date" title="To date" value={history.dateTo} min={history.dateFrom || undefined} onChange={(e) => setHistoryFilter('dateTo', e.target.value)} />
          </FilterBar>

          <div className="rounded border border-steel-200 bg-surface">
            {!transactions ? (
              <Spinner label="Loading transaction history" />
            ) : (
              <>
                <Table
                  columns={transactionColumns}
                  rows={transactions.data}
                  getRowKey={(t) => t.id}
                  emptyMessage={historyFiltered ? 'No transactions match these filters.' : 'No transactions yet. Record a purchase to begin.'}
                />
                <Pagination
                  page={transactions.pagination.page}
                  pages={transactions.pagination.pages}
                  total={transactions.pagination.total}
                  pageSize={transactions.pagination.limit}
                  showPageNumbers
                  onPageChange={(page) => setHistory((h) => ({ ...h, page }))}
                />
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
