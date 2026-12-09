import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { centringApi } from '../../api/client';
import { Alert, Select, Spinner, Tabs, FilterDate, PageTitle, SummaryTiles, SummaryTile } from '../../components/ui';
import ReportTable from '../../components/ReportTable';
import PrintReportButton from '../../components/PrintReport';
import { useAuth } from '../../context/AuthContext';
import { formatQuantity, useCentringSites } from '../../components/centring/centringCommon';
import { firstOfMonthDateOnly, formatCurrency, formatDateOnly, todayDateOnly } from '../../config/fuel';

// Laid out like Inventory Reports: one tab per report, its totals as tiles, then its tables, each searchable and sortable.
const TABS = [
  { value: 'register', label: 'Stock register' },
  { value: 'issues', label: 'Issue & return' },
  { value: 'purchases', label: 'Purchases' },
  { value: 'scrap', label: 'Scrap' },
  { value: 'missing', label: 'Missing' },
];

const muted = <span className="text-steel-300">—</span>;
const money = (value, strong = false) =>
  value === 0 ? muted : <span className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold text-steel-900' : ''}`}>{formatCurrency(value)}</span>;
const qty = (value, unit, strong = false) =>
  value === 0 ? muted : <span className={`whitespace-nowrap tabular-nums ${strong ? 'font-semibold text-steel-900' : ''}`}>{formatQuantity(value, unit)}</span>;

function Summary({ items }) {
  return (
    <SummaryTiles>
      {items.map(([label, value, detail]) => (
        <SummaryTile key={label} label={label} value={value} detail={detail} />
      ))}
    </SummaryTiles>
  );
}

function Note({ children }) {
  return <p className="mt-2 text-xs text-steel-500">{children}</p>;
}

// Quantities of items counted in different units are added up per unit, e.g. "20 Nos + 5 Sqm".
function totalByUnit(rows, key) {
  const totals = new Map();
  for (const r of rows) if (r[key]) totals.set(r.unit, (totals.get(r.unit) ?? 0) + Number(r[key]));
  if (!totals.size) return '0';
  return [...totals].map(([unit, total]) => formatQuantity(Math.round(total * 1000) / 1000, unit)).join(' + ');
}

const centringRowKey = (noun, field) => (r) => `${noun}-${r[field]}`;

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

function RegisterReport({ data, filters }) {
  const t = data.totals;
  const columns = [
    { key: 'site', label: 'Site', sortable: true, wrap: true, sortValue: (r) => r.siteName ?? '', render: (r) => <span className="font-semibold text-steel-900">{r.siteName}</span> },
    ...SITE_FIELDS.map(([key, label]) => ({ key, label, sortable: true, align: 'right', sortValue: (r) => r[key], render: (r) => money(r[key], key === 'closingValue') })),
  ];
  return (
    <>
      <Summary
        items={[
          ['Opening stock value', formatCurrency(t.openingValue), filters.dateFrom ? `At start of ${formatDateOnly(filters.dateFrom)}` : 'Before the first record'],
          ['Purchased', formatCurrency(t.purchased), 'Bought into the sites'],
          ['Used at work', formatCurrency(t.consumed), 'Used up on the job'],
          ['Closing stock value', formatCurrency(t.closingValue), filters.dateTo ? `At end of ${formatDateOnly(filters.dateTo)}` : 'All records to date'],
        ]}
      />
      <ReportTable
        title="Stock by site"
        noun="site"
        getRowKey={centringRowKey('site', 'siteId')}
        rows={data.sites}
        columns={columns}
        searchText={(r) => r.siteName ?? ''}
        defaultSort={{ field: 'closingValue', direction: 'desc' }}
        emptyMessage="No stock or movements in this period."
      />
      <Note>
        Material is valued at the rate (incl. tax) of the purchase batch it came from; a dispatch moves at the rates of the batches it took. For every site: Opening + Purchased + Received −
        Dispatched − Scrapped − Used at work − Lost = Closing. Material in transit or missing is at no site.
      </Note>
    </>
  );
}

