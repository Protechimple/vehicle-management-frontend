import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { driversApi } from '../../api/client';
import { ActionLabel, Alert, BackLink, Badge, Button, Card, PageTitle, Spinner, SummaryTile, SummaryTiles, Table } from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import {
  AdvanceLeft,
  AdvanceModal,
  AdvanceRecovery,
  RepaymentsModal,
  AssetCell,
  AssignDriverModal,
  DriverStatusBadge,
  EndAssignmentModal,
  LicenceBadge,
  MarkLeftModal,
} from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import {
  ATTENDANCE,
  ATTENDANCE_BY_VALUE,
  addMonths,
  currentMonth,
  formatCurrency,
  formatDateOnly,
  formatDays,
  formatMonth,
  paymentModeLabel,
  rateLabel,
  salaryTypeLabel,
} from '../../config/drivers';

function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm wrap-break-word text-steel-900">{children || <span className="text-steel-400">—</span>}</dd>
    </div>
  );
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// One month as a calendar: each day coloured by its mark.
function MonthCalendar({ month, days }) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(y, m, 0).getDate();
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells = [...Array(offset).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  return (
    <div className="grid grid-cols-7 gap-1 text-center text-xs">
      {WEEKDAYS.map((d) => (
        <div key={d} className="pb-1 font-semibold text-steel-500">
          {d}
        </div>
      ))}
      {cells.map((day, index) =>
        day === null ? (
          <div key={`blank-${index}`} />
        ) : (
          <div
            key={day}
            title={days[day] ? `${ATTENDANCE_BY_VALUE[days[day].status]?.label}${days[day].note ? ` — ${days[day].note}` : ''}` : 'Not marked'}
            className={`rounded px-0.5 py-1.5 ${days[day] ? ATTENDANCE_BY_VALUE[days[day].status]?.cell : 'bg-steel-50 text-steel-400'}`}
          >
            <div className="font-semibold">{day}</div>
            <div className="text-[0.625rem] leading-3">{days[day] ? ATTENDANCE_BY_VALUE[days[day].status]?.code : '·'}</div>
          </div>
        )
      )}
    </div>
  );
}

