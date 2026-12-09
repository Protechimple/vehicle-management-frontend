import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { machineryApi } from '../api/client';
import { Alert, Badge, Button, Input, Pagination, Select, Spinner, Table, FilterBar, countActiveFilters, resetFilters, PageTitle, ActionLabel } from '../components/ui';
import Can from '../components/Can';
import AssetPhoto from '../components/AssetPhoto';
import { useAuth } from '../context/AuthContext';
import useSiteNames from '../hooks/useSiteNames';

const STATUS_OPTIONS = [
  { value: '', label: 'Active (default)' },
  { value: 'archived', label: 'Archived' },
];

function ServiceDueBadge({ machine }) {
  if (!machine.isServiceDue) return null;
  return <Badge tone="warning">Service due</Badge>;
}

export default function MachineryListPage() {
  const { role, canPickSite } = useAuth();
  // Admins, and anyone with several sites, choose which site; everyone else always works at their one site.
  const picksSite = canPickSite;
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    siteId: '',
    page: 1,
    sort: 'createdAt:desc',
  });
  const [result, setResult] = useState(null);
  const [overallTotal, setOverallTotal] = useState(null);
  const [error, setError] = useState(null);
  const siteNames = useSiteNames();

  const load = useCallback(async (activeFilters) => {
    setError(null);
    try {
      const response = await machineryApi.list({
        search: activeFilters.search || undefined,
        status: activeFilters.status || undefined,
        siteId: activeFilters.siteId || undefined,
        page: activeFilters.page,
        sort: activeFilters.sort,
      });
      setResult(response);
      if (!activeFilters.search && !activeFilters.siteId) setOverallTotal(response.pagination.total);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters, load]);

  function updateFilter(key, value) {
    setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  }

  function handleSort(field) {
    setFilters((f) => {
      const [currentField, currentDirection] = f.sort.split(':');
      const direction = currentField === field && currentDirection === 'asc' ? 'desc' : 'asc';
      return { ...f, sort: `${field}:${direction}` };
    });
  }

  const [sortField, sortDirection] = filters.sort.split(':');

  const columns = [
    {
      key: 'photo',
      label: '',
      render: (m) => (
        <AssetPhoto
          assetType="MACHINERY"
          assetId={m.assetId}
          photoId={m.coverPhotoId}
          alt={m.rcpl}
          className="size-10 rounded"
        />
      ),
    },
    { key: 'assetId', label: 'Asset ID', sortable: true },
    { key: 'rcpl', label: 'RCPL', sortable: true },
    { key: 'name', label: 'Name', wrap: true, sortable: true, render: (m) => m.name ?? '—' },
    { key: 'serialNumber', label: 'Chassis number', render: (m) => m.serialNumber ?? '—' },
    { key: 'type', label: 'Type', wrap: true },
    {
      key: 'currentHours',
      label: 'Current hours',
      sortable: true,
      render: (m) => (
        <div className="flex items-center gap-1.5">
          <span>{Number(m.currentHours).toLocaleString()}</span>
          <ServiceDueBadge machine={m} />
        </div>
      ),
    },
    {
      key: 'currentSiteId',
      label: 'Site',
      wrap: true,
      render: (m) => siteNames[m.currentSiteId] ?? '—',
    },
    {
      key: 'actions',
      label: '',
      render: (m) => (
        <Link to={`/machinery/${m.id}`} className="font-semibold text-brand-600 hover:underline">
          <ActionLabel>View</ActionLabel>
        </Link>
      ),
    },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <PageTitle className="flex items-center gap-2 text-xl font-semibold text-steel-900">
            Machinery
            {overallTotal !== null && (
              <span
                className="rounded-full bg-steel-100 px-2.5 py-0.5 text-sm font-semibold text-steel-700 tabular-nums"
                aria-label={`${overallTotal.toLocaleString('en-IN')} total`}
              >
                {overallTotal.toLocaleString('en-IN')}
              </span>
            )}
          </PageTitle>
          <p className="mt-1 text-steel-500">Hours-based assets in your fleet.</p>
        </div>
        <Can resource="MACHINERY" action="CREATE">
          <div className="flex flex-wrap gap-2">
            <Button as={Link} to="/machinery/import" variant="secondary">
              Import from Excel
            </Button>
            <Button as={Link} to="/machinery/new">
              Add machine
            </Button>
          </div>
        </Can>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <FilterBar
        className={`sm:grid-cols-2 ${picksSite ? 'lg:grid-cols-3' : ''}`}
        activeCount={countActiveFilters(filters, ['status', 'siteId'])}
        onClear={countActiveFilters(filters, ['search', 'status', 'siteId']) ? () => setFilters((f) => resetFilters(f, ['search', 'status', 'siteId'])) : undefined}
        search={
          <Input
            placeholder="Search RCPL, asset ID, name, model, chassis..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />
        }
      >
        <Select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        {picksSite && (
          <Select aria-label="Site" value={filters.siteId} onChange={(e) => updateFilter('siteId', e.target.value)}>
            <option value="">All sites</option>
            {Object.entries(siteNames).map(([siteId, name]) => (
              <option key={siteId} value={siteId} data-added={siteId}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </FilterBar>

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          <Spinner label="Loading machinery" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(m) => m.id}
              sort={{ field: sortField, direction: sortDirection }}
              onSort={handleSort}
              emptyMessage="No machinery matches these filters."
            />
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
