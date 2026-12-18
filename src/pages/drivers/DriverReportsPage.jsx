import { useEffect, useMemo, useState } from 'react';
import { driversApi } from '../../api/client';
import { Alert, Card, PageTitle, Select, Spinner, SummaryTile, SummaryTiles, Table } from '../../components/ui';
import PrintReportButton from '../../components/PrintReport';
import { DriverCell } from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { addMonths, currentMonth, formatCurrency, formatDays, formatMonth, formatNumber, recentMonths } from '../../config/drivers';

const MAX_MONTHS = 12;

function monthsBetween(from, to) {
  let n = 0;
  for (let m = from; m <= to; m = addMonths(m, 1)) n += 1;
  return n;
}

export default function DriverReportsPage() {
  const { can, canPickSite } = useAuth();
  const seesSalary = can('DRIVER', 'SALARY');
  const siteNames = useSiteNames();
  const [from, setFrom] = useState(addMonths(currentMonth(), -2));
  const [to, setTo] = useState(currentMonth());
  const [siteId, setSiteId] = useState('');
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);

  const rangeError = from > to ? 'The start month must be on or before the end month.' : monthsBetween(from, to) > MAX_MONTHS ? `Choose at most ${MAX_MONTHS} months.` : null;

  useEffect(() => {
    setReport(null);
    setError(null);
    if (rangeError) return;
    driversApi
      .reports({ from, to, siteId: siteId || undefined })
      .then((r) => setReport(r.data))
      .catch((err) => setError(err.message));
  }, [from, to, siteId, rangeError]);

  const totals = useMemo(() => {
    if (!report?.salary) return null;
    const sum = (k) => report.salary.reduce((t, r) => t + r[k], 0);
    // A salary worked at two sites shows on both site rows, so the number of payments comes from the server.
    return { netPaid: sum('netPaid'), gross: sum('gross'), advancesGiven: sum('advancesGiven'), advanceRecovered: sum('advanceRecovered'), payments: report.salaryPayments ?? sum('payments') };
  }, [report]);

  const attendanceColumns = [
    { key: 'driver', label: 'Driver', wrap: true, render: (r) => <DriverCell id={r.driverId} name={r.name} code={r.driverCode} /> },
    { key: 'site', label: 'Site now', wrap: true, render: (r) => siteNames[r.siteId] ?? '—' },
    { key: 'present', label: 'Present', align: 'right', render: (r) => r.counts.present },
    { key: 'half', label: 'Half day', align: 'right', render: (r) => r.counts.half_day },
    { key: 'leave', label: 'Leave', align: 'right', render: (r) => r.counts.leave },
    { key: 'weekOff', label: 'Week off', align: 'right', render: (r) => r.counts.week_off ?? 0 },
    { key: 'holiday', label: 'Holiday', align: 'right', render: (r) => r.counts.holiday ?? 0 },
    { key: 'absent', label: 'Absent', align: 'right', render: (r) => r.counts.absent },
    { key: 'worked', label: 'Days worked', align: 'right', render: (r) => <span className="font-semibold tabular-nums">{formatDays(r.daysWorked)}</span> },
  ];

  const salaryColumns = [
    { key: 'month', label: 'Month', render: (r) => formatMonth(r.month) },
    { key: 'site', label: 'Site', wrap: true, render: (r) => siteNames[r.siteId] ?? '—' },
    { key: 'payments', label: 'Drivers paid', align: 'right', render: (r) => r.payments },
    { key: 'gross', label: 'Earned', align: 'right', render: (r) => formatCurrency(r.gross) },
    { key: 'additions', label: 'Additions', align: 'right', render: (r) => formatCurrency(r.additions) },
    { key: 'advanceRecovered', label: 'Advance recovered', align: 'right', render: (r) => formatCurrency(r.advanceRecovered) },
    { key: 'otherDeductions', label: 'Other deductions', align: 'right', render: (r) => formatCurrency(r.otherDeductions) },
    { key: 'netPaid', label: 'Net paid', align: 'right', render: (r) => <span className="font-semibold tabular-nums">{formatCurrency(r.netPaid)}</span> },
    { key: 'advancesGiven', label: 'Advances given', align: 'right', render: (r) => formatCurrency(r.advancesGiven) },
  ];

  const balanceColumns = [
    { key: 'driver', label: 'Driver', wrap: true, render: (r) => <DriverCell id={r.driverId} name={r.name} code={r.driverCode} /> },
    { key: 'site', label: 'Site', wrap: true, render: (r) => siteNames[r.siteId] ?? '—' },
    { key: 'given', label: 'Given', align: 'right', render: (r) => formatCurrency(r.given) },
    { key: 'recovered', label: 'Recovered', align: 'right', render: (r) => formatCurrency(r.recovered) },
    { key: 'balance', label: 'Still to recover', align: 'right', render: (r) => <span className="font-semibold tabular-nums">{formatCurrency(r.balance)}</span> },
    { key: 'status', label: '', card: 'aside', render: (r) => (r.employmentStatus === 'left' ? <span className="text-xs text-warning-600">Left</span> : '') },
  ];

  function buildPrintReport() {
    const driver = { key: 'driver', label: 'Driver', render: (r) => [r.name, r.driverCode] };
    const site = (label) => ({ key: 'site', label, render: (r) => siteNames[r.siteId] ?? '—' });
    const money = (key, label) => ({ key, label, align: 'right', render: (r) => formatCurrency(r[key]) });
    const printColumns = {
      salary: [
        { key: 'month', label: 'Month', render: (r) => formatMonth(r.month) },
        site('Site'),
        { key: 'payments', label: 'Drivers paid', align: 'right', render: (r) => String(r.payments) },
        money('gross', 'Earned'),
        money('additions', 'Additions'),
        money('advanceRecovered', 'Advance recovered'),
        money('otherDeductions', 'Other deductions'),
        money('netPaid', 'Net paid'),
        money('advancesGiven', 'Advances given'),
      ],
      attendance: [
        driver,
        site('Site now'),
        { key: 'present', label: 'Present', align: 'right', render: (r) => String(r.counts.present) },
        { key: 'half', label: 'Half day', align: 'right', render: (r) => String(r.counts.half_day) },
        { key: 'leave', label: 'Leave', align: 'right', render: (r) => String(r.counts.leave) },
        { key: 'weekOff', label: 'Week off', align: 'right', render: (r) => String(r.counts.week_off ?? 0) },
        { key: 'holiday', label: 'Holiday', align: 'right', render: (r) => String(r.counts.holiday ?? 0) },
        { key: 'absent', label: 'Absent', align: 'right', render: (r) => String(r.counts.absent) },
        { key: 'worked', label: 'Days worked', align: 'right', render: (r) => formatDays(r.daysWorked) },
      ],
      balances: [driver, site('Site'), money('given', 'Given'), money('recovered', 'Recovered'), money('balance', 'Still to recover')],
    };
    const plain = (cols) => printColumns[cols];
    return {
      title: 'Driver Reports',
      filters: [
        { label: 'Period', value: `${formatMonth(from)} – ${formatMonth(to)}` },
        { label: 'Site', value: siteId ? (siteNames[siteId] ?? siteId) : 'All sites' },
      ],
      summary: totals
        ? [
            { label: 'Net salary paid', value: formatCurrency(totals.netPaid) },
            { label: 'Advances given', value: formatCurrency(totals.advancesGiven) },
            { label: 'Advance recovered', value: formatCurrency(totals.advanceRecovered) },
          ]
        : [{ label: 'Drivers with attendance', value: formatNumber(report.attendance.length) }],
      sections: [
        ...(report.salary ? [{ title: 'Salary by month and site', rows: report.salary, getRowKey: (r) => `${r.month}-${r.siteId}`, emptyMessage: 'No salary paid in this period.', columns: plain('salary') }] : []),
        { title: 'Attendance by driver', rows: report.attendance, getRowKey: (r) => r.driverId, emptyMessage: 'No attendance marked in this period.', columns: plain('attendance') },
        ...(report.advanceBalances
          ? [{ title: 'Advances still to recover (today)', rows: report.advanceBalances, getRowKey: (r) => r.driverId, emptyMessage: 'No advance is waiting to be recovered.', columns: plain('balances') }]
          : []),
      ],
    };
  }

  const monthOptions = recentMonths(36);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 page-head">
        <div>
          <PageTitle className="text-xl font-semibold text-steel-900">Driver Reports</PageTitle>
          <p className="mt-1 text-steel-500">Attendance{seesSalary ? ', salary paid and advances' : ''} over a period of up to {MAX_MONTHS} months.</p>
        </div>
        {report && <PrintReportButton buildReport={buildPrintReport} onError={setError} />}
      </div>

      <div className={`mb-4 grid gap-3 sm:grid-cols-2 ${canPickSite ? 'lg:grid-cols-3' : ''} lg:max-w-3xl`}>
        <Select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From month">
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              From {formatMonth(m)}
            </option>
          ))}
        </Select>
        <Select value={to} onChange={(e) => setTo(e.target.value)} aria-label="To month">
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              To {formatMonth(m)}
            </option>
          ))}
        </Select>
        {canPickSite && (
          <Select value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="Site">
            <option value="">All sites</option>
            {Object.entries(siteNames).map(([id, name]) => (
              <option key={id} value={id} data-added={id}>
                {name}
              </option>
            ))}
          </Select>
        )}
      </div>

      <Alert tone="error">{rangeError ?? error}</Alert>

      {!report ? (
        !error && !rangeError && <Spinner label="Loading reports" />
      ) : (
        <>
          {totals && (
            <SummaryTiles>
              <SummaryTile label="Net salary paid" value={formatCurrency(totals.netPaid)} detail={`${totals.payments} payment${totals.payments === 1 ? '' : 's'}`} />
              <SummaryTile label="Salary earned" value={formatCurrency(totals.gross)} />
              <SummaryTile label="Advances given" value={formatCurrency(totals.advancesGiven)} />
              <SummaryTile label="Advance recovered" value={formatCurrency(totals.advanceRecovered)} />
            </SummaryTiles>
          )}

          {report.salary && (
            <Card title="Salary by month and site" subtitle="A salary is split between the sites its days were worked at. Advances are shown at the site they were given at." className="mb-4">
              <div className="-mx-4 -my-4 sm:-mx-5">
                <Table columns={salaryColumns} rows={report.salary} getRowKey={(r) => `${r.month}-${r.siteId}`} emptyMessage="No salary paid or advances given in this period." phoneCards />
              </div>
            </Card>
          )}

          <Card title="Attendance by driver" subtitle="Marks made at the chosen sites in this period." className="mb-4">
            <div className="-mx-4 -my-4 sm:-mx-5">
              <Table columns={attendanceColumns} rows={report.attendance} getRowKey={(r) => r.driverId} emptyMessage="No attendance marked in this period." phoneCards cardCols={3} />
            </div>
          </Card>

          {report.advanceBalances && (
            <Card title="Advances still to recover" subtitle="As of today, for drivers at the chosen sites.">
              <div className="-mx-4 -my-4 sm:-mx-5">
                <Table columns={balanceColumns} rows={report.advanceBalances} getRowKey={(r) => r.driverId} emptyMessage="No advance is waiting to be recovered." phoneCards />
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