export default function DriverDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuth();
  const seesSalary = can('DRIVER', 'SALARY');
  const siteNames = useSiteNames();

  const [driver, setDriver] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(location.state?.message ?? null);
  const [month, setMonth] = useState(currentMonth());
  const [register, setRegister] = useState(null);
  const [assignments, setAssignments] = useState(null);
  const [advances, setAdvances] = useState(null);
  const [viewingAdvance, setViewingAdvance] = useState(null);
  const [payments, setPayments] = useState(null);
  const [acting, setActing] = useState(null);
  const [ending, setEnding] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (location.state?.message) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const load = useCallback(async () => {
    try {
      const [d, a] = await Promise.all([driversApi.get(id), driversApi.listAssignments({ driverId: id, limit: 100 })]);
      setDriver(d.data);
      setAssignments(a.data);
      if (seesSalary) {
        const [adv, pay] = await Promise.all([driversApi.listAdvances({ driverId: id, limit: 50 }), driversApi.listPayments({ driverId: id, limit: 50 })]);
        setAdvances(adv.data);
        setPayments(pay.data);
      }
    } catch (err) {
      setError(err.message);
    }
  }, [id, seesSalary]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setRegister(null);
    driversApi
      .attendanceRegister({ driverId: id, month })
      .then((r) => setRegister(r.data.drivers[0] ?? null))
      .catch(() => setRegister(undefined));
  }, [id, month]);

  function done(message) {
    setActing(null);
    setEnding(null);
    setNotice(message);
    load();
  }

  async function rejoin() {
    setPending(true);
    setError(null);
    try {
      await driversApi.rejoin(id);
      done(`${driver.name} is marked as working again.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  async function handleDelete() {
    setPending(true);
    setDeleteError(null);
    try {
      await driversApi.remove(id, 'DELETE');
      navigate('/drivers', { state: { message: `${driver.name} was deleted.` } });
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setPending(false);
    }
  }

  if (!driver) {
    return (
      <div>
        <BackLink to="/drivers" label="Drivers" />
        <Alert tone="error">{error}</Alert>
        {!error && <Spinner label="Loading driver" />}
      </div>
    );
  }

  const working = driver.employmentStatus === 'working';
  const current = driver.currentAssignment;
  const currentRow = assignments?.find((a) => a.current);
  const counts = register?.counts;

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink to="/drivers" label="Drivers" />
      <div className="mt-1 mb-1 flex flex-wrap items-center justify-between gap-3 page-head">
        <div className="flex flex-wrap items-center gap-3">
          <PageTitle className="text-xl font-semibold text-steel-900">{driver.name}</PageTitle>
          <DriverStatusBadge driver={driver} />
        </div>
        <div className="flex flex-wrap gap-2">
          {working && (
            <Can resource="DRIVER" action="ASSIGN">
              <Button size="sm" onClick={() => setActing('assign')}>
                Assign vehicle / machine
              </Button>
            </Can>
          )}
          {working && seesSalary && (
            <Button size="sm" variant="secondary" onClick={() => setActing('advance')}>
              Give advance
            </Button>
          )}
          <Can resource="DRIVER" action="UPDATE">
            <Button size="sm" variant="secondary" as={Link} to={`/drivers/${id}/edit`}>
              Edit
            </Button>
            {working ? (
              <Button size="sm" variant="secondary" onClick={() => setActing('left')}>
                Mark as left
              </Button>
            ) : (
              <Button size="sm" variant="secondary" onClick={rejoin} loading={pending}>
                Mark as working
              </Button>
            )}
          </Can>
        </div>
      </div>
      <p className="mb-4 text-steel-600">
        {driver.driverCode} · {siteNames[driver.siteId] ?? 'Site'} ·{' '}
        {working ? (
          current ? (
            <>
              On <strong className="text-steel-900">{current.assetLabel ?? current.assetId}</strong> since {formatDateOnly(current.startDate)}
            </>
          ) : (
            'Not on any vehicle or machine'
          )
        ) : (
          `Left on ${formatDateOnly(driver.leftDate)}`
        )}
      </p>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <Card title="Details">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-4">
            <Detail label="Mobile">
              <a href={`tel:${driver.mobile}`} className="hover:underline">
                {driver.mobile}
              </a>
            </Detail>
            <Detail label="Site">{siteNames[driver.siteId]}</Detail>
            <Detail label="Joined">{formatDateOnly(driver.joiningDate)}</Detail>
            <Detail label="Left">{driver.leftDate ? formatDateOnly(driver.leftDate) : null}</Detail>
            <Detail label="Licence number">{driver.licenceNumber}</Detail>
            <Detail label="Licence type">{driver.licenceType}</Detail>
            <Detail label="Licence valid till">{driver.licenceExpiry ? <LicenceBadge expiry={driver.licenceExpiry} /> : null}</Detail>
            <Detail label="Salary type">{salaryTypeLabel(driver.salaryType)}</Detail>
            {seesSalary && (
              <Detail label="Salary">{driver.salaryRate == null ? <span className="text-warning-600">Not set</span> : `${formatCurrency(driver.salaryRate)} ${rateLabel(driver.salaryType)}`}</Detail>
            )}
            {seesSalary && driver.advances && <Detail label="Advance to recover">{formatCurrency(driver.advances.balance)}</Detail>}
            <div className="col-span-2">
              <Detail label="Address">{driver.address}</Detail>
            </div>
            {driver.notes && (
              <div className="col-span-2">
                <Detail label="Notes">{driver.notes}</Detail>
              </div>
            )}
          </dl>
          <Can resource="DRIVER" action="DELETE">
            <div className="mt-4 border-t border-steel-100 pt-3 text-sm">
              <button
                type="button"
                className="font-semibold text-danger-600 hover:underline"
                onClick={() => {
                  setDeleteError(null);
                  setDeleting(true);
                }}
              >
                <ActionLabel>Delete (added by mistake)</ActionLabel>
              </button>
            </div>
          </Can>
        </Card>

        <Card
          title={`Attendance — ${formatMonth(month)}`}
          actions={
            <div className="flex items-center gap-1">
              <Button size="sm" variant="secondary" icon={ChevronLeft} aria-label="Previous month" title="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))} />
              <Button
                size="sm"
                variant="secondary"
                icon={ChevronRight}
                aria-label="Next month"
                title="Next month"
                disabled={month >= currentMonth()}
                onClick={() => setMonth((m) => addMonths(m, 1))}
              />
            </div>
          }
        >
          {register === null ? (
            <Spinner label="Loading attendance" />
          ) : !register ? (
            <p className="text-sm text-steel-500">{driver.name} was not working in {formatMonth(month)}.</p>
          ) : (
            <>
              <SummaryTiles className="mb-4">
                {ATTENDANCE.map((a) => (
                  <SummaryTile key={a.value} surface="bg-steel-50" label={a.label} value={counts[a.value] ?? 0} marker={a.marker} />
                ))}
                {seesSalary && <SummaryTile surface="bg-steel-50" label="Paid days" value={formatDays(register.paidDays)} />}
                <SummaryTile surface="bg-steel-50" label="Not marked" value={register.notMarked} />
              </SummaryTiles>
              <MonthCalendar month={month} days={register.days} />
              {register.salaryPaid && <p className="mt-3 text-xs text-steel-500">Salary for this month is paid, so its attendance is locked.</p>}
            </>
          )}
        </Card>
      </div>

      <Card
        className="mt-4"
        title="Vehicles & machines driven"
        actions={
          currentRow && (
            <Can resource="DRIVER" action="ASSIGN">
              <Button size="sm" variant="secondary" onClick={() => setEnding(currentRow)}>
                End assignment
              </Button>
            </Can>
          )
        }
      >
        {assignments === null ? (
          <Spinner label="Loading assignments" />
        ) : (
          <div className="-mx-4 -my-4 sm:-mx-5">
            <Table
              columns={[
                { key: 'asset', label: 'Vehicle / Machine', wrap: 'wide', render: (a) => <AssetCell assignment={a} /> },
                { key: 'site', label: 'Site', wrap: true, render: (a) => a.siteName ?? '—' },
                { key: 'from', label: 'From', render: (a) => formatDateOnly(a.startDate) },
                { key: 'to', label: 'To', render: (a) => (a.current ? <Badge tone="success">Now</Badge> : formatDateOnly(a.endDate)) },
                { key: 'notes', label: 'Notes', wrap: 'wide', card: 'full', render: (a) => a.notes ?? '' },
              ]}
              rows={assignments}
              getRowKey={(a) => a.id}
              emptyMessage="Not assigned to any vehicle or machine yet."
              phoneCards
            />
          </div>
        )}
      </Card>

      {seesSalary && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card title="Salary payments">
            {payments === null ? (
              <Spinner label="Loading payments" />
            ) : (
              <div className="-mx-4 -my-4 sm:-mx-5">
                <Table
                  columns={[
                    { key: 'month', label: 'Month', render: (p) => formatMonth(p.salaryMonth) },
                    { key: 'days', label: 'Paid days', align: 'right', render: (p) => formatDays(p.paidDays) },
                    { key: 'net', label: 'Net paid', align: 'right', render: (p) => <span className="font-semibold tabular-nums">{formatCurrency(p.netAmount)}</span> },
                    { key: 'paid', label: 'Paid on', render: (p) => `${formatDateOnly(p.paidDate)} · ${paymentModeLabel(p.paymentMode)}` },
                  ]}
                  rows={payments}
                  getRowKey={(p) => p.id}
                  emptyMessage="No salary paid yet."
                  phoneCards
                />
              </div>
            )}
          </Card>
          <Card title="Advances" subtitle={driver.advances ? `Given ${formatCurrency(driver.advances.given)} · recovered ${formatCurrency(driver.advances.recovered)}` : undefined}>
            {advances === null ? (
              <Spinner label="Loading advances" />
            ) : (
              <div className="-mx-4 -my-4 sm:-mx-5">
                <Table
                  columns={[
                    { key: 'date', label: 'Date', render: (a) => formatDateOnly(a.advanceDate) },
                    {
                      key: 'amount',
                      label: 'Amount',
                      align: 'right',
                      render: (a) => (
                        <span className="flex flex-col items-end">
                          <span className="font-semibold tabular-nums">{formatCurrency(a.amount)}</span>
                          <span className="text-xs text-steel-500">{paymentModeLabel(a.paymentMode)}</span>
                        </span>
                      ),
                    },
                    {
                      key: 'recovery',
                      label: 'Recovery',
                      render: (a) => (
                        <span className="flex flex-col items-start gap-0.5">
                          <AdvanceRecovery advance={a} />
                          <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => setViewingAdvance(a)}>
                            <ActionLabel>Repayments</ActionLabel>
                          </button>
                        </span>
                      ),
                    },
                    { key: 'left', label: 'Left', align: 'right', render: (a) => <AdvanceLeft advance={a} /> },
                    { key: 'notes', label: 'Notes', wrap: true, card: 'full', render: (a) => a.notes ?? '' },
                  ]}
                  rows={advances}
                  getRowKey={(a) => a.id}
                  emptyMessage="No advances given."
                  phoneCards
                />
              </div>
            )}
          </Card>
        </div>
      )}

      {acting === 'assign' && <AssignDriverModal driver={driver} onClose={() => setActing(null)} onDone={() => done(`${driver.name} assigned.`)} />}
      {acting === 'advance' && <AdvanceModal driver={driver} onClose={() => setActing(null)} onDone={() => done('Advance recorded.')} />}
      {viewingAdvance && <RepaymentsModal advance={viewingAdvance} onClose={() => setViewingAdvance(null)} />}
      {acting === 'left' && <MarkLeftModal driver={driver} onClose={() => setActing(null)} onDone={() => done(`${driver.name} is marked as left.`)} />}
      {ending && <EndAssignmentModal assignment={ending} onClose={() => setEnding(null)} onDone={() => done('Assignment ended.')} />}

      <DeleteWordModal
        open={deleting}
        title={`Delete ${driver.name}?`}
        description="Only a driver with nothing recorded (no assignments, attendance, advances or salary) can be deleted. Otherwise mark them as left."
        onCancel={() => setDeleting(false)}
        onConfirm={handleDelete}
        pending={pending}
        error={deleteError}
      />
    </div>
  );
}