function IssueReturnReport({ data }) {
  const rows = data.issueReturn;
  const quantityColumn = (key, label, strong = false) => ({ key, label, sortable: true, align: 'right', sortValue: (r) => r[key], render: (r) => qty(r[key], r.unit, strong) });
  const columns = [
    { key: 'item', label: 'Item', sortable: true, wrap: true, sortValue: (r) => r.itemName ?? '', render: (r) => <span className="block min-w-32 font-semibold text-steel-900">{r.itemName}</span> },
    { key: 'site', label: 'Site', sortable: true, wrap: true, sortValue: (r) => r.siteName ?? '', render: (r) => <span className="block min-w-24">{r.siteName}</span> },
    quantityColumn('purchased', 'Purchased'),
    quantityColumn('issued', 'Issued'),
    quantityColumn('returned', 'Returned'),
    quantityColumn('used', 'Used'),
    quantityColumn('damaged', 'Damaged'),
    quantityColumn('lost', 'Lost'),
    quantityColumn('withWorkers', 'With workers now', true),
    quantityColumn('inStore', 'In store now', true),
  ];
  return (
    <>
      <Summary
        items={[
          ['Issued to workers', totalByUnit(rows, 'issued')],
          ['Returned', totalByUnit(rows, 'returned'), 'Back to store in good order'],
          ['Used, damaged or lost', totalByUnit(rows.map((r) => ({ unit: r.unit, gone: r.used + r.damaged + r.lost })), 'gone'), 'Reported on returns'],
          ['With workers now', totalByUnit(rows, 'withWorkers'), 'Still out on the job'],
        ]}
      />
      <ReportTable
        title="Issue & return by item"
        noun="item"
        getRowKey={centringRowKey('item', 'id')}
        rows={rows}
        columns={columns}
        searchText={(r) => `${r.itemName ?? ''} ${r.siteName ?? ''}`}
        defaultSort={{ field: 'withWorkers', direction: 'desc' }}
        emptyMessage="Nothing issued to workers in this period."
      />
      <Note>
        Quantities. Purchased, issued and returned are for the chosen period; with workers and in store are as of now. Material with the workers is still the site&apos;s, so it is in the stock values.
      </Note>
    </>
  );
}

function PurchaseReport({ data }) {
  const rows = data.suppliers;
  const columns = [
    { key: 'supplierName', label: 'Supplier', sortable: true, wrap: true, sortValue: (r) => r.supplierName ?? '', render: (r) => <span className="font-semibold text-steel-900">{r.supplierName}</span> },
    { key: 'bills', label: 'Purchases', sortable: true, align: 'right', sortValue: (r) => r.bills, render: (r) => <span className="tabular-nums">{r.bills}</span> },
    { key: 'amount', label: 'Total (incl. tax)', sortable: true, align: 'right', sortValue: (r) => r.amount, render: (r) => money(r.amount, true) },
  ];
  return (
    <>
      <Summary
        items={[
          ['Purchases received', String(rows.reduce((n, r) => n + r.bills, 0))],
          ['Suppliers', String(rows.length)],
          ['Total cost', formatCurrency(rows.reduce((sum, r) => sum + r.amount, 0)), 'Including tax'],
        ]}
      />
      <ReportTable
        title="By supplier"
        noun="supplier"
        getRowKey={centringRowKey('supplier', 'supplierId')}
        rows={rows}
        columns={columns}
        searchText={(r) => r.supplierName ?? ''}
        defaultSort={{ field: 'amount', direction: 'desc' }}
        emptyMessage="No purchases in this period."
      />
    </>
  );
}

