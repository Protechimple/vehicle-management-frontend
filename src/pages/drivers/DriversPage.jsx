import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { driversApi, listAll } from '../../api/client';
import { ActionLabel, Alert, Button, FilterBar, Input, PageTitle, Pagination, Select, Spinner, Table, countActiveFilters, resetFilters } from '../../components/ui';
import Can from '../../components/Can';
import PrintReportButton from '../../components/PrintReport';
import { AssetCell, DriverStatusBadge, LicenceBadge } from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { SALARY_TYPES, formatCurrency, formatDateOnly, formatNumber, licenceStatus, rateLabel, salaryTypeLabel } from '../../config/drivers';

const FILTER_KEYS = ['siteId', 'status', 'salaryType', 'licence'];
const DEFAULTS = { status: 'working' };

const STATUS_OPTIONS = [
  { value: 'working', label: 'Working drivers' },
  { value: 'left', label: 'Drivers who left' },
  { value: 'all', label: 'All drivers' },
];
const LICENCE_OPTIONS = [
  { value: '', label: 'Any licence' },
  { value: 'expiring', label: 'Licence expiring (30 days)' },
  { value: 'expired', label: 'Licence expired' },
  { value: 'missing', label: 'Licence details missing' },
];

function listParams(f) {
  return {
    search: f.search || undefined,
    siteId: f.siteId || undefined,
    status: f.status || undefined,
    salaryType: f.salaryType || undefined,
    licence: f.licence || undefined,
    sort: f.sort,
  };
}

