import { useEffect, useState } from 'react';
import { siteFuelStockApi } from '../../api/client';
import { Alert, Badge, Button, Field, Input, Modal, Pagination, Select, Spinner, Table, Tabs, FilterBar, countActiveFilters, FilterDate, resetFilters } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { ENTRY_TYPE, STORABLE_FUEL_TYPES, formatCurrency, formatDateOnly, formatLitres, todayDateOnly } from '../../config/fuel';

const TABS = [
  { value: 'stock', label: 'Stock by site' },
  { value: 'movements', label: 'Movements' },
];

function SiteFilter({ picksSite, siteNames, value, onChange }) {
  if (!picksSite) return null;
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All sites</option>
      {Object.entries(siteNames).map(([siteId, name]) => (
        <option key={siteId} value={siteId} data-added={siteId}>
          {name}
        </option>
      ))}
    </Select>
  );
}

function FuelTypeFilter({ value, onChange }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">All fuel types</option>
      {STORABLE_FUEL_TYPES.map((type) => (
        <option key={type} value={type}>
          {type}
        </option>
      ))}
    </Select>
  );
}

// Dip test: the litres measured at a site replace what the system holds. The difference is posted at the site's own rate.
function AdjustModal({ row, onClose, onSaved }) {
  const [form, setForm] = useState({ adjustmentDate: todayDateOnly(), measuredQuantity: '', reason: '', unitCost: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setForm({ adjustmentDate: todayDateOnly(), measuredQuantity: '', reason: '', unitCost: '' });
    setError(null);
  }, [row]);

  if (!row) return null;
  const measured = form.measuredQuantity === '' ? null : Number(form.measuredQuantity);
  const difference = measured == null ? null : Math.round((measured - row.quantityOnHand) * 1000) / 1000;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save() {
    if (measured == null || !(measured >= 0)) return setError('Enter the litres measured.');
    if (difference === 0) return setError('The litres measured match the stock, so there is nothing to adjust.');
    if (!form.reason.trim()) return setError('Enter the reason, for example "Dip test".');
    setSaving(true);
    setError(null);
    try {
      await siteFuelStockApi.adjust({
        siteId: row.siteId,
        fuelType: row.fuelType,
        adjustmentDate: form.adjustmentDate,
        measuredQuantity: measured,
        systemQuantity: row.quantityOnHand,
        reason: form.reason.trim(),
        ...(form.unitCost !== '' ? { unitCost: Number(form.unitCost) } : {}),
      });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(row)}
      onClose={onClose}
      title={`Adjust ${row.fuelType} at ${row.siteName}`}
      description="Enter the litres measured (dip test). The difference is recorded at this site's own rate."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={saving} onClick={save}>
            Save adjustment
          </Button>
        </>
      }
    >
      <Alert tone="error">{error}</Alert>
      <p className="mb-3 text-sm text-steel-600">
        System shows <span className="font-semibold">{formatLitres(row.quantityOnHand)}</span>
        {row.quantityOnHand > 0 ? ` at ${formatCurrency(row.averageCost)} / L` : ''}
        {difference ? <span className={difference < 0 ? 'text-danger-600' : 'text-success-600'}> · difference {difference > 0 ? '+' : ''}{formatLitres(difference)}</span> : null}
      </p>
      <Field label="Date" required>
        {({ id }) => <Input id={id} type="date" max={todayDateOnly()} value={form.adjustmentDate} onChange={set('adjustmentDate')} />}
      </Field>
      <Field label="Litres measured" required>
        {({ id }) => <Input id={id} type="number" min={0} step="any" inputMode="decimal" value={form.measuredQuantity} onChange={set('measuredQuantity')} />}
      </Field>
      <Field label="Reason" required>
        {({ id }) => <Input id={id} maxLength={500} placeholder="Dip test" value={form.reason} onChange={set('reason')} />}
      </Field>
      {row.quantityOnHand <= 0 && difference > 0 && (
        <Field label="Rate per litre (incl. GST)" hint="Only needed if this fuel has never come to this site. Otherwise this site's own rate is used.">
          {({ id }) => <Input id={id} type="number" min={0} step="any" inputMode="decimal" value={form.unitCost} onChange={set('unitCost')} />}
        </Field>
      )}
    </Modal>
  );
}