function ScrapReport({ data }) {
  const t = data.scrapTotals;
  const columns = [
    { key: 'site', label: 'Site', sortable: true, wrap: true, sortValue: (r) => r.siteName ?? '', render: (r) => <span className="font-semibold text-steel-900">{r.siteName}</span> },
    { key: 'entries', label: 'Scrap entries', sortable: true, align: 'right', sortValue: (r) => r.entries, render: (r) => <span className="tabular-nums">{r.entries}</span> },
    { key: 'cost', label: 'Cost written off', sortable: true, align: 'right', sortValue: (r) => r.cost, render: (r) => money(r.cost) },
    { key: 'scrapValue', label: 'Scrap value', sortable: true, align: 'right', sortValue: (r) => r.scrapValue, render: (r) => money(r.scrapValue) },
    { key: 'loss', label: 'Loss', sortable: true, align: 'right', sortValue: (r) => r.loss, render: (r) => money(r.loss, true) },
  ];
  return (
    <>
      <Summary
        items={[
          ['Scrap entries', String(data.scrap.reduce((n, r) => n + r.entries, 0))],
          ['Cost written off', formatCurrency(t.cost), 'At purchase batch rates'],
          ['Scrap value', formatCurrency(t.scrapValue), 'Recovered on sale'],
          ['Scrap loss', formatCurrency(t.loss), 'Cost less scrap value'],
        ]}
      />
      <ReportTable
        title="Scrap by site"
        noun="site"
        getRowKey={centringRowKey('site', 'siteId')}
        rows={data.scrap}
        columns={columns}
        searchText={(r) => r.siteName ?? ''}
        defaultSort={{ field: 'loss', direction: 'desc' }}
        emptyMessage="No scrap in this period."
      />
    </>
  );
}

function MissingReport({ data }) {
  const t = data.missingTotals;
  const columns = [
    {
      key: 'reference',
      label: 'Dispatch',
      sortable: true,
      sortValue: (m) => m.entryNumber ?? '',
      render: (m) => (
        <Link to={`/centring/movements/${m.entryId}`} className="font-semibold whitespace-nowrap text-brand-600 hover:underline">
          {m.entryNumber}
        </Link>
      ),
    },
    {
      key: 'route',
      label: 'From → To',
      sortable: true,
      wrap: true,
      sortValue: (m) => `${m.fromSiteName} ${m.toSiteName}`,
      render: (m) => <span className="block max-w-56 min-w-28 whitespace-normal">{`${m.fromSiteName} → ${m.toSiteName}`}</span>,
    },
    { key: 'item', label: 'Item', sortable: true, wrap: true, sortValue: (m) => m.itemName ?? '', render: (m) => <span className="block max-w-48 min-w-24 whitespace-normal">{m.itemName}</span> },
    { key: 'short', label: 'Short', sortable: true, align: 'right', sortValue: (m) => m.shortQuantity, render: (m) => qty(m.shortQuantity, m.unit) },
    {
      key: 'missing',
      label: 'Still missing',
      sortable: true,
      align: 'right',
      sortValue: (m) => m.missingQuantity,
      render: (m) => (
        <div className="flex flex-col items-end whitespace-nowrap tabular-nums">
          {m.missingQuantity > 0 ? <span className="font-semibold text-danger-600">{formatQuantity(m.missingQuantity, m.unit)}</span> : muted}
          {m.foundQuantity > 0 && <span className="text-xs text-success-600">{formatQuantity(m.foundQuantity, m.unit)} found later</span>}
        </div>
      ),
    },
    { key: 'value', label: 'Value', sortable: true, align: 'right', sortValue: (m) => m.missingValue, render: (m) => money(m.missingValue) },
    {
      key: 'vehicle',
      label: 'Vehicle',
      wrap: true,
      render: (m) => <span className="block max-w-36 min-w-20 whitespace-normal text-steel-700">{[m.vehicleLabel, m.driverName].filter(Boolean).join(' · ') || '—'}</span>,
    },
    { key: 'received', label: 'Received', sortable: true, sortValue: (m) => m.receivedDate ?? '', render: (m) => <span className="whitespace-nowrap">{formatDateOnly(m.receivedDate)}</span> },
  ];
  return (
    <>
      <Summary
        items={[
          ['Dispatch lines short', String(t.lines)],
          ['Short on arrival', formatCurrency(t.shortValue), 'At the value when sent'],
          ['Found later', formatCurrency(Math.max(0, Math.round((t.shortValue - t.stillMissingValue) * 100) / 100))],
          ['Still missing', formatCurrency(t.stillMissingValue), 'Not found yet'],
        ]}
      />
      <ReportTable
        title="Missing on dispatches"
        noun="line"
        getRowKey={centringRowKey('missing', 'id')}
        rows={data.missing}
        columns={columns}
        searchText={(m) => `${m.entryNumber} ${m.fromSiteName} ${m.toSiteName} ${m.itemName ?? ''} ${m.vehicleLabel ?? ''} ${m.driverName ?? ''}`}
        defaultSort={{ field: 'value', direction: 'desc' }}
        emptyMessage="Nothing went missing in this period."
      />
    </>
  );
}