export default function DriversPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { can, canPickSite } = useAuth();
  const seesSalary = can('DRIVER', 'SALARY');
  const siteNames = useSiteNames();

  const [filters, setFilters] = useState({ search: '', siteId: '', status: 'working', salaryType: '', licence: '', page: 1, sort: 'name:asc' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(location.state?.message ?? null);

  useEffect(() => {
    if (location.state?.message) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const load = useCallback(async (active) => {
    setError(null);
    try {
      setResult(await driversApi.list({ ...listParams(active), page: active.page }));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters, load]);

  const updateFilter = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  function handleSort(field) {
    setFilters((f) => {
      const [current, direction] = f.sort.split(':');
      return { ...f, sort: `${field}:${current === field && direction === 'asc' ? 'desc' : 'asc'}` };
    });
  }

  const [sortField, sortDirection] = filters.sort.split(':');

  const columns = [
    {
      key: 'name',
      label: 'Driver',
      sortable: true,
      wrap: true,
      render: (d) => (
        <span className="flex flex-col">
          <Link to={`/drivers/${d.id}`} className="font-semibold text-brand-600 hover:underline">
            {d.name}
          </Link>
          <span className="text-xs text-steel-500">{d.driverCode}</span>
        </span>
      ),
    },
    { key: 'mobile', label: 'Mobile', render: (d) => <a href={`tel:${d.mobile}`} className="tabular-nums hover:underline">{d.mobile}</a> },
    { key: 'siteId', label: 'Site', wrap: true, render: (d) => siteNames[d.siteId] ?? '—' },
    { key: 'asset', label: 'Vehicle / Machine', wrap: 'wide', card: 'full', render: (d) => <AssetCell assignment={d.currentAssignment} /> },
    { key: 'licenceExpiry', label: 'Licence', sortable: true, render: (d) => <LicenceBadge expiry={d.licenceExpiry} /> },
    { key: 'joiningDate', label: 'Joined', sortable: true, render: (d) => formatDateOnly(d.joiningDate) },
    ...(seesSalary
      ? [
          {
            key: 'salary',
            label: 'Salary',
            align: 'right',
            render: (d) =>
              d.salaryRate == null ? (
                <span className="text-warning-600">Not set</span>
              ) : (
                <span className="flex flex-col items-end">
                  <span className="font-semibold tabular-nums">{formatCurrency(d.salaryRate)}</span>
                  <span className="text-xs text-steel-500">{rateLabel(d.salaryType)}</span>
                </span>
              ),
          },
        ]
      : []),
    { key: 'status', label: 'Status', card: 'aside', render: (d) => <DriverStatusBadge driver={d} /> },
    {
      key: 'actions',
      label: '',
      render: (d) => (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link to={`/drivers/${d.id}`} className="font-semibold text-brand-600 hover:underline">
            <ActionLabel>View</ActionLabel>
          </Link>
          <Can resource="DRIVER" action="UPDATE">
            <Link to={`/drivers/${d.id}/edit`} className="font-semibold text-brand-600 hover:underline">
              <ActionLabel>Edit</ActionLabel>
            </Link>
          </Can>
        </div>
      ),
    },
  ];

  async function buildPrintReport() {
    const { data } = await listAll(driversApi.list, listParams(filters));
    const applied = [];
    if (filters.search.trim()) applied.push({ label: 'Search', value: filters.search.trim() });
    if (filters.siteId) applied.push({ label: 'Site', value: siteNames[filters.siteId] ?? filters.siteId });
    applied.push({ label: 'Drivers', value: STATUS_OPTIONS.find((o) => o.value === filters.status)?.label });
    if (filters.salaryType) applied.push({ label: 'Salary type', value: salaryTypeLabel(filters.salaryType) });
    if (filters.licence) applied.push({ label: 'Licence', value: LICENCE_OPTIONS.find((o) => o.value === filters.licence)?.label });
    return {
      title: 'Drivers',
      filters: applied,
      summary: [
        { label: 'Drivers', value: formatNumber(data.length) },
        { label: 'On a vehicle / machine', value: formatNumber(data.filter((d) => d.currentAssignment).length) },
        { label: 'Licence expired', value: formatNumber(data.filter((d) => licenceStatus(d.licenceExpiry)?.tone === 'danger').length) },
      ],
      sections: [
        {
          title: 'Drivers',
          rows: data,
          getRowKey: (d) => d.id,
          emptyMessage: 'No drivers match these filters.',
          columns: [
            { key: 'name', label: 'Driver', render: (d) => [d.name, d.driverCode] },
            { key: 'mobile', label: 'Mobile', render: (d) => d.mobile },
            { key: 'site', label: 'Site', render: (d) => siteNames[d.siteId] ?? '—' },
            { key: 'asset', label: 'Vehicle / Machine', render: (d) => (d.currentAssignment ? [d.currentAssignment.assetLabel ?? d.currentAssignment.assetId, d.currentAssignment.assetId] : '—') },
            { key: 'licence', label: 'Licence', render: (d) => [d.licenceNumber ?? '—', d.licenceExpiry ? `Expiry ${formatDateOnly(d.licenceExpiry)}` : ''] },
            { key: 'joined', label: 'Joined', render: (d) => formatDateOnly(d.joiningDate) },
            ...(seesSalary
              ? [{ key: 'salary', label: 'Salary', align: 'right', render: (d) => (d.salaryRate == null ? 'Not set' : [formatCurrency(d.salaryRate), rateLabel(d.salaryType)]) }]
              : []),
          ],
        },
      ],
    };
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 page-head">
        <div>
          <PageTitle className="text-xl font-semibold text-steel-900">Drivers</PageTitle>
          <p className="mt-1 text-steel-500">Drivers and operators, the vehicle or machine each one is on, and their licence.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PrintReportButton buildReport={buildPrintReport} onError={setError} />
          <Can resource="DRIVER" action="CREATE">
            <Button as={Link} to="/drivers/new">
              Add driver
            </Button>
          </Can>
        </div>
      </div>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>

      <FilterBar
        className={`sm:grid-cols-2 ${canPickSite ? 'lg:grid-cols-4 xl:grid-cols-5' : 'lg:grid-cols-4'}`}
        activeCount={countActiveFilters(filters, FILTER_KEYS, DEFAULTS)}
        onClear={countActiveFilters(filters, ['search', ...FILTER_KEYS], DEFAULTS) ? () => setFilters((f) => resetFilters(f, ['search', ...FILTER_KEYS], DEFAULTS)) : undefined}
        search={
          <Input
            placeholder="Search name, code, mobile or licence..."
            title="Search by name, driver code, mobile number or licence number"
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
        }
      >
        {canPickSite && (
          <Select value={filters.siteId} onChange={(e) => updateFilter('siteId', e.target.value)}>
            <option value="">All sites</option>
            {Object.entries(siteNames).map(([id, name]) => (
              <option key={id} value={id} data-added={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
        <Select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
        <Select value={filters.salaryType} onChange={(e) => updateFilter('salaryType', e.target.value)}>
          <option value="">All salary types</option>
          {SALARY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Select value={filters.licence} onChange={(e) => updateFilter('licence', e.target.value)}>
          {LICENCE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </FilterBar>

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          !error && <Spinner label="Loading drivers" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(d) => d.id}
              sort={{ field: sortField, direction: sortDirection }}
              onSort={handleSort}
              phoneCards
              emptyMessage={filters.search || filters.siteId || filters.licence || filters.salaryType ? 'No drivers match these filters.' : 'No drivers yet. Add your first driver.'}
            />
            <Pagination page={result.pagination.page} pages={result.pagination.pages} total={result.pagination.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </div>
    </div>
  );
}