function StockTab({ picksSite, siteNames }) {
  const { can } = useAuth();
  const canAdjust = can('FUEL_STOCK', 'ADJUST');
  const [adjusting, setAdjusting] = useState(null);
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState({ siteId: '', fuelType: '' });
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setRows(null);
    siteFuelStockApi
      .list({ siteId: filters.siteId || undefined, fuelType: filters.fuelType || undefined })
      .then((r) => !cancelled && setRows(r.data))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [filters, reload]);

  const columns = [
    { key: 'siteName', label: 'Site' },
    { key: 'fuelType', label: 'Fuel' },
    {
      key: 'quantityOnHand',
      label: 'On hand',
      render: (r) => (
        <span className={`font-semibold tabular-nums ${r.quantityOnHand > 0 ? 'text-steel-900' : 'text-steel-400'}`}>{formatLitres(r.quantityOnHand)}</span>
      ),
    },
    {
      key: 'inTransitQuantity',
      label: 'In transit',
      render: (r) =>
        r.inTransitQuantity > 0 ? (
          <span className="tabular-nums text-warning-600">
            {formatLitres(r.inTransitQuantity)} · {r.inTransitCollections} {r.inTransitCollections === 1 ? 'trip' : 'trips'}
          </span>
        ) : (
          <span className="text-steel-400">—</span>
        ),
    },
    { key: 'averageCost', label: 'Avg. cost / L', render: (r) => <span className="tabular-nums">{r.quantityOnHand > 0 ? formatCurrency(r.averageCost) : '—'}</span> },
    { key: 'stockValue', label: 'Stock value', render: (r) => <span className="tabular-nums">{formatCurrency(r.stockValue)}</span> },
    {
      key: 'lastMovementAt',
      label: 'Last movement',
      render: (r) => (r.lastMovementAt ? new Date(r.lastMovementAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—'),
    },
    ...(canAdjust
      ? [
          {
            key: 'adjust',
            label: '',
            align: 'right',
            render: (r) =>
              r.id ? (
                <Button size="sm" variant="secondary" onClick={() => setAdjusting(r)}>
                  Adjust
                </Button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md max-sm:[&>:last-child:nth-child(odd)]:col-span-2">
        <SiteFilter picksSite={picksSite} siteNames={siteNames} value={filters.siteId} onChange={(siteId) => setFilters((f) => ({ ...f, siteId }))} />
        <FuelTypeFilter value={filters.fuelType} onChange={(fuelType) => setFilters((f) => ({ ...f, fuelType }))} />
      </div>
      <Alert tone="error">{error}</Alert>
      <div className="rounded border border-steel-200 bg-surface">
        {!rows ? (
          <Spinner label="Loading fuel stock" />
        ) : (
          <Table
            columns={columns}
            rows={rows}
            getRowKey={(r) => `${r.siteId}-${r.fuelType}`}
            emptyMessage="No fuel stock yet. Stock appears once a fuel collection is received at a site."
          />
        )}
      </div>
      <AdjustModal
        row={adjusting}
        onClose={() => setAdjusting(null)}
        onSaved={() => {
          setAdjusting(null);
          setReload((n) => n + 1);
        }}
      />
    </div>
  );
}

function MovementsTab({ picksSite, siteNames }) {
  const [filters, setFilters] = useState({ siteId: '', fuelType: '', entryType: '', dateFrom: '', dateTo: '', page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    siteFuelStockApi
      .ledger({
        siteId: filters.siteId || undefined,
        fuelType: filters.fuelType || undefined,
        entryType: filters.entryType || undefined,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
        page: filters.page,
      })
      .then((r) => !cancelled && setResult(r))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [filters]);

  const update = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  const columns = [
    { key: 'entryDate', label: 'Date', render: (e) => formatDateOnly(e.entryDate) },
    { key: 'siteName', label: 'Site' },
    { key: 'fuelType', label: 'Fuel' },
    { key: 'entryType', label: 'Type', render: (e) => <Badge tone={ENTRY_TYPE[e.entryType]?.tone}>{ENTRY_TYPE[e.entryType]?.label ?? e.entryType}</Badge> },
    { key: 'referenceLabel', label: 'Reference', render: (e) => e.referenceLabel ?? '—' },
    { key: 'in', label: 'In', render: (e) => (e.direction === 'IN' ? <span className="tabular-nums text-success-600">+{formatLitres(e.quantity)}</span> : '') },
    { key: 'out', label: 'Out', render: (e) => (e.direction === 'OUT' ? <span className="tabular-nums text-danger-600">−{formatLitres(e.quantity)}</span> : '') },
    { key: 'unitCost', label: 'Cost / L', render: (e) => <span className="tabular-nums">{formatCurrency(e.unitCost)}</span> },
    { key: 'totalCost', label: 'Value', render: (e) => <span className="tabular-nums">{formatCurrency(e.totalCost)}</span> },
    { key: 'balanceQuantity', label: 'Balance', render: (e) => <span className="font-semibold tabular-nums">{formatLitres(e.balanceQuantity)}</span> },
  ];

  return (
    <div>
      <FilterBar
        className={`sm:grid-cols-2 ${picksSite ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}
        activeCount={countActiveFilters(filters, ['siteId', 'fuelType', 'entryType', 'dateFrom', 'dateTo'])}
        onClear={countActiveFilters(filters, ['siteId', 'fuelType', 'entryType', 'dateFrom', 'dateTo']) ? () => setFilters((f) => resetFilters(f, ['siteId', 'fuelType', 'entryType', 'dateFrom', 'dateTo'])) : undefined}
      >
        <SiteFilter picksSite={picksSite} siteNames={siteNames} value={filters.siteId} onChange={update('siteId')} />
        <FuelTypeFilter value={filters.fuelType} onChange={update('fuelType')} />
        <Select value={filters.entryType} onChange={(e) => update('entryType')(e.target.value)}>
          <option value="">All movement types</option>
          {Object.entries(ENTRY_TYPE).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
        <FilterDate label="From" aria-label="From date" title="From date" value={filters.dateFrom} onChange={(e) => update('dateFrom')(e.target.value)} />
        <FilterDate label="To" aria-label="To date" title="To date" value={filters.dateTo} onChange={(e) => update('dateTo')(e.target.value)} />
      </FilterBar>
      <p className="mb-3 text-xs text-steel-500">Newest recorded first. Balance is the stock right after each movement was recorded.</p>
      <Alert tone="error">{error}</Alert>
      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          <Spinner label="Loading movements" />
        ) : (
          <>
            <Table columns={columns} rows={result.data} getRowKey={(e) => e.id} emptyMessage="No stock movements match these filters." />
            <Pagination
              page={result.pagination.page}
              pages={result.pagination.pages}
              total={result.pagination.total}
              onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            />
          </>
        )}
      </div>
    </div>
  );
}

export default function FuelStockPage() {
  const { role, canPickSite } = useAuth();
  // Admins, and anyone with several sites, choose which site; everyone else always works at their one site.
  const picksSite = canPickSite;
  const siteNames = useSiteNames();
  const [tab, setTab] = useState('stock');

  return (
    <div>
      <div className="mb-5">
        <div>
          <h1 className="text-xl font-semibold text-steel-900">Fuel Stock</h1>
          <p className="mt-1 text-steel-500">
            {role === 'admin' ? 'Fuel on hand at every site, and every movement in and out.' : picksSite ? 'Fuel on hand at your sites, and every movement in and out.' : 'Fuel on hand at your site, and every movement in and out.'}
          </p>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'stock' && <StockTab picksSite={picksSite} siteNames={siteNames} />}
      {tab === 'movements' && <MovementsTab picksSite={picksSite} siteNames={siteNames} />}
    </div>
  );
}
