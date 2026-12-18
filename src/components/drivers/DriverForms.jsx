import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { driversApi, listAll, machineryApi, vehiclesApi } from '../../api/client';
import { Alert, Badge, Button, Field, Input, Modal, Select, Spinner, SummaryTile, SummaryTiles, Table } from '../ui';
import useSiteNames from '../../hooks/useSiteNames';
import {
  ATTENDANCE_BY_VALUE,
  MAX_EMI_MONTHS,
  attendanceLine,
  PAYMENT_MODES,
  REPAYMENTS,
  addMonths,
  emiAmountFor,
  lastEmiMonth,
  paymentModeLabel,
  repaymentLabel,
  assetTypeLabel,
  formatCurrency,
  formatDateOnly,
  formatDays,
  formatMonth,
  licenceStatus,
  machineryLabel,
  rateLabel,
  salaryTypeLabel,
  todayDateOnly,
} from '../../config/drivers';

export const textareaClasses =
  'w-full rounded border border-steel-200 bg-surface px-3 py-2 text-sm focus:border-brand-600 focus:ring-2 focus:ring-brand-600/25 focus:outline-none';

// ---------------------------------------------------------------------------------------------------------------------
// Small display pieces

export function DriverStatusBadge({ driver }) {
  return driver.employmentStatus === 'left' ? <Badge tone="neutral">Left</Badge> : <Badge tone="success">Working</Badge>;
}

export function LicenceBadge({ expiry }) {
  const status = licenceStatus(expiry);
  if (!status) return <span className="text-steel-400">—</span>;
  return (
    <span className="flex flex-col items-start gap-0.5">
      <Badge tone={status.tone}>{status.label}</Badge>
      {status.tone !== 'success' && <span className="text-xs text-steel-500">{formatDateOnly(expiry)}</span>}
      {status.tone === 'success' && <span className="text-xs text-steel-500">till {formatDateOnly(expiry)}</span>}
    </span>
  );
}

