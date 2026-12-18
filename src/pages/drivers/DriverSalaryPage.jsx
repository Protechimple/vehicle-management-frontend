import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { driversApi, listAll, sitesApi } from '../../api/client';
import {
  ActionLabel,
  Alert,
  Badge,
  Button,
  FilterBar,
  FilterDate,
  Input,
  PageTitle,
  Pagination,
  Select,
  Spinner,
  SummaryTile,
  SummaryTiles,
  Table,
  Tabs,
  countActiveFilters,
  resetFilters,
} from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import PrintReportButton from '../../components/PrintReport';
import { AdvanceLeft, AdvanceModal, AdvanceRecovery, DriverCell, PaySalaryModal, RepaymentsModal } from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { attendanceLine, currentMonth, formatCurrency, formatDateOnly, formatDays, formatMonth, formatNumber, paymentModeLabel, rateLabel, recentMonths, repaymentLabel } from '../../config/drivers';

function SiteSelect({ value, onChange, siteNames, label = 'All sites' }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Site">
      <option value="">{label}</option>
      {Object.entries(siteNames).map(([id, name]) => (
        <option key={id} value={id} data-added={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}

function MonthSelect({ value, onChange, allowEmpty, emptyLabel = 'Any month', label = 'Month' }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {recentMonths().map((m) => (
        <option key={m} value={m}>
          {formatMonth(m)}
        </option>
      ))}
    </Select>
  );
}

// The day counts of a row: the paid snapshot once paid, else this month's marks.
const rowCounts = (r) =>
  r.payment
    ? { present: r.payment.presentDays, half_day: r.payment.halfDays, leave: r.payment.leaveDays, week_off: r.payment.weekOffDays, holiday: r.payment.holidayDays, absent: r.payment.absentDays }
    : r.counts;

// ---------------------------------------------------------------------------------------------------------------------
// Salary sheet

function SalarySheet({ siteNames, canPickSite, onNotice }) {
  const [month, setMonth] = useState(currentMonth());
  const [siteId, setSiteId] = useState('');
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState(null);
  const [paying, setPaying] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSheet((await driversApi.salarySheet({ month, siteId: siteId || undefined })).data);
    } catch (err) {
      setError(err.message);
    }
  }, [month, siteId]);

  useEffect(() => {
    setSheet(null);
    load();
  }, [load]);

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await driversApi.removePayment(deleteTarget.payment.id, 'DELETE');
      setDeleteTarget(null);
      onNotice(`Salary payment for ${deleteTarget.name} deleted. Their attendance for ${formatMonth(month)} can be changed again.`);
      load();
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  const columns = [
    { key: 'driver', label: 'Driver', wrap: true, render: (r) => <DriverCell id={r.id} name={r.name} code={r.driverCode} /> },
    {
      key: 'rate',
      label: 'Rate',
      align: 'right',
      render: (r) =>
        r.salaryRate == null ? (
          <Link to={`/drivers/${r.id}/edit`} className="font-semibold text-warning-600 hover:underline">
            Set salary
          </Link>
        ) : (
          <span className="flex flex-col items-end">
            <span className="tabular-nums">{formatCurrency(r.salaryRate)}</span>
            <span className="text-xs text-steel-500">{rateLabel(r.salaryType)}</span>
          </span>
        ),
    },
    {
      key: 'attendance',
      label: 'Attendance',
      card: 'full',
      render: (r) => (
        <span className="flex flex-col">
          <span className="tabular-nums">{attendanceLine(rowCounts(r))}</span>
          {!r.payment && r.notMarked > 0 && <span className="text-xs font-semibold text-warning-600">{r.notMarked} not marked</span>}
        </span>
      ),
    },
    { key: 'paidDays', label: 'Paid days', align: 'right', render: (r) => <span className="tabular-nums">{formatDays(r.payment ? r.payment.paidDays : r.paidDays)}</span> },
    { key: 'gross', label: 'Earned', align: 'right', render: (r) => <span className="tabular-nums">{formatCurrency(r.payment ? r.payment.grossAmount : r.grossAmount)}</span> },
    {
      key: 'deductions',
      label: 'Advance deducted',
      align: 'right',
      render: (r) => (
        <span className="flex flex-col items-end">
          <span className="tabular-nums">{formatCurrency(r.payment ? r.payment.advanceDeduction : r.suggestedDeduction)}</span>
          {!r.payment && r.advanceBalance > 0 && <span className="text-xs text-steel-500">of {formatCurrency(r.advanceBalance)}</span>}
        </span>
      ),
    },
    {
      key: 'net',
      label: 'Net pay',
      align: 'right',
      render: (r) => <span className="font-semibold tabular-nums">{formatCurrency(r.payment ? r.payment.netAmount : r.netPayable)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      card: 'aside',
      render: (r) =>
        r.payment ? (
          <span className="flex flex-col items-start gap-0.5">
            <Badge tone="success">Paid</Badge>
            <span className="text-xs text-steel-500">
              {formatDateOnly(r.payment.paidDate)} · {paymentModeLabel(r.payment.paymentMode)}
            </span>
          </span>
        ) : (
          <Badge tone="warning">Not paid</Badge>
        ),
    },
    {
      key: 'actions',
      label: '',
      render: (r) =>
        r.payment ? (
          <Can resource="DRIVER" action="DELETE">
            <button
              type="button"
              className="font-semibold text-danger-600 hover:underline"
              onClick={() => {
                setDeleteError(null);
                setDeleteTarget(r);
              }}
            >
              <ActionLabel>Delete</ActionLabel>
            </button>
          </Can>
        ) : (
          <Button size="sm" disabled={r.salaryRate == null || !(r.paidDays > 0)} title={r.paidDays > 0 ? undefined : 'No paid days this month'} onClick={() => setPaying(r)}>
            Pay
          </Button>
        ),
    },
  ];

  async function buildPrintReport() {
    const rows = sheet.drivers;
    const pick = (r, paid, live) => (r.payment ? r.payment[paid] : r[live]);
    return {
      title: `Driver Salary Sheet — ${formatMonth(month)}`,
      filters: [{ label: 'Site', value: siteId ? (siteNames[siteId] ?? siteId) : 'All sites' }],
      summary: [
        { label: 'Drivers', value: formatNumber(sheet.totals.drivers) },
        { label: 'Paid', value: `${sheet.totals.paid} · ${formatCurrency(sheet.totals.netPaid)}` },
        { label: 'Still to pay', value: `${sheet.totals.unpaid} · ${formatCurrency(sheet.totals.netPayable)}` },
      ],
      sections: [
        {
          title: 'Salary',
          rows,
          getRowKey: (r) => r.id,
          emptyMessage: 'No drivers this month.',
          columns: [
            { key: 'driver', label: 'Driver', render: (r) => [r.name, r.driverCode] },
            { key: 'rate', label: 'Rate', align: 'right', render: (r) => (r.salaryRate == null ? 'Not set' : [formatCurrency(r.salaryRate), rateLabel(r.salaryType)]) },
            { key: 'att', label: 'Attendance', render: (r) => attendanceLine(rowCounts(r)) },
            { key: 'days', label: 'Paid days', align: 'right', render: (r) => formatDays(pick(r, 'paidDays', 'paidDays')) },
            { key: 'gross', label: 'Earned', align: 'right', render: (r) => formatCurrency(pick(r, 'grossAmount', 'grossAmount')) },
            { key: 'adv', label: 'Advance deducted', align: 'right', render: (r) => formatCurrency(pick(r, 'advanceDeduction', 'suggestedDeduction')) },
            { key: 'net', label: 'Net pay', align: 'right', render: (r) => formatCurrency(pick(r, 'netAmount', 'netPayable')) },
            { key: 'status', label: 'Status', render: (r) => (r.payment ? ['Paid', formatDateOnly(r.payment.paidDate)] : 'Not paid') },
          ],
        },
      ],
    };
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className={`grid w-full gap-3 sm:grid-cols-2 ${canPickSite ? 'sm:max-w-xl' : 'sm:max-w-xs sm:grid-cols-1'}`}>
          <MonthSelect value={month} onChange={setMonth} />
          {canPickSite && <SiteSelect value={siteId} onChange={setSiteId} siteNames={siteNames} />}
        </div>
        {sheet && <PrintReportButton buildReport={buildPrintReport} onError={setError} />}
      </div>

      <Alert tone="error">{error}</Alert>

      {!sheet ? (
        !error && <Spinner label="Loading salary sheet" />
      ) : (
        <>
          <SummaryTiles>
            <SummaryTile label="Drivers" value={formatNumber(sheet.totals.drivers)} />
            <SummaryTile label="Paid" value={formatCurrency(sheet.totals.netPaid)} detail={`${sheet.totals.paid} driver${sheet.totals.paid === 1 ? '' : 's'}`} tone="text-success-600" />
            <SummaryTile label="Still to pay" value={formatCurrency(sheet.totals.netPayable)} detail={`${sheet.totals.unpaid} driver${sheet.totals.unpaid === 1 ? '' : 's'}`} tone={sheet.totals.unpaid ? 'text-warning-600' : 'text-steel-900'} />
            <SummaryTile label="Advance to recover" value={formatCurrency(sheet.totals.advanceBalance)} />
          </SummaryTiles>
          <p className="mb-3 text-xs text-steel-500">
            Monthly salary = rate × paid days ÷ {sheet.daysInMonth} days. Paid days = present + leave + ½ × half days. Daily wage = rate × (present + ½ × half days). Days not marked are not paid.
          </p>
          <div className="rounded border border-steel-200 bg-surface">
            <Table columns={columns} rows={sheet.drivers} getRowKey={(r) => r.id} emptyMessage="No drivers worked in this month." phoneCards />
          </div>
        </>
      )}

      {paying && (
        <PaySalaryModal
          row={paying}
          month={month}
          onClose={() => setPaying(null)}
          onDone={({ data }) => {
            setPaying(null);
            onNotice(`Salary of ${formatCurrency(data.netAmount)} paid to ${data.driverName} for ${formatMonth(month)}.`);
            load();
          }}
        />
      )}
      <DeleteWordModal
        open={Boolean(deleteTarget)}
        title="Delete this salary payment?"
        description={
          deleteTarget
            ? `${deleteTarget.name}, ${formatMonth(month)}: ${formatCurrency(deleteTarget.payment.netAmount)}. The month's attendance is unlocked and any advance it recovered goes back on the driver's balance.`
            : undefined
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        pending={deleting}
        error={deleteError}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Advances

function Advances({ siteNames, canPickSite, onNotice }) {
  const [filters, setFilters] = useState({ search: '', siteId: '', dateFrom: '', dateTo: '', page: 1, sort: 'advanceDate:desc' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const params = (f) => ({ search: f.search || undefined, siteId: f.siteId || undefined, dateFrom: f.dateFrom || undefined, dateTo: f.dateTo || undefined, sort: f.sort });
  const load = useCallback(async (active) => {
    setError(null);
    try {
      setResult(await driversApi.listAdvances({ ...params(active), page: active.page }));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters, load]);

  const update = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const keys = ['siteId', 'dateFrom', 'dateTo'];

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await driversApi.removeAdvance(deleteTarget.id, 'DELETE');
      setDeleteTarget(null);
      onNotice('Advance deleted.');
      load(filters);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  async function buildPrintReport() {
    const { data } = await listAll(driversApi.listAdvances, params(filters));
    const applied = [];
    if (filters.search.trim()) applied.push({ label: 'Search', value: filters.search.trim() });
    if (filters.siteId) applied.push({ label: 'Site', value: siteNames[filters.siteId] ?? filters.siteId });
    if (filters.dateFrom) applied.push({ label: 'From', value: formatDateOnly(filters.dateFrom) });
    if (filters.dateTo) applied.push({ label: 'To', value: formatDateOnly(filters.dateTo) });
    return {
      title: 'Driver Advances',
      filters: applied,
      summary: [
        { label: 'Advances', value: formatNumber(data.length) },
        { label: 'Total given', value: formatCurrency(data.reduce((t, a) => t + a.amount, 0)) },
        { label: 'Left to recover', value: formatCurrency(data.reduce((t, a) => t + a.remaining, 0)) },
      ],
      sections: [
        {
          title: 'Advances',
          rows: data,
          getRowKey: (a) => a.id,
          emptyMessage: 'No advances match these filters.',
          columns: [
            { key: 'date', label: 'Date', render: (a) => formatDateOnly(a.advanceDate) },
            { key: 'driver', label: 'Driver', render: (a) => [a.driverName, a.driverCode] },
            { key: 'site', label: 'Site', render: (a) => a.siteName ?? '—' },
            { key: 'amount', label: 'Amount', align: 'right', render: (a) => formatCurrency(a.amount) },
            { key: 'mode', label: 'Paid by', render: (a) => paymentModeLabel(a.paymentMode) },
            { key: 'recovery', label: 'Recovery', render: (a) => (a.repayment === 'emi' ? [repaymentLabel(a), `from ${formatMonth(a.emiStartMonth)}`] : repaymentLabel(a)) },
            { key: 'recovered', label: 'Recovered', align: 'right', render: (a) => formatCurrency(a.recovered) },
            { key: 'left', label: 'Left', align: 'right', render: (a) => formatCurrency(a.remaining) },
            { key: 'notes', label: 'Notes', render: (a) => a.notes ?? '' },
          ],
        },
      ],
    };
  }

  const [sortField, sortDirection] = filters.sort.split(':');
  const columns = [
    { key: 'advanceDate', label: 'Date', sortable: true, render: (a) => formatDateOnly(a.advanceDate) },
    { key: 'driver', label: 'Driver', wrap: true, card: 'title', render: (a) => <DriverCell id={a.driverId} name={a.driverName} code={a.driverCode} /> },
    { key: 'site', label: 'Site', wrap: true, render: (a) => a.siteName ?? '—' },
    { key: 'amount', label: 'Amount', sortable: true, align: 'right', render: (a) => <span className="font-semibold tabular-nums">{formatCurrency(a.amount)}</span> },
    { key: 'mode', label: 'Paid by', render: (a) => paymentModeLabel(a.paymentMode) },
    { key: 'recovery', label: 'Recovery', render: (a) => <AdvanceRecovery advance={a} /> },
    { key: 'left', label: 'Left to recover', align: 'right', render: (a) => <AdvanceLeft advance={a} /> },
    { key: 'notes', label: 'Notes', wrap: 'wide', card: 'full', render: (a) => a.notes ?? '' },
    {
      key: 'actions',
      label: '',
      render: (a) => (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setViewing(a)}>
            <ActionLabel>Repayments</ActionLabel>
          </button>
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setEditing(a)}>
            <ActionLabel>Edit</ActionLabel>
          </button>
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

  return (
    <>
      <div className="action-row mb-3 flex flex-wrap items-center justify-end gap-2">
        <PrintReportButton buildReport={buildPrintReport} onError={setError} />
        <Button onClick={() => setEditing('new')}>Give advance</Button>
      </div>
      <Alert tone="error">{error}</Alert>
      <FilterBar
        className={`sm:grid-cols-2 ${canPickSite ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}
        activeCount={countActiveFilters(filters, keys)}
        onClear={countActiveFilters(filters, ['search', ...keys]) ? () => setFilters((f) => resetFilters(f, ['search', ...keys])) : undefined}
        search={<Input placeholder="Search driver name or code..." value={filters.search} onChange={(e) => update('search', e.target.value)} />}
      >
        {canPickSite && <SiteSelect value={filters.siteId} onChange={(v) => update('siteId', v)} siteNames={siteNames} />}
        <FilterDate label="From" aria-label="From date" value={filters.dateFrom} onChange={(e) => update('dateFrom', e.target.value)} />
        <FilterDate label="To" aria-label="To date" value={filters.dateTo} onChange={(e) => update('dateTo', e.target.value)} />
      </FilterBar>
      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          !error && <Spinner label="Loading advances" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(a) => a.id}
              sort={{ field: sortField, direction: sortDirection }}
              onSort={(field) =>
                setFilters((f) => {
                  const [current, direction] = f.sort.split(':');
                  return { ...f, sort: `${field}:${current === field && direction === 'desc' ? 'asc' : 'desc'}` };
                })
              }
              emptyMessage="No advances match these filters."
              phoneCards
            />
            <Pagination page={result.pagination.page} pages={result.pagination.pages} total={result.pagination.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </div>

      {editing && (
        <AdvanceModal
          advance={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            onNotice(editing === 'new' ? 'Advance recorded.' : 'Advance updated.');
            setEditing(null);
            load(filters);
          }}
        />
      )}
      {viewing && <RepaymentsModal advance={viewing} onClose={() => setViewing(null)} />}
      <DeleteWordModal
        open={Boolean(deleteTarget)}
        title="Delete this advance?"
        description={deleteTarget ? `${formatCurrency(deleteTarget.amount)} to ${deleteTarget.driverName} on ${formatDateOnly(deleteTarget.advanceDate)}.` : undefined}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        pending={deleting}
        error={deleteError}
      />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Payments

function Payments({ siteNames, canPickSite }) {
  const [filters, setFilters] = useState({ search: '', siteId: '', monthFrom: '', monthTo: '', page: 1, sort: 'salaryMonth:desc' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const params = (f) => ({ search: f.search || undefined, siteId: f.siteId || undefined, monthFrom: f.monthFrom || undefined, monthTo: f.monthTo || undefined, sort: f.sort });
  const load = useCallback(async (active) => {
    setError(null);
    try {
      setResult(await driversApi.listPayments({ ...params(active), page: active.page }));
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters, load]);

  const update = (key, value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const keys = ['siteId', 'monthFrom', 'monthTo'];

  const columns = [
    { key: 'salaryMonth', label: 'Month', sortable: true, render: (p) => formatMonth(p.salaryMonth) },
    { key: 'driver', label: 'Driver', wrap: true, card: 'title', render: (p) => <DriverCell id={p.driverId} name={p.driverName} code={p.driverCode} /> },
    { key: 'site', label: 'Site', wrap: true, render: (p) => p.siteName ?? '—' },
    { key: 'days', label: 'Paid days', align: 'right', render: (p) => <span className="tabular-nums">{formatDays(p.paidDays)}</span> },
    { key: 'gross', label: 'Earned', align: 'right', render: (p) => <span className="tabular-nums">{formatCurrency(p.grossAmount)}</span> },
    { key: 'add', label: 'Additions', align: 'right', render: (p) => <span className="tabular-nums">{p.otherAddition ? formatCurrency(p.otherAddition) : '—'}</span> },
    {
      key: 'ded',
      label: 'Deductions',
      align: 'right',
      render: (p) => (
        <span className="flex flex-col items-end tabular-nums">
          {p.advanceDeduction ? <span>{formatCurrency(p.advanceDeduction)} advance</span> : null}
          {p.otherDeduction ? <span>{formatCurrency(p.otherDeduction)} other</span> : null}
          {!p.advanceDeduction && !p.otherDeduction && '—'}
        </span>
      ),
    },
    { key: 'netAmount', label: 'Net paid', sortable: true, align: 'right', render: (p) => <span className="font-semibold tabular-nums">{formatCurrency(p.netAmount)}</span> },
    {
      key: 'paidDate',
      label: 'Paid on',
      sortable: true,
      render: (p) => (
        <span className="flex flex-col">
          <span>{formatDateOnly(p.paidDate)}</span>
          <span className="text-xs text-steel-500">{paymentModeLabel(p.paymentMode)}</span>
        </span>
      ),
    },
    { key: 'notes', label: 'Notes', wrap: 'wide', card: 'full', render: (p) => p.notes ?? '' },
  ];

  async function buildPrintReport() {
    const { data } = await listAll(driversApi.listPayments, params(filters));
    const sum = (k) => data.reduce((t, p) => t + p[k], 0);
    const applied = [];
    if (filters.search.trim()) applied.push({ label: 'Search', value: filters.search.trim() });
    if (filters.siteId) applied.push({ label: 'Site', value: siteNames[filters.siteId] ?? filters.siteId });
    if (filters.monthFrom) applied.push({ label: 'From', value: formatMonth(filters.monthFrom) });
    if (filters.monthTo) applied.push({ label: 'To', value: formatMonth(filters.monthTo) });
    return {
      title: 'Driver Salary Payments',
      filters: applied,
      summary: [
        { label: 'Payments', value: formatNumber(data.length) },
        { label: 'Earned', value: formatCurrency(sum('grossAmount')) },
        { label: 'Advance recovered', value: formatCurrency(sum('advanceDeduction')) },
        { label: 'Net paid', value: formatCurrency(sum('netAmount')) },
      ],
      sections: [
        {
          title: 'Payments',
          rows: data,
          getRowKey: (p) => p.id,
          emptyMessage: 'No salary payments match these filters.',
          columns: [
            { key: 'month', label: 'Month', render: (p) => formatMonth(p.salaryMonth) },
            { key: 'driver', label: 'Driver', render: (p) => [p.driverName, p.driverCode] },
            { key: 'site', label: 'Site', render: (p) => p.siteName ?? '—' },
            { key: 'days', label: 'Paid days', align: 'right', render: (p) => formatDays(p.paidDays) },
            { key: 'gross', label: 'Earned', align: 'right', render: (p) => formatCurrency(p.grossAmount) },
            { key: 'add', label: 'Additions', align: 'right', render: (p) => formatCurrency(p.otherAddition) },
            { key: 'ded', label: 'Deductions', align: 'right', render: (p) => formatCurrency(p.advanceDeduction + p.otherDeduction) },
            { key: 'net', label: 'Net paid', align: 'right', render: (p) => formatCurrency(p.netAmount) },
            { key: 'paid', label: 'Paid on', render: (p) => [formatDateOnly(p.paidDate), paymentModeLabel(p.paymentMode)] },
          ],
        },
      ],
    };
  }

  const [sortField, sortDirection] = filters.sort.split(':');
  return (
    <>
      <div className="action-row mb-3 flex flex-wrap items-center justify-end gap-2">
        <PrintReportButton buildReport={buildPrintReport} onError={setError} />
      </div>
      <Alert tone="error">{error}</Alert>
      <FilterBar
        className={`sm:grid-cols-2 ${canPickSite ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}
        activeCount={countActiveFilters(filters, keys)}
        onClear={countActiveFilters(filters, ['search', ...keys]) ? () => setFilters((f) => resetFilters(f, ['search', ...keys])) : undefined}
        search={<Input placeholder="Search driver name or code..." value={filters.search} onChange={(e) => update('search', e.target.value)} />}
      >
        {canPickSite && <SiteSelect value={filters.siteId} onChange={(v) => update('siteId', v)} siteNames={siteNames} />}
        <MonthSelect value={filters.monthFrom} onChange={(v) => update('monthFrom', v)} allowEmpty emptyLabel="From any month" label="From month" />
        <MonthSelect value={filters.monthTo} onChange={(v) => update('monthTo', v)} allowEmpty emptyLabel="To any month" label="To month" />
      </FilterBar>
      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          !error && <Spinner label="Loading payments" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(p) => p.id}
              sort={{ field: sortField, direction: sortDirection }}
              onSort={(field) =>
                setFilters((f) => {
                  const [current, direction] = f.sort.split(':');
                  return { ...f, sort: `${field}:${current === field && direction === 'desc' ? 'asc' : 'desc'}` };
                })
              }
              emptyMessage="No salary payments match these filters."
              phoneCards
            />
            <Pagination page={result.pagination.page} pages={result.pagination.pages} total={result.pagination.total} onPageChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

export default function DriverSalaryPage() {
  const { canPickSite } = useAuth();
  const [tab, setTab] = useState('sheet');
  const [notice, setNotice] = useState(null);
  const [siteNames, setSiteNames] = useState({});
  const allSiteNames = useSiteNames();

  // Only the sites this user covers go in the pickers.
  useEffect(() => {
    if (!canPickSite) return;
    listAll(sitesApi.list)
      .then((r) => setSiteNames(Object.fromEntries(r.data.map((s) => [s.id, s.name]))))
      .catch(() => setSiteNames({}));
  }, [canPickSite]);

  const props = { siteNames: Object.keys(siteNames).length ? siteNames : allSiteNames, canPickSite, onNotice: setNotice };

  return (
    <div>
      <div className="mb-4 sm:mb-5">
        <PageTitle className="text-xl font-semibold text-steel-900">Salary & Advances</PageTitle>
        <p className="mt-1 text-steel-500">Each month's salary from attendance, less advances given. Pay, and keep a record of every payment.</p>
      </div>

      <Tabs
        tabs={[
          { value: 'sheet', label: 'Salary sheet' },
          { value: 'advances', label: 'Advances' },
          { value: 'payments', label: 'Payments' },
        ]}
        active={tab}
        onChange={(value) => {
          setTab(value);
          setNotice(null);
        }}
      />

      <Alert tone="success">{notice}</Alert>

      {tab === 'sheet' && <SalarySheet {...props} />}
      {tab === 'advances' && <Advances {...props} />}
      {tab === 'payments' && <Payments {...props} />}
    </div>
  );
}
