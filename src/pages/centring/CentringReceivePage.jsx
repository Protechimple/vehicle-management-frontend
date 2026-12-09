import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { centringApi } from '../../api/client';
import { Alert, BackLink, Button, Card, Field, Input, Spinner, PageTitle } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { coversSite, entryDateTime, formatQuantity, vehicleText } from '../../components/centring/centringCommon';
import { todayDateOnly } from '../../config/fuel';

const GRID = 'grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,2.4fr)] lg:items-center lg:gap-y-0';
const cellLabel = 'mb-1 block text-xs font-semibold text-steel-600 lg:sr-only';

const roundQuantity = (value) => Math.round(value * 1000) / 1000;

// The receiving site counts what arrived. Each item starts at the quantity sent; the team changes any that came short
// and says what happened to the rest.
export default function CentringReceivePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { siteIds } = useAuth();
  const [entry, setEntry] = useState(null);
  const [lines, setLines] = useState([]);
  const [receivedDate, setReceivedDate] = useState(todayDateOnly());
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    centringApi
      .getEntry(id)
      .then((r) => {
        setEntry(r.data);
        setLines(r.data.lines.map((l) => ({ itemId: l.itemId, itemName: l.itemName, unit: l.unit, sent: l.quantity, received: String(l.quantity), note: '' })));
      })
      .catch((err) => setError(err.message));
  }, [id]);

  if (error && !entry) return <Alert tone="error">{error}</Alert>;
  if (!entry) return <Spinner label="Loading dispatch" />;
  if (entry.entryType !== 'dispatch' || entry.dispatchStatus !== 'in_transit') return <Navigate to={`/centring/movements/${id}`} replace />;
  if (!coversSite(siteIds, entry.toSiteId)) return <Alert tone="error">Only {entry.siteName} can receive this dispatch.</Alert>;

  const setLine = (index, field) => (event) => {
    const value = event.target.value;
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, [field]: value } : l)));
    setErrors((e) => ({ ...e, [index]: undefined }));
  };
  const shortOf = (l) => (l.received === '' || !Number.isFinite(Number(l.received)) ? null : roundQuantity(l.sent - Number(l.received)));
  const shortLines = lines.filter((l) => (shortOf(l) ?? 0) > 0);

  function validate() {
    const next = {};
    lines.forEach((l, index) => {
      const qty = Number(l.received);
      if (l.received === '' || !Number.isFinite(qty) || qty < 0) next[index] = 'Enter how many arrived (0 if none).';
      else if (qty > l.sent) next[index] = `Cannot be more than the ${formatQuantity(l.sent, l.unit)} sent.`;
    });
    if (!receivedDate) next.date = 'Choose the date.';
    else if (receivedDate < entry.entryDate) next.date = 'Cannot be before the dispatch date.';
    else if (receivedDate > todayDateOnly()) next.date = "Can't be in the future.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await centringApi.receiveDispatch(id, {
        receivedDate,
        remarks: remarks.trim() || null,
        lines: lines.map((l) => ({ itemId: l.itemId, receivedQuantity: Number(l.received), shortageNote: l.note.trim() || null })),
      });
      navigate(`/centring/movements/${id}`, { state: { message: response.message } });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-3">
        <BackLink to={`/centring/movements/${id}`} label={entry.entryNumber} />
        <PageTitle className="mt-1 text-xl font-semibold text-steel-900">Receive {entry.entryNumber}</PageTitle>
        <p className="mt-1 text-steel-500">Count what arrived at {entry.siteName}. Only what arrived is added to its stock; anything short is recorded as missing.</p>
      </div>

      <Card>
        <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">From → To</dt>
            <dd className="mt-0.5 text-steel-900">
              {entry.fromSiteName} → {entry.siteName}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Dispatched</dt>
            <dd className="mt-0.5 text-steel-900">{entryDateTime(entry)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Vehicle</dt>
            <dd className="mt-0.5 text-steel-900">{vehicleText(entry) || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Sent by</dt>
            <dd className="mt-0.5 text-steel-900">{entry.createdByName ?? '—'}</dd>
          </div>
        </dl>

        <form onSubmit={submit} noValidate>
          <Alert tone="error">{error}</Alert>

          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Received date" required error={errors.date}>
              {({ id: fieldId, invalid, describedBy }) => (
                <Input id={fieldId} type="date" min={entry.entryDate} max={todayDateOnly()} invalid={invalid} describedBy={describedBy} value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
              )}
            </Field>
            <Field label="Remarks">{({ id: fieldId }) => <Input id={fieldId} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}</Field>
          </div>

          <div className="mt-4 border-t border-steel-200 pt-4">
            <h2 className="mb-2 text-sm font-semibold text-steel-900">Items ({lines.length})</h2>
            <div aria-hidden="true" className={`${GRID} hidden border-b border-steel-200 pb-2 text-xs font-semibold tracking-wide text-steel-500 uppercase lg:grid`}>
              <span>Item</span>
              <span className="text-right">Sent</span>
              <span className="text-right">
                Received<span className="ml-0.5 text-danger-600">*</span>
              </span>
              <span className="text-right">Short</span>
              <span>What happened (if short)</span>
            </div>
            <div className="flex flex-col gap-2 lg:gap-0">
              {lines.map((l, index) => {
                const rowId = `receive-line-${index}`;
                const short = shortOf(l);
                return (
                  <div key={l.itemId} className={`${GRID} rounded border border-steel-200 p-3 lg:rounded-none lg:border-0 lg:border-b lg:border-steel-100 lg:px-0 lg:py-1.5`}>
                    <div className="col-span-2 min-w-0 sm:col-span-4 lg:col-span-1">
                      <span className="font-semibold text-steel-900">{l.itemName}</span>
                      {errors[index] && <p className="mt-0.5 text-xs font-medium text-danger-600">{errors[index]}</p>}
                    </div>
                    <div className="min-w-0 lg:text-right">
                      <span className={cellLabel}>Sent</span>
                      <span className="text-sm text-steel-700 tabular-nums">{formatQuantity(l.sent, l.unit)}</span>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-qty`} className={cellLabel}>
                        Received<span className="ml-0.5 text-danger-600">*</span>
                      </label>
                      <div className="relative">
                        <Input
                          id={`${rowId}-qty`}
                          aria-label={`Received quantity of ${l.itemName}`}
                          invalid={Boolean(errors[index])}
                          className="pr-11 text-right tabular-nums"
                          type="number"
                          min={0}
                          max={l.sent}
                          step="any"
                          inputMode="decimal"
                          value={l.received}
                          onChange={setLine(index, 'received')}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-steel-500">{l.unit ?? ''}</span>
                      </div>
                    </div>
                    <div className="min-w-0 lg:text-right">
                      <span className={cellLabel}>Short</span>
                      <span className={`text-sm font-semibold tabular-nums ${short > 0 ? 'text-danger-600' : 'text-steel-400'}`}>
                        {short > 0 ? formatQuantity(short, l.unit) : '—'}
                      </span>
                    </div>
                    <div className="col-span-2 min-w-0 sm:col-span-4 lg:col-span-1">
                      <label htmlFor={`${rowId}-note`} className={cellLabel}>
                        What happened (if short)
                      </label>
                      <Input
                        id={`${rowId}-note`}
                        aria-label={`What happened to the missing ${l.itemName}`}
                        maxLength={255}
                        disabled={!(short > 0)}
                        placeholder={short > 0 ? 'e.g. fell on the road, left at site' : ''}
                        value={short > 0 ? l.note : ''}
                        onChange={setLine(index, 'note')}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {shortLines.length > 0 && (
            <Alert tone="warning">
              {shortLines.length} {shortLines.length === 1 ? 'item is' : 'items are'} short. {shortLines.length === 1 ? 'It' : 'They'} will be recorded as missing on {entry.entryNumber}; if found later, use
              “Mark found” on the dispatch.
            </Alert>
          )}

          <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Receive at {entry.siteName}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
