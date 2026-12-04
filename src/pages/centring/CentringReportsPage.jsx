import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { centringApi } from '../../api/client';
import { Alert, Select, Spinner, Table, FilterDate } from '../../components/ui';
import PrintReportButton from '../../components/PrintReport';
import { formatQuantity, useCentringSites } from '../../components/centring/centringCommon';
import { formatCurrency, formatDateOnly } from '../../config/fuel';
import { breakable } from '../../utils/amount';

const money = (value, strong = false) =>
  value === 0 ? <span className="text-steel-400">—</span> : <span className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold text-steel-900' : ''}`}>{formatCurrency(value)}</span>;

function Summary({ items }) {
  return (
    <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded border border-steel-200 bg-surface px-4 py-3 sm:gap-4 sm:px-5 sm:py-4 lg:grid-cols-5">
      {items.map(([label, value, detail]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
          <dd className="mt-1 text-base font-semibold text-steel-900 tabular-nums sm:text-lg">{breakable(value)}</dd>
          <dd className="mt-0.5 text-xs text-steel-500">{breakable(detail)}</dd>
        </div>
      ))}
    </dl>
  );
}

const SITE_FIELDS = [
  ['openingValue', 'Opening value'],
  ['purchased', 'Purchased'],
  ['received', 'Received'],
  ['dispatched', 'Dispatched'],
  ['scrapped', 'Scrapped'],
  ['consumed', 'Used at work'],
  ['netLoss', 'Lost / adjusted'],
  ['closingValue', 'Closing value'],
];

