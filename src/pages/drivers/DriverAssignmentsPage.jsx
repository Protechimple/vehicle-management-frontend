import { useCallback, useEffect, useState } from 'react';
import { driversApi, listAll } from '../../api/client';
import { ActionLabel, Alert, Badge, Button, FilterBar, Input, PageTitle, Pagination, Select, Spinner, Table, countActiveFilters, resetFilters } from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import PrintReportButton from '../../components/PrintReport';
import { AssetCell, AssignDriverModal, DriverCell, EndAssignmentModal } from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { assetTypeLabel, formatDateOnly, formatNumber, todayDateOnly } from '../../config/drivers';

const FILTER_KEYS = ['siteId', 'assetType', 'status'];
const DEFAULTS = { status: 'current' };
const STATUS_OPTIONS = [
  { value: 'current', label: 'Current assignments' },
  { value: 'ended', label: 'Past assignments' },
  { value: '', label: 'All assignments' },
];

function daysOn(a) {
  const end = a.endDate ?? todayDateOnly();
  const toUtc = (d) => Date.UTC(...d.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n))));
  return Math.round((toUtc(end) - toUtc(a.startDate)) / 86400000) + 1;
}

function listParams(f) {
  return { search: f.search || undefined, siteId: f.siteId || undefined, assetType: f.assetType || undefined, status: f.status || undefined, sort: f.sort };
}

