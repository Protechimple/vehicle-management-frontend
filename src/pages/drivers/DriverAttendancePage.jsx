import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Lock } from 'lucide-react';
import { driversApi, listAll, sitesApi } from '../../api/client';
import { Alert, Button, Card, Field, Input, PageTitle, Select, Spinner, SummaryTile, SummaryTiles, Tabs } from '../../components/ui';
import { TABLE_TEXT, TD_CLASS, TH_CLASS } from '../../components/ui/Table';
import PrintReportButton from '../../components/PrintReport';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { ATTENDANCE, ATTENDANCE_BY_VALUE, currentMonth, formatDateOnly, formatDays, formatMonth, recentMonths, todayDateOnly } from '../../config/drivers';

// The site picker both tabs share: the user's only site is fixed; anyone with several picks one, or "All sites".
// Attendance is marked only at active sites; the register can also look back at archived ones.
function useSites() {
  const { canPickSite, user } = useAuth();
  const [sites, setSites] = useState(null);
  const [archivedSites, setArchivedSites] = useState([]);
  useEffect(() => {
    if (!canPickSite) return;
    listAll(sitesApi.list).then((r) => setSites(r.data)).catch(() => setSites([]));
    listAll(sitesApi.list, { status: 'archived' })
      .then((r) => setArchivedSites(r.data))
      .catch(() => setArchivedSites([]));
  }, [canPickSite]);
  return { canPickSite, sites, archivedSites, ownSiteId: user?.siteId ? String(user.siteId) : '' };
}