export default function CentringReportsPage() {
  const sites = useCentringSites();
  const [filters, setFilters] = useState({ siteId: '', dateFrom: '', dateTo: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    centringApi
      .reports({ siteId: filters.siteId || undefined, dateFrom: filters.dateFrom || undefined, dateTo: filters.dateTo || undefined })
      .then((r) => !cancelled && setData(r.data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  const period = filters.dateFrom || filters.dateTo ? 'In the chosen period' : 'All time';
  const openingDetail = filters.dateFrom ? `Held at the sites before ${formatDateOnly(filters.dateFrom)}` : 'Choose a From date to see it';
  const closingDetail = filters.dateTo ? `Held at the sites on ${formatDateOnly(filters.dateTo)}` : 'Held at the sites today';

  const siteColumns = [
    { key: 'site', label: 'Site', render: (r) => <span className={r.isTotal ? 'font-semibold text-steel-900' : 'whitespace-nowrap'}>{r.siteName}</span> },
    ...SITE_FIELDS.map(([key, label]) => ({ key, label, align: 'right', render: (r) => money(r[key], r.isTotal || key === 'closingValue') })),
  ];
  const scrapColumns = [
    { key: 'site', label: 'Site', render: (r) => <span className={r.isTotal ? 'font-semibold text-steel-900' : 'whitespace-nowrap'}>{r.siteName}</span> },
    { key: 'entries', label: 'Scrap entries', align: 'right', render: (r) => <span className="tabular-nums">{r.entries}</span> },
    { key: 'cost', label: 'Cost written off', align: 'right', render: (r) => money(r.cost, r.isTotal) },
    { key: 'scrapValue', label: 'Scrap value', align: 'right', render: (r) => money(r.scrapValue, r.isTotal) },
    { key: 'loss', label: 'Loss', align: 'right', render: (r) => money(r.loss, true) },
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
    { key: 'route', label: 'From → To', render: (m) => <span className="block max-w-56 min-w-28 whitespace-normal">{`${m.fromSiteName} → ${m.toSiteName}`}</span> },
    { key: 'item', label: 'Item', render: (m) => <span className="block max-w-48 min-w-24 whitespace-normal">{m.itemName}</span> },
    { key: 'short', label: 'Short', align: 'right', render: (m) => <span className="whitespace-nowrap tabular-nums">{formatQuantity(m.shortQuantity, m.unit)}</span> },
    {
      key: 'missing',
      label: 'Still missing',
      align: 'right',
      render: (m) => (
        <div className="flex flex-col items-end whitespace-nowrap tabular-nums">
          {m.missingQuantity > 0 ? <span className="font-semibold text-danger-600">{formatQuantity(m.missingQuantity, m.unit)}</span> : <span className="text-steel-400">—</span>}
          {m.foundQuantity > 0 && <span className="text-xs text-success-600">{formatQuantity(m.foundQuantity, m.unit)} found later</span>}
        </div>
      ),
    },
    { key: 'value', label: 'Value', align: 'right', render: (m) => money(m.missingValue) },
    { key: 'vehicle', label: 'Vehicle', render: (m) => <span className="block max-w-36 min-w-20 text-sm whitespace-normal text-steel-700">{[m.vehicleLabel, m.driverName].filter(Boolean).join(' · ') || '—'}</span> },
    { key: 'received', label: 'Received', render: (m) => <span className="whitespace-nowrap">{formatDateOnly(m.receivedDate)}</span> },
  ];
  // Issue and return, in quantities: bought, issued to workers and returned in the period; with workers and in store now.
  const qty = (value, unit, strong = false) =>
    value === 0 ? <span className="text-steel-400">—</span> : <span className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold text-steel-900' : ''}`}>{formatQuantity(value, unit)}</span>;
  const issueColumns = [
    { key: 'site', label: 'Site', render: (r) => <span className="block max-w-40 min-w-24 whitespace-normal">{r.siteName}</span> },
    { key: 'item', label: 'Item', render: (r) => <span className="block max-w-48 min-w-24 font-semibold whitespace-normal text-steel-900">{r.itemName}</span> },
    { key: 'purchased', label: 'Purchased', align: 'right', render: (r) => qty(r.purchased, r.unit) },
    { key: 'issued', label: 'Issued', align: 'right', render: (r) => qty(r.issued, r.unit) },
    { key: 'returned', label: 'Returned', align: 'right', render: (r) => qty(r.returned, r.unit) },
    { key: 'used', label: 'Used', align: 'right', render: (r) => qty(r.used, r.unit) },
    { key: 'damaged', label: 'Damaged', align: 'right', render: (r) => qty(r.damaged, r.unit) },
    { key: 'lost', label: 'Lost', align: 'right', render: (r) => qty(r.lost, r.unit) },
    { key: 'withWorkers', label: 'With workers now', align: 'right', render: (r) => qty(r.withWorkers, r.unit, true) },
    { key: 'inStore', label: 'In store now', align: 'right', render: (r) => qty(r.inStore, r.unit, true) },
  ];
  const supplierColumns = [
    { key: 'supplierName', label: 'Supplier', render: (r) => <span className="font-semibold text-steel-900">{r.supplierName}</span> },
    { key: 'bills', label: 'Purchases', align: 'right', render: (r) => <span className="tabular-nums">{r.bills}</span> },
    { key: 'amount', label: 'Amount incl. tax', align: 'right', render: (r) => money(r.amount, true) },
  ];

  const rows = data ? [...data.sites, ...(data.sites.length > 1 ? [{ ...data.totals, siteId: 'total', siteName: 'All sites', isTotal: true }] : [])] : [];
  const scrapRows = data ? [...data.scrap, ...(data.scrap.length > 1 ? [{ ...data.scrapTotals, entries: data.scrap.reduce((n, r) => n + r.entries, 0), siteId: 'total', siteName: 'All sites', isTotal: true }] : [])] : [];
  const siteLabel = filters.siteId ? (sites?.own.find((s) => String(s.id) === String(filters.siteId))?.name ?? '—') : null;

  // The printed report is the same as the screen, as plain text.
  async function buildPrintReport() {
    const report = (await centringApi.reports({ siteId: filters.siteId || undefined, dateFrom: filters.dateFrom || undefined, dateTo: filters.dateTo || undefined })).data;
    const amount = (value) => (value === 0 ? '—' : formatCurrency(value));
    return {
      title: 'Centring Reports',
      filters: [
        ...(siteLabel ? [{ label: 'Site', value: siteLabel }] : []),
        ...(filters.dateFrom ? [{ label: 'From', value: formatDateOnly(filters.dateFrom) }] : []),
        ...(filters.dateTo ? [{ label: 'To', value: formatDateOnly(filters.dateTo) }] : []),
      ],
      summary: [
        { label: 'Opening value', value: formatCurrency(report.totals.openingValue) },
        { label: 'Purchased', value: formatCurrency(report.totals.purchased) },
        { label: 'Scrap loss', value: formatCurrency(report.scrapTotals.loss) },
        { label: 'Missing value', value: formatCurrency(report.missingTotals.stillMissingValue) },
        { label: 'Closing value', value: formatCurrency(report.totals.closingValue) },
      ],
      sections: [
        {
          title: 'By site',
          rows: report.sites,
          getRowKey: (r) => r.siteId,
          emptyMessage: 'Nothing recorded yet.',
          columns: [
            { key: 'site', label: 'Site', width: '12%', render: (r) => r.siteName },
            ...SITE_FIELDS.map(([key, label]) => ({ key, label, align: 'right', width: '11%', render: (r) => (key === 'closingValue' ? formatCurrency(r[key]) : amount(r[key])) })),
          ],
        },
        {
          title: 'Scrap by site',
          rows: report.scrap,
          getRowKey: (r) => r.siteId,
          emptyMessage: 'No scrap in this period.',
          columns: [
            { key: 'site', label: 'Site', width: '28%', render: (r) => r.siteName },
            { key: 'entries', label: 'Scrap entries', align: 'right', width: '12%', render: (r) => String(r.entries) },
            { key: 'cost', label: 'Cost written off', align: 'right', width: '20%', render: (r) => formatCurrency(r.cost) },
            { key: 'scrapValue', label: 'Scrap value', align: 'right', width: '20%', render: (r) => formatCurrency(r.scrapValue) },
            { key: 'loss', label: 'Loss', align: 'right', width: '20%', render: (r) => formatCurrency(r.loss) },
          ],
        },
        {
          title: 'Missing on dispatches',
          rows: report.missing,
          getRowKey: (m) => m.id,
          emptyMessage: 'Nothing went missing in this period.',
          columns: [
            { key: 'reference', label: 'Dispatch', width: '11%', render: (m) => m.entryNumber },
            { key: 'route', label: 'From → To', width: '18%', render: (m) => `${m.fromSiteName} → ${m.toSiteName}` },
            { key: 'item', label: 'Item', width: '16%', render: (m) => m.itemName },
            { key: 'short', label: 'Short', align: 'right', width: '9%', render: (m) => formatQuantity(m.shortQuantity, m.unit) },
            { key: 'found', label: 'Found later', align: 'right', width: '9%', render: (m) => (m.foundQuantity > 0 ? formatQuantity(m.foundQuantity, m.unit) : '—') },
            { key: 'missing', label: 'Still missing', align: 'right', width: '9%', render: (m) => (m.missingQuantity > 0 ? formatQuantity(m.missingQuantity, m.unit) : '—') },
            { key: 'value', label: 'Value', align: 'right', width: '10%', render: (m) => amount(m.missingValue) },
            { key: 'vehicle', label: 'Vehicle', width: '10%', render: (m) => [m.vehicleLabel, m.driverName].filter(Boolean).join(' · ') || '—' },
            { key: 'received', label: 'Received', width: '8%', render: (m) => formatDateOnly(m.receivedDate) },
          ],
        },
        {
          title: 'Issue & return',
          rows: report.issueReturn,
          getRowKey: (r) => r.id,
          emptyMessage: 'Nothing issued to workers in this period.',
          columns: [
            { key: 'site', label: 'Site', width: '13%', render: (r) => r.siteName },
            { key: 'item', label: 'Item', width: '15%', render: (r) => r.itemName },
            ...[
              ['purchased', 'Purchased'],
              ['issued', 'Issued'],
              ['returned', 'Returned'],
              ['used', 'Used'],
              ['damaged', 'Damaged'],
              ['lost', 'Lost'],
              ['withWorkers', 'With workers now'],
              ['inStore', 'In store now'],
            ].map(([key, label]) => ({ key, label, align: 'right', width: '9%', render: (r) => (r[key] === 0 ? '—' : formatQuantity(r[key], r.unit)) })),
          ],
        },
        {
          title: 'Purchases by supplier',
          rows: report.suppliers,
          getRowKey: (r) => r.supplierId,
          emptyMessage: 'No purchases in this period.',
          columns: [
            { key: 'supplier', label: 'Supplier', width: '60%', render: (r) => r.supplierName },
            { key: 'bills', label: 'Purchases', align: 'right', width: '15%', render: (r) => String(r.bills) },
            { key: 'amount', label: 'Amount incl. tax', align: 'right', width: '25%', render: (r) => formatCurrency(r.amount) },
          ],
        },
      ],
    };
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <h1 className="text-xl font-semibold text-steel-900">Centring Reports</h1>
          <p className="mt-1 text-steel-500">What each site held, bought, received, dispatched, scrapped and lost; what went missing on the way; and what scrap was worth.</p>
        </div>
        <PrintReportButton buildReport={buildPrintReport} onError={setError} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-w-4xl max-sm:[&>:not(label)]:col-span-2">
        <Select aria-label="Site" value={filters.siteId} onChange={set('siteId')}>
          <option value="">All sites</option>
          {(sites?.own ?? []).map((s) => (
            <option key={s.id} value={s.id} data-added={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
        <FilterDate label="From" aria-label="From date" placeholder="From date" value={filters.dateFrom} onChange={set('dateFrom')} />
        <FilterDate label="To" aria-label="To date" placeholder="To date" value={filters.dateTo} onChange={set('dateTo')} />
      </div>

      <Alert tone="error">{error}</Alert>

      {!data ? (
        <Spinner label="Loading reports" />
      ) : (
        <>
          <Summary
            items={[
              ['Opening value', formatCurrency(data.totals.openingValue), openingDetail],
              ['Purchased', formatCurrency(data.totals.purchased), period],
              ['Scrap loss', formatCurrency(data.scrapTotals.loss), `Cost ${formatCurrency(data.scrapTotals.cost)} − scrap value ${formatCurrency(data.scrapTotals.scrapValue)}`],
              ['Missing', formatCurrency(data.missingTotals.stillMissingValue), `Still missing, of ${formatCurrency(data.missingTotals.shortValue)} short on arrival · ${period.toLowerCase()}`],
              ['Closing value', formatCurrency(data.totals.closingValue), closingDetail],
            ]}
          />
          <h2 className="mb-2 text-sm font-semibold text-steel-900">By site</h2>
          <div className="mb-2 rounded border border-steel-200 bg-surface">
            <Table columns={siteColumns} rows={rows} getRowKey={(r) => r.siteId} emptyMessage="Nothing recorded yet." />
          </div>
          <p className="mb-6 text-xs text-steel-500">
            Each site&apos;s material is valued at that site&apos;s own average rate (incl. tax); a dispatch moves at the sending site&apos;s rate. For every site: Opening + Purchased + Received −
            Dispatched − Scrapped − Used at work − Lost = Closing. Material in transit or missing is at no site.
          </p>

          <h2 className="mb-2 text-sm font-semibold text-steel-900">Scrap by site</h2>
          <div className="mb-6 rounded border border-steel-200 bg-surface">
            <Table columns={scrapColumns} rows={scrapRows} getRowKey={(r) => r.siteId} emptyMessage="No scrap in this period." />
          </div>

          <h2 className="mb-2 text-sm font-semibold text-steel-900">Missing on dispatches</h2>
          <div className="mb-6 rounded border border-steel-200 bg-surface">
            <Table columns={missingColumns} rows={data.missing} getRowKey={(m) => m.id} emptyMessage="Nothing went missing in this period." />
          </div>

          <h2 className="mb-2 text-sm font-semibold text-steel-900">Issue &amp; return</h2>
          <div className="mb-2 rounded border border-steel-200 bg-surface">
            <Table columns={issueColumns} rows={data.issueReturn} getRowKey={(r) => r.id} emptyMessage="Nothing issued to workers in this period." />
          </div>
          <p className="mb-6 text-xs text-steel-500">
            Quantities. Purchased, issued and returned are for the chosen period; with workers and in store are as of now. Material with the workers is still the site&apos;s, so it is in the values above.
          </p>

          <h2 className="mb-2 text-sm font-semibold text-steel-900">Purchases by supplier</h2>
          <div className="rounded border border-steel-200 bg-surface">
            <Table columns={supplierColumns} rows={data.suppliers} getRowKey={(r) => r.supplierId} emptyMessage="No purchases in this period." />
          </div>
        </>
      )}
    </div>
  );
}