export default function DriverAssignmentsPage() {
  const { canPickSite } = useAuth();
  const siteNames = useSiteNames();
  const [filters, setFilters] = useState({ search: '', siteId: '', assetType: '', status: 'current', page: 1, sort: 'startDate:desc' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [ending, setEnding] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const load = useCallback(async (active) => {
    setError(null);
    try {
      setResult(await driversApi.listAssignments({ ...listParams(active), page: active.page }));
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
      return { ...f, sort: `${field}:${current === field && direction === 'desc' ? 'asc' : 'desc'}` };
    });
  }

  function done(message) {
    setAssigning(false);
    setEnding(null);
    setNotice(message);
    load(filters);
  }

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await driversApi.removeAssignment(deleteTarget.id, 'DELETE');
      setDeleteTarget(null);
      done('Assignment deleted.');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const [sortField, sortDirection] = filters.sort.split(':');

  const columns = [
    { key: 'driver', label: 'Driver', wrap: true, render: (a) => <DriverCell id={a.driverId} name={a.driverName} code={a.driverCode} /> },
    { key: 'asset', label: 'Vehicle / Machine', wrap: 'wide', card: 'full', render: (a) => <AssetCell assignment={a} /> },
    { key: 'site', label: 'Site', wrap: true, render: (a) => a.siteName ?? '—' },
    { key: 'startDate', label: 'From', sortable: true, render: (a) => formatDateOnly(a.startDate) },
    { key: 'endDate', label: 'To', sortable: true, render: (a) => (a.current ? <Badge tone="success">Now</Badge> : formatDateOnly(a.endDate)) },
    { key: 'days', label: 'Days', align: 'right', render: (a) => <span className="tabular-nums">{formatNumber(daysOn(a))}</span> },
    { key: 'notes', label: 'Notes', wrap: 'wide', card: 'full', render: (a) => a.notes ?? '' },
    {
      key: 'actions',
      label: '',
      render: (a) => (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {a.current && (
            <Can resource="DRIVER" action="ASSIGN">
              <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setEnding(a)}>
                <ActionLabel>End</ActionLabel>
              </button>
            </Can>
          )}
          <Can resource="DRIVER" action="DELETE">
            <button
              type="button"
              className="font-semibold text-danger-600 hover:underline"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(a);
              }}
            >
              <ActionLabel>Delete</ActionLabel>
            </button>
          </Can>
        </div>
      ),
    },
  ];

  async function buildPrintReport() {
    const { data } = await listAll(driversApi.listAssignments, listParams(filters));
    const applied = [{ label: 'Showing', value: STATUS_OPTIONS.find((o) => o.value === filters.status)?.label }];
    if (filters.search.trim()) applied.push({ label: 'Search', value: filters.search.trim() });
    if (filters.siteId) applied.push({ label: 'Site', value: siteNames[filters.siteId] ?? filters.siteId });
    if (filters.assetType) applied.push({ label: 'Asset type', value: filters.assetType === 'VEHICLE' ? 'Vehicles' : 'Machinery' });
    return {
      title: 'Driver Assignments',
      filters: applied,
      summary: [{ label: 'Assignments', value: formatNumber(data.length) }],
      sections: [
        {
          title: 'Assignments',
          rows: data,
          getRowKey: (a) => a.id,
          emptyMessage: 'No assignments match these filters.',
          columns: [
            { key: 'driver', label: 'Driver', render: (a) => [a.driverName, a.driverCode] },
            { key: 'asset', label: 'Vehicle / Machine', render: (a) => [a.assetLabel ?? a.assetId, `${assetTypeLabel(a.assetType)} · ${a.assetId}`] },
            { key: 'site', label: 'Site', render: (a) => a.siteName ?? '—' },
            { key: 'from', label: 'From', render: (a) => formatDateOnly(a.startDate) },
            { key: 'to', label: 'To', render: (a) => (a.current ? 'Now' : formatDateOnly(a.endDate)) },
            { key: 'days', label: 'Days', align: 'right', render: (a) => formatNumber(daysOn(a)) },
          ],
        },
      ],
    };
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 page-head">
        <div>
          <PageTitle className="text-xl font-semibold text-steel-900">Driver Assignments</PageTitle>
          <p className="mt-1 text-steel-500">Which driver is on which vehicle or machine, and since when. One driver drives one at a time.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PrintReportButton buildReport={buildPrintReport} onError={setError} />
          <Can resource="DRIVER" action="ASSIGN">
            <Button onClick={() => setAssigning(true)}>Assign driver</Button>
          </Can>
        </div>
      </div>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>

      <FilterBar
        className={`sm:grid-cols-2 ${canPickSite ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}
        activeCount={countActiveFilters(filters, FILTER_KEYS, DEFAULTS)}
        onClear={countActiveFilters(filters, ['search', ...FILTER_KEYS], DEFAULTS) ? () => setFilters((f) => resetFilters(f, ['search', ...FILTER_KEYS], DEFAULTS)) : undefined}
        search={
          <Input
            placeholder="Search driver, vehicle or RCPL..."
            title="Search by driver name or code, vehicle registration number or machinery RCPL"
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
        <Select value={filters.assetType} onChange={(e) => updateFilter('assetType', e.target.value)}>
          <option value="">Vehicles & machinery</option>
          <option value="VEHICLE">Vehicles</option>
          <option value="MACHINERY">Machinery</option>
        </Select>
        <Select value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value || 'all'} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </FilterBar>

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          !error && <Spinner label="Loading assignments" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(a) => a.id}
              sort={{ field: sortField, direction: sortDirection }}
              onSort={handleSort}
              phoneCards
              emptyMessage={filters.status === 'current' && !filters.search ? 'No driver is on a vehicle or machine right now.' : 'No assignments match these filters.'}
            />
            <Pagination page={result.pagination.page} pages={result.pagination.pages} total={result.pagination.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </div>

      {assigning && <AssignDriverModal onClose={() => setAssigning(false)} onDone={({ data: a }) => done(`${a.driverName} assigned to ${a.assetLabel ?? a.assetId}.`)} />}
      {ending && <EndAssignmentModal assignment={ending} onClose={() => setEnding(null)} onDone={() => done('Assignment ended.')} />}
      <DeleteWordModal
        open={Boolean(deleteTarget)}
        title="Delete this assignment?"
        description={
          deleteTarget
            ? `${deleteTarget.driverName} on ${deleteTarget.assetLabel ?? deleteTarget.assetId} from ${formatDateOnly(deleteTarget.startDate)}. Only for an assignment entered by mistake; to stop it, use End instead.`
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        pending={deleting}
        error={deleteError}
      />
    </div>
  );
}