function SitePicker({ value, onChange, sites }) {
  return (
    <Field label="Site">
      {({ id }) => (
        <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={sites === null}>
          <option value="">{sites === null ? 'Loading…' : 'All sites'}</option>
          {(sites ?? []).map((s) => (
            <option key={s.id} value={s.id} data-added={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Mark attendance for one day

// On phones the six marks share the full width as large, thumb-sized buttons.
function StatusButtons({ value, onChange, disabled, name }) {
  return (
    <div role="radiogroup" aria-label={`Attendance for ${name}`} className="grid w-full grid-cols-6 overflow-hidden rounded border border-steel-200 sm:inline-flex sm:w-auto">
      {ATTENDANCE.map((a) => {
        const selected = value === a.value;
        return (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            title={selected ? `${a.label} (tap again to clear)` : a.label}
            onClick={() => onChange(selected ? null : a.value)}
            className={[
              'min-h-10 border-l border-steel-200 px-1 py-2 text-xs font-semibold transition-colors first:border-l-0 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:min-w-18 sm:px-2.5 sm:py-1.5',
              selected ? a.cell : 'bg-surface text-steel-500 hover:bg-steel-50 hover:text-steel-800',
            ].join(' ')}
          >
            <span className="sm:hidden">{a.code}</span>
            <span className="hidden sm:inline">{a.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function MarkDay({ site, allSites }) {
  const { can } = useAuth();
  const canMark = can('DRIVER', 'ATTENDANCE');
  const siteNames = useSiteNames();
  const [date, setDate] = useState(todayDateOnly());
  const [day, setDay] = useState(null);
  const [marks, setMarks] = useState({});
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const showAll = !site && allSites;

  // Ignores an answer that arrives after the site or date has changed again, so the list always matches the picker.
  const load = useCallback(
    async (isCurrent = () => true) => {
      setDay(null);
      setError(null);
      if ((!site && !allSites) || !date) return;
      try {
        const { data } = await driversApi.attendanceDay({ siteId: site || undefined, date });
        if (!isCurrent()) return;
        setDay(data);
        setMarks(Object.fromEntries(data.drivers.map((d) => [d.id, { status: d.status, note: d.note ?? '' }])));
      } catch (err) {
        if (isCurrent()) setError(err.message);
      }
    },
    [site, allSites, date]
  );

  useEffect(() => {
    let current = true;
    setNotice(null);
    load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const changed = useMemo(
    () => (day ? day.drivers.filter((d) => marks[d.id] && (marks[d.id].status !== d.status || (marks[d.id].note ?? '') !== (d.note ?? ''))) : []),
    [day, marks]
  );
  const counts = useMemo(() => {
    const c = { present: 0, half_day: 0, leave: 0, week_off: 0, holiday: 0, absent: 0, none: 0 };
    for (const d of day?.drivers ?? []) c[marks[d.id]?.status ?? 'none'] += 1;
    return c;
  }, [day, marks]);

  const setMark = (id, patch) => setMarks((m) => ({ ...m, [id]: { ...m[id], ...patch } }));

  function markRest(status) {
    setMarks((m) => {
      const next = { ...m };
      for (const d of day.drivers) if (!d.salaryPaid && !next[d.id]?.status) next[d.id] = { ...next[d.id], status };
      return next;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const entries = changed.map((d) => ({ driverId: d.id, status: marks[d.id].status, note: marks[d.id].status ? marks[d.id].note.trim() || null : null }));
      const { data } = await driversApi.saveAttendanceDay({ siteId: site ? Number(site) : undefined, date, entries });
      setDay(data);
      setMarks(Object.fromEntries(data.drivers.map((d) => [d.id, { status: d.status, note: d.note ?? '' }])));
      setNotice(`Attendance saved for ${formatDateOnly(date)}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const unmarked = day ? day.drivers.filter((d) => !d.salaryPaid && !marks[d.id]?.status).length : 0;

  return (
    <>
      <div className="grid gap-x-4 sm:grid-cols-[minmax(0,14rem)]">
        <Field label="Date">
          {({ id }) => <Input id={id} type="date" max={todayDateOnly()} value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>

      {!site && !allSites ? (
        <p className="py-6 text-center text-sm text-steel-500">Choose a site to mark attendance.</p>
      ) : !day ? (
        !error && <Spinner label="Loading drivers" />
      ) : day.drivers.length === 0 ? (
        <Card>
          <p className="py-4 text-center text-sm text-steel-500">
            No drivers work at {showAll ? 'any of your sites' : (siteNames[site] ?? 'this site')} on {formatDateOnly(date)}.{' '}
            {can('DRIVER', 'CREATE') && (
              <Link to="/drivers/new" className="font-semibold text-brand-600 hover:underline">
                Add a driver
              </Link>
            )}
          </p>
        </Card>
      ) : (
        <>
          <SummaryTiles>
            <SummaryTile label="Drivers" value={day.drivers.length} />
            {ATTENDANCE.map((a) => (
              <SummaryTile key={a.value} label={a.label} value={counts[a.value]} marker={a.marker} />
            ))}
            <SummaryTile label="Not marked" value={counts.none} tone={counts.none ? 'text-warning-600' : 'text-steel-900'} />
          </SummaryTiles>

          <div className="rounded border border-steel-200 bg-surface">
            {canMark && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-steel-200 px-4 py-2.5">
                <p className="text-sm text-steel-500">Tap a mark to set it; tap it again to clear it.</p>
                <div className="action-row flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon={null} onClick={() => markRest('present')} disabled={unmarked === 0}>
                    Mark the rest present
                  </Button>
                  <Button size="sm" variant="secondary" icon={null} onClick={() => markRest('week_off')} disabled={unmarked === 0}>
                    Mark the rest week off
                  </Button>
                </div>
              </div>
            )}
            <ul className="divide-y divide-steel-100">
              {day.drivers.map((d) => {
                const mark = marks[d.id] ?? { status: null, note: '' };
                const locked = d.salaryPaid || !canMark;
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-[1_1_12rem]">
                      <Link to={`/drivers/${d.id}`} className="font-semibold text-brand-600 hover:underline">
                        {d.name}
                      </Link>
                      <p className="text-xs text-steel-500">
                        {d.driverCode}
                        {d.currentAssignment ? ` · ${d.currentAssignment.assetLabel ?? d.currentAssignment.assetId}` : ''}
                        {showAll
                          ? ` · ${siteNames[d.markedAtSiteId ?? d.siteId] ?? ''}`
                          : d.markedAtSiteId && String(d.markedAtSiteId) !== String(site)
                            ? ` · marked at ${siteNames[d.markedAtSiteId] ?? 'another site'}`
                            : ''}
                      </p>
                      {d.salaryPaid && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-steel-500">
                          <Lock aria-hidden="true" className="size-3" /> Salary paid for this month
                        </p>
                      )}
                    </div>
                    <StatusButtons name={d.name} value={mark.status} disabled={locked} onChange={(status) => setMark(d.id, { status })} />
                    {mark.status && !locked && (
                      <Input
                        aria-label={`Note for ${d.name}`}
                        placeholder="Note (optional)"
                        maxLength={255}
                        value={mark.note}
                        onChange={(e) => setMark(d.id, { note: e.target.value })}
                        className="w-full sm:w-48"
                      />
                    )}
                    {mark.status && locked && mark.note && <span className="text-xs text-steel-500">{mark.note}</span>}
                  </li>
                );
              })}
            </ul>
          </div>

          {canMark && (
            <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-end gap-3 rounded border border-steel-200 bg-surface/95 px-4 py-3 backdrop-blur">
              <span className="text-sm text-steel-500">{changed.length ? `${changed.length} change${changed.length === 1 ? '' : 's'} not saved` : 'No changes'}</span>
              <Button onClick={save} loading={saving} disabled={changed.length === 0}>
                Save attendance
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Monthly register: read it, or (with "Edit month") mark many drivers' days at once and save them together.

const FILL_DAYS = [
  { value: 'all', label: 'Every day' },
  { value: 'sundays', label: 'Sundays only' },
  { value: 'weekdays', label: 'Monday to Saturday' },
];

const pad2 = (n) => String(n).padStart(2, '0');

// The marks to paint with in the register. Clear removes a day's mark.
function Brush({ value, onChange }) {
  const choices = [...ATTENDANCE, { value: null, label: 'Clear', code: 'Clear', cell: 'bg-steel-700 text-white' }];
  return (
    <div role="radiogroup" aria-label="Mark to put on the days you tap" className="grid w-full grid-cols-7 overflow-hidden rounded border border-steel-200 sm:inline-flex sm:w-auto">
      {choices.map((a) => {
        const selected = value === a.value;
        return (
          <button
            key={a.label}
            type="button"
            role="radio"
            aria-checked={selected}
            title={a.label}
            onClick={() => onChange(a.value)}
            className={[
              'min-h-10 border-l border-steel-200 px-1 py-2 text-xs font-semibold transition-colors first:border-l-0 sm:min-h-0 sm:min-w-18 sm:px-2.5 sm:py-1.5',
              selected ? a.cell : 'bg-surface text-steel-500 hover:bg-steel-50 hover:text-steel-800',
            ].join(' ')}
          >
            <span className="sm:hidden">{a.value === null ? '✕' : a.code}</span>
            <span className="hidden sm:inline">{a.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function Register({ site, allSites, scopeSiteIds, siteActive, onDirtyChange }) {
  const { can } = useAuth();
  const seesSalary = can('DRIVER', 'SALARY');
  const canMark = can('DRIVER', 'ATTENDANCE');
  const siteNames = useSiteNames();
  const [month, setMonth] = useState(currentMonth());
  const [register, setRegister] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(false);
  // Unsaved changes, keyed "driverId:day": the new mark, or null to clear the day.
  const [edits, setEdits] = useState({});
  const [brush, setBrush] = useState('present');
  const [ticked, setTicked] = useState(() => new Set());
  const [fill, setFill] = useState({ status: 'present', from: 1, to: 31, which: 'all', onlyEmpty: true });
  const [saving, setSaving] = useState(false);
  const changeCount = Object.keys(edits).length;

  useEffect(() => {
    setRegister(null);
    setError(null);
    setEdits({});
    setTicked(new Set());
    setEditing(false);
    if (!site && !allSites) return undefined;
    // Only the answer for the site and month now chosen is shown, however fast the picker is changed.
    let current = true;
    driversApi
      .attendanceRegister({ month, siteId: site || undefined })
      .then((r) => current && setRegister(r.data))
      .catch((err) => current && setError(err.message));
    return () => {
      current = false;
    };
  }, [site, allSites, month]);

  useEffect(() => {
    onDirtyChange?.(changeCount > 0);
  }, [changeCount, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  // Closing or reloading the tab with unsaved marks asks first.
  useEffect(() => {
    if (changeCount === 0) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changeCount]);

  const hasOtherSite = Boolean(register?.drivers.some((d) => Object.values(d.days).some((cell) => cell.otherSite)));

  const days = register ? Array.from({ length: register.daysInMonth }, (_, i) => i + 1) : [];
  const dayOfWeek = (day) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, day).getDay();
  };
  const weekday = (day) => {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(undefined, { weekday: 'narrow' });
  };
  const isSunday = (day) => dayOfWeek(day) === 0;
  const dateOf = (day) => `${month}-${pad2(day)}`;
  const today = todayDateOnly();
  // The last day of the month that can be marked: none of a future month, up to today in this one.
  const lastMarkable = !register ? 0 : month < today.slice(0, 7) ? register.daysInMonth : month === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0;

  const startEditing = () => {
    setNotice(null);
    setFill((f) => ({ ...f, from: 1, to: Math.max(1, lastMarkable) }));
    setEditing(true);
  };

  const inScope = (d) => scopeSiteIds === null || scopeSiteIds.includes(String(d.siteId));

  // A day can be changed here when it has come, the driver worked for us then, their salary for the month isn't paid,
  // and it isn't marked at another site. An unmarked day needs the driver to work at the chosen site(s) now.
  function editable(d, day) {
    if (!editing || day > lastMarkable || d.salaryPaid) return false;
    const date = dateOf(day);
    if (d.joiningDate > date || (d.leftDate && d.leftDate < date)) return false;
    const cell = d.days[day];
    if (cell?.otherSite) return false;
    return Boolean(cell) || inScope(d);
  }

  const markOf = (d, day) => {
    const key = `${d.id}:${day}`;
    return key in edits ? edits[key] : (d.days[day]?.status ?? null);
  };

  // Puts marks on many days; a mark the same as the saved one just drops the change.
  function setMarks(list) {
    setEdits((current) => {
      const next = { ...current };
      for (const { d, day, status } of list) {
        const key = `${d.id}:${day}`;
        if (status === (d.days[day]?.status ?? null)) delete next[key];
        else next[key] = status;
      }
      return next;
    });
  }

  const paint = (d, day) => {
    if (editable(d, day)) setMarks([{ d, day, status: brush }]);
  };

  function applyFill() {
    setNotice(null);
    const drivers = ticked.size ? register.drivers.filter((d) => ticked.has(d.id)) : register.drivers;
    const from = Math.min(fill.from, fill.to);
    const to = Math.max(fill.from, fill.to);
    const list = [];
    for (const d of drivers) {
      for (let day = from; day <= to; day += 1) {
        const dow = dayOfWeek(day);
        if (fill.which === 'sundays' && dow !== 0) continue;
        if (fill.which === 'weekdays' && dow === 0) continue;
        if (!editable(d, day)) continue;
        if (fill.onlyEmpty && markOf(d, day) !== null) continue;
        if (markOf(d, day) === fill.status) continue;
        list.push({ d, day, status: fill.status });
      }
    }
    setMarks(list);
    setNotice(
      list.length
        ? `${ATTENDANCE_BY_VALUE[fill.status].label} put on ${list.length} day${list.length === 1 ? '' : 's'}. Check them, then save.`
        : 'Nothing to fill: the chosen days are already marked, or can’t be changed.'
    );
  }

  function toggleTick(id) {
    setTicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function cancel() {
    if (changeCount && !window.confirm('Discard the attendance changes you haven’t saved?')) return;
    setEdits({});
    setTicked(new Set());
    setEditing(false);
    setNotice(null);
    setError(null);
  }

  function changeMonth(value) {
    if (changeCount && !window.confirm('Discard the attendance changes you haven’t saved?')) return;
    setNotice(null);
    setMonth(value);
  }

  async function save() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const byDriver = new Map();
      for (const [key, status] of Object.entries(edits)) {
        const [driverId, day] = key.split(':').map(Number);
        if (!byDriver.has(driverId)) byDriver.set(driverId, {});
        byDriver.get(driverId)[day] = status;
      }
      const { data } = await driversApi.saveAttendanceMonth({
        siteId: site ? Number(site) : undefined,
        month,
        drivers: [...byDriver].map(([driverId, saved]) => ({ driverId, days: saved })),
      });
      setRegister(data);
      setEdits({});
      setTicked(new Set());
      setEditing(false);
      setNotice(`Attendance saved for ${formatMonth(month)}: ${data.changed} day${data.changed === 1 ? '' : 's'} changed.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  // Each driver's counts with the unsaved changes in them.
  const rowsShown = useMemo(() => {
    if (!register) return [];
    const changesByDriver = new Map();
    for (const [key, status] of Object.entries(edits)) {
      const [driverId, day] = key.split(':').map(Number);
      if (!changesByDriver.has(driverId)) changesByDriver.set(driverId, []);
      changesByDriver.get(driverId).push([day, status]);
    }
    return register.drivers.map((d) => {
      const changes = changesByDriver.get(d.id);
      if (!changes) return d;
      const counts = { ...d.counts };
      let { notMarked } = d;
      for (const [day, status] of changes) {
        const was = d.days[day]?.status ?? null;
        if (was) counts[was] -= 1;
        else notMarked -= 1;
        if (status) counts[status] += 1;
        else notMarked += 1;
      }
      const worked = counts.present + counts.half_day * 0.5;
      const paidDays = d.salaryType === 'monthly' ? worked + counts.leave + (counts.week_off ?? 0) + (counts.holiday ?? 0) : worked;
      return { ...d, counts, notMarked, ...(d.paidDays !== undefined ? { paidDays } : {}) };
    });
  }, [register, edits]);

  async function buildPrintReport() {
    const rows = register.drivers;
    return {
      title: `Driver Attendance — ${formatMonth(month)}`,
      filters: [{ label: 'Site', value: site ? (siteNames[site] ?? site) : 'All sites' }],
      summary: [{ label: 'Drivers', value: String(rows.length) }],
      sections: [
        {
          title: 'Attendance',
          rows,
          getRowKey: (d) => d.id,
          emptyMessage: 'No drivers this month.',
          columns: [
            { key: 'driver', label: 'Driver', render: (d) => [d.name, d.driverCode] },
            { key: 'p', label: 'Present', align: 'right', render: (d) => String(d.counts.present) },
            { key: 'h', label: 'Half day', align: 'right', render: (d) => String(d.counts.half_day) },
            { key: 'l', label: 'Leave', align: 'right', render: (d) => String(d.counts.leave) },
            { key: 'wo', label: 'Week off', align: 'right', render: (d) => String(d.counts.week_off ?? 0) },
            { key: 'ho', label: 'Holiday', align: 'right', render: (d) => String(d.counts.holiday ?? 0) },
            { key: 'a', label: 'Absent', align: 'right', render: (d) => String(d.counts.absent) },
            { key: 'n', label: 'Not marked', align: 'right', render: (d) => String(d.notMarked) },
            ...(seesSalary ? [{ key: 'paid', label: 'Paid days', align: 'right', render: (d) => formatDays(d.paidDays) }] : []),
          ],
        },
      ],
    };
  }

  const editableAnywhere = Boolean(register?.drivers.some((d) => days.some((day) => day <= lastMarkable && !d.salaryPaid)));
  const editBlocked = !siteActive
    ? 'This site is archived, so its attendance can’t be changed.'
    : lastMarkable === 0
      ? null
      : !editableAnywhere
        ? 'Every driver’s salary for this month is paid, so nothing can be changed.'
        : null;
  const dayChoices = days.filter((day) => day <= lastMarkable);
  const fillCount = ticked.size || register?.drivers.length || 0;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-4">
        <div className="w-full sm:w-56">
          <Field label="Month">
            {({ id }) => (
              <Select id={id} value={month} onChange={(e) => changeMonth(e.target.value)}>
                {recentMonths().map((m) => (
                  <option key={m} value={m}>
                    {formatMonth(m)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {register && (
          <div className="action-row mb-3 flex flex-wrap gap-2">
            {canMark && !editing && register.drivers.length > 0 && lastMarkable > 0 && (
              <Button variant="secondary" icon={CalendarCheck} onClick={startEditing} disabled={Boolean(editBlocked)} title={editBlocked ?? undefined}>
                Edit month
              </Button>
            )}
            {!editing && <PrintReportButton buildReport={buildPrintReport} onError={setError} />}
          </div>
        )}
      </div>

      <Alert tone="success">{notice}</Alert>
      <Alert tone="error">{error}</Alert>
      {canMark && !editing && editBlocked && register?.drivers.length > 0 && <p className="mb-3 text-sm text-steel-500">{editBlocked}</p>}

      {editing && register && (
        <Card className="mb-4">
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-sm font-semibold text-steel-800">Tap days to mark them</p>
              <Brush value={brush} onChange={setBrush} />
              <p className="mt-1.5 text-xs text-steel-500">Pick a mark, then tap the days in the register. On a computer you can also drag across days.</p>
            </div>
            <div className="border-t border-steel-200 pt-4">
              <p className="mb-2 text-sm font-semibold text-steel-800">
                Fill many days at once{' '}
                <span className="font-normal text-steel-500">
                  · for {ticked.size ? `${ticked.size} ticked driver${ticked.size === 1 ? '' : 's'}` : `all ${fillCount} driver${fillCount === 1 ? '' : 's'}`}
                </span>
              </p>
              <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-4">
                <Field label="Mark">
                  {({ id }) => (
                    <Select id={id} value={fill.status} onChange={(e) => setFill((f) => ({ ...f, status: e.target.value }))}>
                      {ATTENDANCE.map((a) => (
                        <option key={a.value} value={a.value}>
                          {a.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Days">
                  {({ id }) => (
                    <Select id={id} value={fill.which} onChange={(e) => setFill((f) => ({ ...f, which: e.target.value }))}>
                      {FILL_DAYS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="From">
                  {({ id }) => (
                    <Select id={id} value={String(fill.from)} onChange={(e) => setFill((f) => ({ ...f, from: Number(e.target.value) }))}>
                      {dayChoices.map((day) => (
                        <option key={day} value={String(day)}>
                          {formatDateOnly(dateOf(day))}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="To">
                  {({ id }) => (
                    <Select id={id} value={String(fill.to)} onChange={(e) => setFill((f) => ({ ...f, to: Number(e.target.value) }))}>
                      {dayChoices.map((day) => (
                        <option key={day} value={String(day)}>
                          {formatDateOnly(dateOf(day))}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-steel-700">
                  <input type="checkbox" className="size-4 accent-[var(--color-accent)]" checked={fill.onlyEmpty} onChange={(e) => setFill((f) => ({ ...f, onlyEmpty: e.target.checked }))} />
                  Only days not marked yet
                </label>
                <Button variant="secondary" icon={null} onClick={applyFill}>
                  Fill days
                </Button>
              </div>
              <p className="mt-1.5 text-xs text-steel-500">Tick drivers in the register to fill only their days. Untick “Only days not marked yet” to replace marks too.</p>
            </div>
          </div>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-steel-600">
        {ATTENDANCE.map((a) => (
          <span key={a.value} className="inline-flex items-center gap-1.5">
            <span className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-0.5 font-semibold ${a.cell}`}>{a.code}</span>
            {a.label}
          </span>
        ))}
        {hasOtherSite && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex size-5 items-center justify-center rounded border border-dashed border-steel-300 font-semibold text-steel-400">P</span>
            Marked at another site (not counted here)
          </span>
        )}
        {editing && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex size-5 items-center justify-center rounded bg-success-50 font-semibold text-success-600 ring-2 ring-brand-600">P</span>
            Changed, not saved yet
          </span>
        )}
      </div>

      {!site && !allSites ? (
        <p className="py-6 text-center text-sm text-steel-500">Choose a site to see its register.</p>
      ) : !register ? (
        !error && <Spinner label="Loading register" />
      ) : (
        <div className={`scroll-shadow-x relative overflow-x-auto rounded border border-steel-200 bg-surface ${editing ? 'select-none' : ''}`}>
          <table className={`w-full text-left ${TABLE_TEXT}`}>
            <thead>
              <tr className="border-b border-steel-200">
                <th scope="col" className={`${TH_CLASS} sticky left-0 z-[1] min-w-40 bg-surface`}>
                  Driver
                </th>
                {days.map((day) => (
                  <th key={day} scope="col" className={`px-0.5 py-2 text-center align-bottom text-[0.6875rem] leading-4 font-semibold ${isSunday(day) ? 'text-danger-600' : 'text-steel-500'}`}>
                    <div>{weekday(day)}</div>
                    <div>{day}</div>
                  </th>
                ))}
                {ATTENDANCE.map((a) => (
                  <th key={a.value} scope="col" title={a.label} className={`${TH_CLASS} text-right`}>
                    {a.code}
                  </th>
                ))}
                <th scope="col" className={`${TH_CLASS} text-right`}>
                  Not marked
                </th>
                {seesSalary && (
                  <th scope="col" className={`${TH_CLASS} text-right`}>
                    Paid days
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-steel-100">
              {rowsShown.length === 0 ? (
                <tr>
                  <td colSpan={days.length + ATTENDANCE.length + 3} className="px-4 py-10 text-center text-sm text-steel-500">
                    No drivers this month.
                  </td>
                </tr>
              ) : (
                rowsShown.map((d) => (
                  <tr key={d.id}>
                    <th scope="row" className={`${TD_CLASS} sticky left-0 z-[1] bg-surface font-normal`}>
                      {editing ? (
                        <label className={`flex items-start gap-2 ${d.salaryPaid ? '' : 'cursor-pointer'}`}>
                          <input
                            type="checkbox"
                            className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
                            checked={ticked.has(d.id)}
                            disabled={d.salaryPaid}
                            aria-label={`Fill days for ${d.name}`}
                            onChange={() => toggleTick(d.id)}
                          />
                          <span>
                            <span className="font-semibold text-steel-900">{d.name}</span>
                            <span className="block text-xs text-steel-500">{d.driverCode}</span>
                            {d.salaryPaid && (
                              <span className="flex items-center gap-1 text-xs text-steel-500">
                                <Lock aria-hidden="true" className="size-3" /> Salary paid
                              </span>
                            )}
                          </span>
                        </label>
                      ) : (
                        <>
                          <Link to={`/drivers/${d.id}`} className="font-semibold text-brand-600 hover:underline">
                            {d.name}
                          </Link>
                          <div className="text-xs text-steel-500">{d.driverCode}</div>
                        </>
                      )}
                    </th>
                    {days.map((day) => {
                      const cell = d.days[day];
                      const status = markOf(d, day);
                      const meta = status && ATTENDANCE_BY_VALUE[status];
                      const elsewhere = Boolean(cell?.otherSite);
                      const changed = `${d.id}:${day}` in edits;
                      const look = !meta ? 'text-steel-300' : elsewhere ? 'border border-dashed border-steel-300 text-steel-400' : meta.cell;
                      const title = meta
                        ? `${meta.label}${elsewhere ? ` at ${siteNames[cell.siteId] ?? 'another site'} (not counted here)` : !site && cell && siteNames[cell.siteId] ? ` at ${siteNames[cell.siteId]}` : ''}${cell?.note && !changed ? ` — ${cell.note}` : ''}`
                        : undefined;
                      const box = `inline-flex h-6 min-w-6 items-center justify-center rounded text-[0.6875rem] font-semibold ${look} ${changed ? 'ring-2 ring-brand-600' : ''}`;
                      if (!editing) {
                        return (
                          <td key={day} className="px-0.5 py-1 text-center">
                            <span title={title} className={box}>
                              {meta ? meta.code : '·'}
                            </span>
                          </td>
                        );
                      }
                      const canChange = editable(d, day);
                      return (
                        <td key={day} className="px-0.5 py-1 text-center">
                          <button
                            type="button"
                            disabled={!canChange}
                            aria-label={`${d.name}, ${formatDateOnly(dateOf(day))}: ${meta ? meta.label : 'not marked'}`}
                            title={title}
                            onClick={() => paint(d, day)}
                            onPointerEnter={(e) => e.pointerType === 'mouse' && e.buttons === 1 && paint(d, day)}
                            className={`${box} ${canChange ? 'cursor-pointer hover:ring-2 hover:ring-steel-400' : 'cursor-not-allowed opacity-40'}`}
                          >
                            {meta ? meta.code : '·'}
                          </button>
                        </td>
                      );
                    })}
                    {ATTENDANCE.map((a) => (
                      <td key={a.value} className={`${TD_CLASS} text-right tabular-nums`}>
                        {d.counts[a.value]}
                      </td>
                    ))}
                    <td className={`${TD_CLASS} text-right tabular-nums ${d.notMarked ? 'font-semibold text-warning-600' : ''}`}>{d.notMarked}</td>
                    {seesSalary && <td className={`${TD_CLASS} text-right font-semibold tabular-nums`}>{formatDays(d.paidDays)}</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-end gap-3 rounded border border-steel-200 bg-surface/95 px-4 py-3 backdrop-blur">
          <span className="text-sm text-steel-500">{changeCount ? `${changeCount} day${changeCount === 1 ? '' : 's'} changed, not saved` : 'No changes'}</span>
          <Button variant="secondary" icon={null} onClick={cancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={changeCount === 0}>
            Save month
          </Button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------

const DISCARD = 'Discard the attendance changes you haven’t saved?';

export default function DriverAttendancePage() {
  const { canPickSite, sites, archivedSites, ownSiteId } = useSites();
  const { siteIds } = useAuth();
  const [tab, setTab] = useState('day');
  // A user with one site always works there; anyone with several starts on "All sites" (empty).
  const [site, setSite] = useState(() => (canPickSite ? '' : ownSiteId));
  // The register has month changes not saved yet: leaving the tab or site asks first.
  const [registerDirty, setRegisterDirty] = useState(false);

  useEffect(() => {
    if (!canPickSite) setSite(ownSiteId);
  }, [canPickSite, ownSiteId]);

  // The register can look at an archived site; attendance can't be marked there, so marking goes back to all sites.
  useEffect(() => {
    if (tab === 'day' && site && sites && !sites.some((s) => String(s.id) === String(site))) setSite('');
  }, [tab, site, sites]);

  const pickerSites = useMemo(() => {
    if (sites === null) return null;
    if (tab === 'day') return sites;
    return [...sites, ...archivedSites.map((s) => ({ ...s, name: `${s.name} (archived)` }))];
  }, [tab, sites, archivedSites]);

  // The sites a month can be marked at: the chosen one, or all the user's sites (null: every site, for the Admin).
  const scopeSiteIds = useMemo(() => (site ? [String(site)] : siteIds === null ? null : (siteIds ?? []).map(String)), [site, siteIds]);
  const siteActive = !site || !canPickSite || sites === null || sites.some((s) => String(s.id) === String(site));

  const leaveRegister = (go) => (value) => {
    if (registerDirty && !window.confirm(DISCARD)) return;
    go(value);
  };

  return (
    <div>
      <div className="mb-4 sm:mb-5">
        <PageTitle className="text-xl font-semibold text-steel-900">Driver Attendance</PageTitle>
        <p className="mt-1 text-steel-500">
          Mark each driver every day: Present, Half day, Leave, Week off, Holiday or Absent — or a whole month at once from the Monthly register. Salary is worked out from these marks.
        </p>
      </div>

      <Tabs
        tabs={[
          { value: 'day', label: 'Mark attendance' },
          { value: 'register', label: 'Monthly register' },
        ]}
        active={tab}
        onChange={leaveRegister(setTab)}
      />

      {canPickSite && (
        <div className="grid gap-x-4 sm:grid-cols-[minmax(0,20rem)]">
          <SitePicker value={site} onChange={leaveRegister(setSite)} sites={pickerSites} />
        </div>
      )}

      {tab === 'day' ? (
        <MarkDay site={site} allSites={canPickSite} />
      ) : (
        <Register site={site} allSites={canPickSite} scopeSiteIds={scopeSiteIds} siteActive={siteActive} onDirtyChange={setRegisterDirty} />
      )}
    </div>
  );
}