export default function CentringReportsPage() {
  const { canPickSite } = useAuth();
  const sites = useCentringSites();
  const [tab, setTab] = useState('register');
  const [filters, setFilters] = useState({ dateFrom: firstOfMonthDateOnly(), dateTo: todayDateOnly(), siteId: '' });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  // One request brings every report, so switching tabs needs no reload.
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    centringApi
      .reports({ siteId: filters.siteId || undefined, dateFrom: filters.dateFrom || undefined, dateTo: filters.dateTo || undefined })
      .then((r) => !cancelled && setData(r.data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const siteLabel = filters.siteId ? (sites?.own.find((s) => String(s.id) === String(filters.siteId))?.name ?? '—') : null;

  // The printed report has every report of the page, as plain text.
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
          title: 'Stock by site',
          rows: report.sites,
          getRowKey: (r) => r.siteId,
          emptyMessage: 'No stock or movements in this period.',
          columns: [
            { key: 'site', label: 'Site', width: '12%', render: (r) => r.siteName },
            ...SITE_FIELDS.map(([key, label]) => ({ key, label, align: 'right', width: '11%', render: (r) => (key === 'closingValue' ? formatCurrency(r[key]) : amount(r[key])) })),
          ],
        },
        {
          title: 'Issue & return',
          rows: report.issueReturn,
          getRowKey: (r) => r.id,
          emptyMessage: 'Nothing issued to workers in this period.',
          columns: [
            { key: 'item', label: 'Item', width: '15%', render: (r) => r.itemName },
            { key: 'site', label: 'Site', width: '13%', render: (r) => r.siteName },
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
            { key: 'amount', label: 'Total (incl. tax)', align: 'right', width: '25%', render: (r) => formatCurrency(r.amount) },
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
      ],
    };
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <PageTitle className="text-xl font-semibold text-steel-900">Centring Reports</PageTitle>
          <p className="mt-1 text-steel-500">Stock value, issue and return, purchase cost, scrap and missing material for any period.</p>
        </div>
        <PrintReportButton buildReport={buildPrintReport} onError={setError} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-3 max-sm:[&>:not(label)]:col-span-2">
        <FilterDate
          label="From"
          aria-label="From date"
          title="From date"
          value={filters.dateFrom}
          max={filters.dateTo || undefined}
          onChange={(e) => setFilters((f) => ({ ...f, dateFrom: e.target.value }))}
        />
        <FilterDate
          label="To"
          aria-label="To date"
          title="To date"
          value={filters.dateTo}
          min={filters.dateFrom || undefined}
          max={todayDateOnly()}
          onChange={(e) => setFilters((f) => ({ ...f, dateTo: e.target.value }))}
        />
        {canPickSite && (
          <Select aria-label="Site" value={filters.siteId} onChange={(e) => setFilters((f) => ({ ...f, siteId: e.target.value }))}>
            <option value="">All sites</option>
            {(sites?.own ?? []).map((s) => (
              <option key={s.id} value={s.id} data-added={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      <Alert tone="error">{error}</Alert>
      {!data && !error && <Spinner label="Loading report" />}
      {data && tab === 'register' && <RegisterReport data={data} filters={filters} />}
      {data && tab === 'issues' && <IssueReturnReport data={data} />}
      {data && tab === 'purchases' && <PurchaseReport data={data} />}
      {data && tab === 'scrap' && <ScrapReport data={data} />}
      {data && tab === 'missing' && <MissingReport data={data} />}
    </div>
  );
}