export function AttendanceBadge({ status }) {
  const meta = ATTENDANCE_BY_VALUE[status];
  if (!meta) return <span className="text-steel-400">Not marked</span>;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function assetHref(assetType, recordId) {
  if (!recordId) return null;
  return assetType === 'MACHINERY' ? `/machinery/${recordId}` : `/vehicles/${recordId}`;
}

// The vehicle or machine: its name (linked to its page) over "Vehicle · VEH-0001".
export function AssetCell({ assignment, empty = 'Not assigned' }) {
  if (!assignment) return <span className="text-steel-400">{empty}</span>;
  const href = assetHref(assignment.assetType, assignment.assetRecordId);
  const name = assignment.assetLabel ?? assignment.assetId;
  return (
    <span className="flex flex-col">
      {href ? (
        <Link to={href} className="font-semibold text-brand-600 hover:underline">
          {name}
        </Link>
      ) : (
        <span className="font-semibold text-steel-900">{name}</span>
      )}
      <span className="text-xs text-steel-500">
        {assetTypeLabel(assignment.assetType)} · {assignment.assetId}
      </span>
    </span>
  );
}

export function DriverCell({ id, name, code }) {
  return (
    <span className="flex flex-col">
      <Link to={`/drivers/${id}`} className="font-semibold text-brand-600 hover:underline">
        {name}
      </Link>
      {code && <span className="text-xs text-steel-500">{code}</span>}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Form helpers

function useForm(initial) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = (field) => (event) => {
    const { value } = event.target;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  return { form, setForm, errors, setErrors, set };
}

function FormModal({ title, description, submitLabel, danger = false, onClose, onSubmit, error, saving, wide = false, children }) {
  return (
    <Modal open onClose={onClose} title={title} description={description} wide={wide}>
      <form onSubmit={onSubmit} noValidate>
        <Alert tone="error">{error}</Alert>
        {children}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={saving}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DateField({ label, value, onChange, error, min, hint, required = true }) {
  return (
    <Field label={label} required={required} error={error} hint={hint}>
      {({ id, invalid, describedBy }) => (
        <Input id={id} type="date" min={min} max={todayDateOnly()} invalid={invalid} describedBy={describedBy} value={value} onChange={onChange} />
      )}
    </Field>
  );
}

function NotesField({ value, onChange, label = 'Notes', error, hint }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {({ id, invalid, describedBy }) => (
        <textarea id={id} rows={2} maxLength={500} aria-invalid={invalid || undefined} aria-describedby={describedBy} value={value} onChange={onChange} className={textareaClasses} />
      )}
    </Field>
  );
}

function useSubmit(action, onDone) {
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  async function run(...args) {
    setSaving(true);
    setError(null);
    try {
      const result = await action(...args);
      onDone(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }
  return { error, saving, run };
}

function DriverHeader({ driver }) {
  if (!driver) return null;
  return (
    <p className="mb-4 rounded bg-steel-50 px-3 py-2 text-sm text-steel-700">
      <span className="font-semibold text-steel-900">{driver.name}</span>
      {driver.driverCode ? ` · ${driver.driverCode}` : ''}
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Assign a driver to a vehicle or machine

export function AssignDriverModal({ driver: presetDriver = null, onClose, onDone }) {
  const siteNames = useSiteNames();
  const { form, errors, setErrors, set, setForm } = useForm({
    driverId: presetDriver ? String(presetDriver.id) : '',
    assetType: 'VEHICLE',
    assetId: '',
    startDate: todayDateOnly(),
    notes: '',
  });
  const [drivers, setDrivers] = useState(presetDriver ? [presetDriver] : null);
  const [vehicles, setVehicles] = useState(null);
  const [machinery, setMachinery] = useState(null);
  const [current, setCurrent] = useState([]);
  const { error, saving, run } = useSubmit((payload) => driversApi.assign(payload), onDone);

  useEffect(() => {
    if (!presetDriver) listAll(driversApi.list, { status: 'working' }).then((r) => setDrivers(r.data)).catch(() => setDrivers([]));
    listAll(vehiclesApi.list).then((r) => setVehicles(r.data.filter((v) => v.status === 'active'))).catch(() => setVehicles([]));
    listAll(machineryApi.list, { sort: 'rcpl:asc' }).then((r) => setMachinery(r.data.filter((m) => m.status === 'active'))).catch(() => setMachinery([]));
    listAll(driversApi.listAssignments, { status: 'current' }).then((r) => setCurrent(r.data)).catch(() => setCurrent([]));
  }, [presetDriver]);

  const assets = (form.assetType === 'VEHICLE' ? vehicles : machinery) ?? [];
  const driver = drivers?.find((d) => String(d.id) === form.driverId) ?? null;
  const asset = assets.find((a) => a.assetId === form.assetId) ?? null;
  const assetName = (a) => (form.assetType === 'VEHICLE' ? a.registrationNumber : machineryLabel(a));
  const assetHolder = current.find((c) => c.assetType === form.assetType && c.assetId === form.assetId && String(c.driverId) !== form.driverId);
  const driverOn = current.find((c) => String(c.driverId) === form.driverId);
  const moves = driver && asset?.currentSiteId && Number(asset.currentSiteId) !== Number(driver.siteId);

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!form.driverId) found.driverId = 'Choose a driver.';
    if (!form.assetId) found.assetId = form.assetType === 'VEHICLE' ? 'Choose a vehicle.' : 'Choose a machine.';
    if (!form.startDate) found.startDate = 'Enter the date the driver starts on it.';
    else if (form.startDate > todayDateOnly()) found.startDate = "The date can't be in the future.";
    setErrors(found);
    if (Object.keys(found).length) return;
    run({ driverId: Number(form.driverId), assetType: form.assetType, assetId: form.assetId, startDate: form.startDate, notes: form.notes || undefined });
  }

  const loading = drivers === null || vehicles === null || machinery === null;

  return (
    <FormModal title="Assign driver" description="Put a driver on a vehicle or machine. One driver drives one vehicle or machine at a time." submitLabel="Assign" onClose={onClose} onSubmit={submit} error={error} saving={saving}>
      {presetDriver && <DriverHeader driver={presetDriver} />}
      {!presetDriver && (
        <Field label="Driver" required error={errors.driverId}>
          {({ id, invalid, describedBy }) => (
            <Select id={id} invalid={invalid} describedBy={describedBy} value={form.driverId} onChange={set('driverId')} disabled={loading}>
              <option value="">{loading ? 'Loading…' : drivers.length ? 'Choose a driver' : 'No working drivers'}</option>
              {(drivers ?? []).map((d) => (
                <option key={d.id} value={d.id} data-added={d.id}>
                  {d.name} ({d.driverCode}){siteNames[d.siteId] ? ` — ${siteNames[d.siteId]}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Asset type" required>
          {({ id }) => (
            <Select id={id} value={form.assetType} onChange={(e) => setForm((f) => ({ ...f, assetType: e.target.value, assetId: '' }))}>
              <option value="VEHICLE">Vehicle</option>
              <option value="MACHINERY">Machinery</option>
            </Select>
          )}
        </Field>
        <DateField label="From date" value={form.startDate} onChange={set('startDate')} error={errors.startDate} min={driver?.joiningDate} />
      </div>
      <Field label={form.assetType === 'VEHICLE' ? 'Vehicle' : 'Machine'} required error={errors.assetId}>
        {({ id, invalid, describedBy }) => (
          <Select id={id} invalid={invalid} describedBy={describedBy} value={form.assetId} onChange={set('assetId')} disabled={loading}>
            <option value="">{loading ? 'Loading…' : assets.length ? 'Choose one' : 'None available'}</option>
            {assets.map((a) => (
              <option key={a.assetId} value={a.assetId} data-added={a.id}>
                {assetName(a)} ({a.assetId}){a.currentSiteId && siteNames[a.currentSiteId] ? ` — ${siteNames[a.currentSiteId]}` : ''}
              </option>
            ))}
          </Select>
        )}
      </Field>

      {(driverOn || assetHolder || moves) && (
        <ul className="mb-3 list-disc space-y-1 rounded bg-warning-50 py-2 pr-3 pl-7 text-sm text-steel-800">
          {driverOn && (
            <li>
              {driver?.name ?? 'This driver'} is now on <strong>{driverOn.assetLabel ?? driverOn.assetId}</strong>. That ends the day before the from date.
            </li>
          )}
          {assetHolder && (
            <li>
              {assetHolder.assetLabel ?? assetHolder.assetId} is now driven by <strong>{assetHolder.driverName}</strong>. That ends the day before the from date.
            </li>
          )}
          {moves && (
            <li>
              {driver.name} moves to <strong>{siteNames[asset.currentSiteId] ?? 'the asset’s site'}</strong>, where this {assetTypeLabel(form.assetType).toLowerCase()} is.
            </li>
          )}
        </ul>
      )}

      <NotesField value={form.notes} onChange={set('notes')} />
    </FormModal>
  );
}

export function EndAssignmentModal({ assignment, onClose, onDone }) {
  const { form, errors, setErrors, set } = useForm({ endDate: todayDateOnly() });
  const { error, saving, run } = useSubmit((payload) => driversApi.endAssignment(assignment.id, payload), onDone);

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!form.endDate) found.endDate = 'Enter the last day.';
    else if (form.endDate < assignment.startDate) found.endDate = `The last day can't be before ${formatDateOnly(assignment.startDate)}.`;
    setErrors(found);
    if (!Object.keys(found).length) run({ endDate: form.endDate });
  }

  return (
    <FormModal
      title="End assignment"
      description={`${assignment.driverName} on ${assignment.assetLabel ?? assignment.assetId}, since ${formatDateOnly(assignment.startDate)}.`}
      submitLabel="End assignment"
      onClose={onClose}
      onSubmit={submit}
      error={error}
      saving={saving}
    >
      <DateField label="Last day on it" value={form.endDate} onChange={set('endDate')} error={errors.endDate} min={assignment.startDate} />
    </FormModal>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Advances

export function AdvanceModal({ driver: presetDriver = null, advance = null, onClose, onDone }) {
  const isEdit = Boolean(advance);
  const siteNames = useSiteNames();
  const initialDate = advance?.advanceDate ?? todayDateOnly();
  const { form, setForm, errors, setErrors, set } = useForm({
    driverId: advance ? String(advance.driverId) : presetDriver ? String(presetDriver.id) : '',
    advanceDate: initialDate,
    amount: advance ? String(advance.amount) : '',
    paymentMode: advance?.paymentMode ?? 'cash',
    repayment: advance?.repayment ?? 'one_time',
    emiMonths: advance?.emiMonths ? String(advance.emiMonths) : '',
    emiStartMonth: advance?.emiStartMonth ?? addMonths(initialDate.slice(0, 7), 1),
    notes: advance?.notes ?? '',
  });
  const [drivers, setDrivers] = useState(presetDriver || isEdit ? [] : null);
  const { error, saving, run } = useSubmit(
    (payload) => (isEdit ? driversApi.updateAdvance(advance.id, payload) : driversApi.createAdvance(payload)),
    onDone
  );

  useEffect(() => {
    if (presetDriver || isEdit) return;
    listAll(driversApi.list, { status: 'working' }).then((r) => setDrivers(r.data)).catch(() => setDrivers([]));
  }, [presetDriver, isEdit]);

  const isEmi = form.repayment === 'emi';
  const advanceMonth = (form.advanceDate || todayDateOnly()).slice(0, 7);
  // The first EMI can be from the advance's own month up to 12 months later.
  const startMonths = Array.from({ length: 13 }, (_, i) => addMonths(advanceMonth, i));
  const months = Number(form.emiMonths);
  const emiAmount = emiAmountFor(form.amount, months);
  const lastMonth = lastEmiMonth(form.amount, emiAmount, form.emiStartMonth);

  // Moving the advance date keeps the first EMI the month after it, unless that month is still allowed.
  function changeDate(event) {
    const value = event.target.value;
    setForm((f) => {
      const month = (value || todayDateOnly()).slice(0, 7);
      const keep = f.emiStartMonth >= month && f.emiStartMonth <= addMonths(month, 12);
      return { ...f, advanceDate: value, emiStartMonth: keep ? f.emiStartMonth : addMonths(month, 1) };
    });
    setErrors((e) => ({ ...e, advanceDate: undefined, emiStartMonth: undefined }));
  }

  function submit(event) {
    event.preventDefault();
    const found = {};
    const amount = Number(form.amount);
    if (!form.driverId) found.driverId = 'Choose a driver.';
    if (!form.advanceDate) found.advanceDate = 'Enter the date.';
    if (form.amount === '') found.amount = 'Enter the amount.';
    else if (!(Math.round(amount * 100) > 0)) found.amount = 'The amount must be more than 0.';
    else if (isEdit && amount < (advance.recovered ?? 0)) found.amount = `${formatCurrency(advance.recovered)} is already recovered, so it can't be less than that.`;
    if (isEmi) {
      if (form.emiMonths === '') found.emiMonths = 'Enter the number of months.';
      else if (!Number.isInteger(months) || months < 2 || months > MAX_EMI_MONTHS) found.emiMonths = `Enter a whole number from 2 to ${MAX_EMI_MONTHS}.`;
      else if (amount > 0 && amount < months) found.emiMonths = `An EMI must be at least ₹1. Choose at most ${Math.floor(amount)} months for this amount.`;
      if (!form.emiStartMonth) found.emiStartMonth = 'Choose the first month.';
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    run({
      driverId: Number(form.driverId),
      advanceDate: form.advanceDate,
      amount,
      paymentMode: form.paymentMode,
      repayment: form.repayment,
      ...(isEmi ? { emiMonths: months, emiStartMonth: form.emiStartMonth } : {}),
      notes: form.notes || null,
    });
  }

  const header = advance ? { name: advance.driverName, driverCode: advance.driverCode } : presetDriver;

  return (
    <FormModal
      title={isEdit ? 'Edit advance' : 'Give advance'}
      description="Money given before payday. It is deducted from the driver's salary, all at once or in monthly EMIs."
      submitLabel={isEdit ? 'Save changes' : 'Record advance'}
      onClose={onClose}
      onSubmit={submit}
      error={error}
      saving={saving}
    >
      {header ? (
        <DriverHeader driver={header} />
      ) : (
        <Field label="Driver" required error={errors.driverId}>
          {({ id, invalid, describedBy }) => (
            <Select id={id} invalid={invalid} describedBy={describedBy} value={form.driverId} onChange={set('driverId')} disabled={drivers === null}>
              <option value="">{drivers === null ? 'Loading…' : 'Choose a driver'}</option>
              {(drivers ?? []).map((d) => (
                <option key={d.id} value={d.id} data-added={d.id}>
                  {d.name} ({d.driverCode}){siteNames[d.siteId] ? ` — ${siteNames[d.siteId]}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}
      {isEdit && advance.recovered > 0 && (
        <p className="mb-4 rounded bg-steel-50 px-3 py-2 text-sm text-steel-700">
          {formatCurrency(advance.recovered)} already recovered from salary · {formatCurrency(advance.remaining)} left. Changes apply to what is left.
        </p>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <DateField label="Date" value={form.advanceDate} onChange={changeDate} error={errors.advanceDate} />
        <Field label="Amount (₹)" required error={errors.amount}>
          {({ id, invalid, describedBy }) => (
            <Input id={id} type="number" inputMode="decimal" min={0} step="any" invalid={invalid} describedBy={describedBy} value={form.amount} onChange={set('amount')} />
          )}
        </Field>
        <Field label="Paid by">
          {({ id }) => (
            <Select id={id} value={form.paymentMode} onChange={set('paymentMode')}>
              {PAYMENT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Recover from salary">
          {({ id }) => (
            <Select id={id} value={form.repayment} onChange={set('repayment')}>
              {REPAYMENTS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {isEmi && (
          <>
            <Field label="EMI for (months)" required error={errors.emiMonths}>
              {({ id, invalid, describedBy }) => (
                <Input id={id} type="number" inputMode="numeric" min={2} max={MAX_EMI_MONTHS} step={1} invalid={invalid} describedBy={describedBy} value={form.emiMonths} onChange={set('emiMonths')} />
              )}
            </Field>
            <Field label="First EMI from salary of" required error={errors.emiStartMonth}>
              {({ id, invalid, describedBy }) => (
                <Select id={id} invalid={invalid} describedBy={describedBy} value={form.emiStartMonth} onChange={set('emiStartMonth')}>
                  {startMonths.map((m) => (
                    <option key={m} value={m}>
                      {formatMonth(m)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
      </div>
      {isEmi && (
        <>
          <SummaryTiles className="mb-2">
            <SummaryTile surface="bg-steel-50" label="Advance" value={formatCurrency(Number(form.amount) || 0)} />
            <SummaryTile surface="bg-steel-50" label="EMI months" value={Number.isInteger(months) && months > 0 ? months : '—'} />
            <SummaryTile
              surface="bg-steel-50"
              label="Monthly EMI"
              value={emiAmount ? formatCurrency(emiAmount) : '—'}
              detail={emiAmount && lastMonth ? `${formatMonth(form.emiStartMonth)} to ${formatMonth(lastMonth)}` : undefined}
            />
          </SummaryTiles>
          <p className="mb-4 text-xs text-steel-500">
            The EMI is deducted from each month's salary until the advance is recovered. If a salary is less than the EMI, only what it allows is deducted and
            the EMIs run on for longer.
          </p>
        </>
      )}
      <NotesField value={form.notes} onChange={set('notes')} />
    </FormModal>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// An advance's repayment history

export function RepaymentsModal({ advance, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    driversApi
      .advanceRepayments(advance.id)
      .then((r) => current && setData(r.data))
      .catch((err) => current && setError(err.message));
    return () => {
      current = false;
    };
  }, [advance.id]);

  const a = data?.advance ?? advance;
  return (
    <Modal open onClose={onClose} title="Advance repayments" description={`${a.driverName ?? ''} · ${formatCurrency(a.amount)} given on ${formatDateOnly(a.advanceDate)}`} wide>
      <Alert tone="error">{error}</Alert>
      {!data ? (
        !error && <Spinner label="Loading repayments" />
      ) : (
        <>
          <SummaryTiles className="mb-4">
            <SummaryTile surface="bg-steel-50" label="Advance" value={formatCurrency(a.amount)} detail={a.repayment === 'emi' ? `From ${formatMonth(a.emiStartMonth)}` : 'One time'} />
            {a.repayment === 'emi' && <SummaryTile surface="bg-steel-50" label="Monthly EMI" value={formatCurrency(a.emiAmount)} detail={`${a.emiMonths} months`} />}
            <SummaryTile surface="bg-steel-50" label="Recovered" value={formatCurrency(a.recovered)} tone="text-success-600" />
            <SummaryTile surface="bg-steel-50" label="Left to recover" value={formatCurrency(a.remaining)} tone={a.remaining > 0 ? 'text-warning-600' : 'text-steel-900'} detail={a.remaining > 0 ? undefined : 'Fully recovered'} />
          </SummaryTiles>
          <div className="rounded border border-steel-200">
            <Table
              columns={[
                { key: 'month', label: 'Salary of', render: (p) => formatMonth(p.salaryMonth) },
                { key: 'paid', label: 'Paid on', render: (p) => `${formatDateOnly(p.paidDate)} · ${paymentModeLabel(p.paymentMode)}` },
                { key: 'amount', label: 'Deducted', align: 'right', render: (p) => <span className="font-semibold tabular-nums">{formatCurrency(p.amount)}</span> },
                { key: 'left', label: 'Left after', align: 'right', render: (p) => <span className="tabular-nums">{formatCurrency(p.balanceAfter)}</span> },
              ]}
              rows={data.repayments}
              getRowKey={(p) => p.paymentId}
              emptyMessage="Nothing recovered from salary yet."
              phoneCards
            />
          </div>
        </>
      )}
      <div className="flex justify-end pt-4">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}

// Small text under an advance: how it is recovered and what is left.
export function AdvanceRecovery({ advance }) {
  return (
    <span className="flex flex-col">
      <span>{repaymentLabel(advance)}</span>
      {advance.repayment === 'emi' && <span className="text-xs text-steel-500">from {formatMonth(advance.emiStartMonth)}</span>}
    </span>
  );
}

export function AdvanceLeft({ advance }) {
  if (advance.status === 'active' && advance.remaining === 0) return <Badge tone="success">Recovered</Badge>;
  return (
    <span className="flex flex-col items-end">
      <span className="font-semibold tabular-nums">{formatCurrency(advance.remaining)}</span>
      {advance.recovered > 0 && <span className="text-xs text-steel-500">{formatCurrency(advance.recovered)} recovered</span>}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Pay a month's salary (from a salary-sheet row)

function money(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function PaySalaryModal({ row, month, onClose, onDone }) {
  const { form, errors, setErrors, set } = useForm({
    paidDate: todayDateOnly() < `${month}-01` ? `${month}-01` : todayDateOnly(),
    paymentMode: 'cash',
    advanceDeduction: row.suggestedDeduction ? String(row.suggestedDeduction) : '0',
    otherAddition: '',
    otherDeduction: '',
    notes: '',
  });
  const { error, saving, run } = useSubmit((payload) => driversApi.pay(payload), onDone);

  const net = useMemo(
    () => Math.round((money(row.grossAmount) + money(form.otherAddition) - money(form.advanceDeduction) - money(form.otherDeduction)) * 100) / 100,
    [row.grossAmount, form.otherAddition, form.advanceDeduction, form.otherDeduction]
  );

  function submit(event) {
    event.preventDefault();
    const found = {};
    const adv = money(form.advanceDeduction);
    if (!form.paidDate) found.paidDate = 'Enter the payment date.';
    else if (form.paidDate < `${month}-01`) found.paidDate = `The date can't be before ${formatDateOnly(`${month}-01`)}.`;
    if (adv < 0) found.advanceDeduction = "This can't be negative.";
    else if (adv > row.advanceBalance) found.advanceDeduction = `Only ${formatCurrency(row.advanceBalance)} of advance is still to be recovered.`;
    if (money(form.otherAddition) < 0) found.otherAddition = "This can't be negative.";
    if (money(form.otherDeduction) < 0) found.otherDeduction = "This can't be negative.";
    if ((money(form.otherAddition) > 0 || money(form.otherDeduction) > 0) && !form.notes.trim()) found.notes = 'Say what the other additions or deductions are for.';
    if (net < 0) found.advanceDeduction = found.advanceDeduction ?? 'The deductions are more than the salary. Deduct less this month.';
    setErrors(found);
    if (Object.keys(found).length) return;
    run({
      driverId: row.id,
      month,
      paidDate: form.paidDate,
      paymentMode: form.paymentMode,
      advanceDeduction: adv,
      otherAddition: money(form.otherAddition),
      otherDeduction: money(form.otherDeduction),
      notes: form.notes || null,
    });
  }

  const c = row.counts;
  const open = row.advances ?? [];
  const due = row.advanceDue ?? { emi: 0, oneTime: 0, total: 0 };
  const dueDetail = [due.emi > 0 ? `EMI ${formatCurrency(due.emi)}` : null, due.oneTime > 0 ? `one-time ${formatCurrency(due.oneTime)}` : null].filter(Boolean).join(' + ') || undefined;
  const advanceHint =
    row.advanceBalance > 0
      ? `Filled in with what is due${row.suggestedDeduction < due.total ? ', as much as the salary allows' : ''}. You can deduct more (up to ${formatCurrency(row.advanceBalance)}) or less; the rest is recovered later.`
      : 'No advance to recover.';
  const amountField = (field, label, hint) => (
    <Field label={label} error={errors[field]} hint={hint}>
      {({ id, invalid, describedBy }) => (
        <Input id={id} type="number" inputMode="decimal" min={0} step="any" invalid={invalid} describedBy={describedBy} value={form[field]} onChange={set(field)} />
      )}
    </Field>
  );

  return (
    <FormModal title={`Pay salary — ${formatMonth(month)}`} submitLabel="Pay salary" onClose={onClose} onSubmit={submit} error={error} saving={saving} wide>
      <DriverHeader driver={row} />
      <SummaryTiles className="mb-4">
        <SummaryTile surface="bg-steel-50" label="Rate" value={formatCurrency(row.salaryRate)} detail={`${salaryTypeLabel(row.salaryType)}, ${rateLabel(row.salaryType)}`} />
        <SummaryTile
          surface="bg-steel-50"
          label="Paid days"
          value={formatDays(row.paidDays)}
          detail={`${attendanceLine(c)}${row.notMarked ? ` · ${row.notMarked} not marked` : ''}`}
        />
        <SummaryTile surface="bg-steel-50" label="Salary earned" value={formatCurrency(row.grossAmount)} />
        <SummaryTile surface="bg-steel-50" label="Advance to recover" value={formatCurrency(row.advanceBalance)} />
        {row.advanceBalance > 0 && <SummaryTile surface="bg-steel-50" label="Advance due this month" value={formatCurrency(due.total)} detail={dueDetail} />}
      </SummaryTiles>
      {open.length > 0 && (
        <ul className="mb-4 divide-y divide-steel-100 rounded border border-steel-200 text-sm">
          {open.map((a) => (
            <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2">
              <span className="text-steel-700">
                {formatCurrency(a.amount)} on {formatDateOnly(a.advanceDate)} · {repaymentLabel(a)}
                <span className="block text-xs text-steel-500">
                  {formatCurrency(a.remaining)} left
                  {a.repayment === 'emi' && a.due === 0 && a.emiStartMonth > month ? ` · EMIs start ${formatMonth(a.emiStartMonth)}` : ''}
                </span>
              </span>
              <span className="font-semibold tabular-nums text-steel-900">{a.due > 0 ? `${formatCurrency(a.due)} due` : 'Nothing due'}</span>
            </li>
          ))}
        </ul>
      )}
      {row.notMarked > 0 && (
        <Alert tone="warning">
          {row.notMarked} day{row.notMarked === 1 ? ' is' : 's are'} not marked this month. Unmarked days are not paid. Mark attendance first if they should be.
        </Alert>
      )}
      <div className="grid gap-x-4 sm:grid-cols-2">
        {amountField('advanceDeduction', 'Advance deducted (₹)', advanceHint)}
        {amountField('otherAddition', 'Other additions (₹)', 'Bonus, overtime, allowance…')}
        {amountField('otherDeduction', 'Other deductions (₹)', 'Fine, damage…')}
        <DateField label="Paid on" value={form.paidDate} onChange={set('paidDate')} error={errors.paidDate} min={`${month}-01`} />
        <Field label="Paid by">
          {({ id }) => (
            <Select id={id} value={form.paymentMode} onChange={set('paymentMode')}>
              {PAYMENT_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <NotesField value={form.notes} onChange={set('notes')} error={errors.notes} />
      <div className="mb-2 flex items-baseline justify-between rounded border border-steel-200 bg-steel-50 px-4 py-3">
        <span className="text-sm font-semibold text-steel-700">Net pay</span>
        <span className={`text-lg font-semibold tabular-nums ${net < 0 ? 'text-danger-600' : 'text-steel-900'}`}>{formatCurrency(net)}</span>
      </div>
      <p className="mb-2 text-xs text-steel-500">After payment, this month's attendance for {row.name} is locked. Deleting the payment unlocks it.</p>
    </FormModal>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Mark a driver as left

export function MarkLeftModal({ driver, onClose, onDone }) {
  const { form, errors, setErrors, set } = useForm({ leftDate: todayDateOnly() });
  const { error, saving, run } = useSubmit((payload) => driversApi.markLeft(driver.id, payload), onDone);

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!form.leftDate) found.leftDate = 'Enter the last working day.';
    else if (form.leftDate < driver.joiningDate) found.leftDate = `This can't be before the joining date (${formatDateOnly(driver.joiningDate)}).`;
    setErrors(found);
    if (!Object.keys(found).length) run({ leftDate: form.leftDate });
  }

  return (
    <FormModal title="Mark as left" description="The driver stops working here. Their records stay." submitLabel="Mark as left" danger onClose={onClose} onSubmit={submit} error={error} saving={saving}>
      <DriverHeader driver={driver} />
      {driver.currentAssignment && (
        <Alert tone="warning">
          {driver.name} is on {driver.currentAssignment.assetLabel ?? driver.currentAssignment.assetId}. That assignment ends on the last working day.
        </Alert>
      )}
      {driver.advances?.balance > 0 && (
        <Alert tone="warning">
          {formatCurrency(driver.advances.balance)} of advance is still to be recovered from {driver.name}. Deduct it from their last salary, or it stays
          unrecovered.
        </Alert>
      )}
      <DateField label="Last working day" value={form.leftDate} onChange={set('leftDate')} error={errors.leftDate} min={driver.joiningDate} />
    </FormModal>
  );
}
