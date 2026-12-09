import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { centringApi } from '../../api/client';
import { Alert, BackLink, Button, Card, Field, Input, Spinner, PageTitle } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { coversSite, entryDateTime, formatQuantity, issueText } from '../../components/centring/centringCommon';
import { formatCurrency, todayDateOnly } from '../../config/fuel';

const GRID =
  'grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4 lg:grid-cols-[minmax(0,2.4fr)_minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-y-0';
const cellLabel = 'mb-1 block text-xs font-semibold text-steel-600 lg:sr-only';

const roundQuantity = (value) => Math.round(value * 1000) / 1000;
const quantityOf = (value) => (value === '' ? 0 : Number(value));

function QuantityInput({ id, label, unit, value, onChange, invalid }) {
  return (
    <div className="relative">
      <Input
        id={id}
        aria-label={label}
        invalid={invalid}
        className="pr-11 text-right tabular-nums"
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        value={value}
        onChange={onChange}
      />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-steel-500">{unit ?? ''}</span>
    </div>
  );
}

// What comes back from the workers against one issue. Each item starts at everything still with the workers, as good;
// the site changes it to what actually came back, and says how much was damaged (with its scrap value) or lost.
export default function CentringReturnPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { siteIds } = useAuth();
  const [issue, setIssue] = useState(null);
  const [lines, setLines] = useState([]);
  const [returnDate, setReturnDate] = useState(todayDateOnly());
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    centringApi
      .getEntry(id)
      .then((r) => {
        setIssue(r.data);
        setLines(
          r.data.lines
            .filter((l) => l.withWorkers > 0)
            .map((l) => ({ itemId: l.itemId, itemName: l.itemName, unit: l.unit, issued: l.quantity, back: roundQuantity(l.quantity - l.withWorkers), withWorkers: l.withWorkers, good: String(l.withWorkers), used: '', damaged: '', scrapValue: '', lost: '' }))
        );
      })
      .catch((err) => setError(err.message));
  }, [id]);

  if (error && !issue) return <Alert tone="error">{error}</Alert>;
  if (!issue) return <Spinner label="Loading issue" />;
  if (issue.entryType !== 'issue' || issue.issueStatus !== 'open') return <Navigate to={`/centring/movements/${id}`} replace />;
  if (!coversSite(siteIds, issue.toSiteId)) return <Alert tone="error">Only {issue.siteName} can record returns for this issue.</Alert>;

  const setLine = (index, field) => (event) => {
    const value = event.target.value;
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, [field]: value } : l)));
    setErrors((e) => ({ ...e, [index]: undefined }));
  };
  const totalOf = (l) => roundQuantity(quantityOf(l.good) + quantityOf(l.used) + quantityOf(l.damaged) + quantityOf(l.lost));
  // Material used up at work (cement and the like): everything still with the workers, nothing back.
  const allUsed = (index) => {
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, good: '', used: String(l.withWorkers), damaged: '', lost: '' } : l)));
    setErrors((e) => ({ ...e, [index]: undefined }));
  };
  const anything = lines.some((l) => totalOf(l) > 0);
  const scrapTotal = lines.reduce((sum, l) => sum + (quantityOf(l.damaged) > 0 ? quantityOf(l.scrapValue) : 0), 0);

  function validate() {
    const next = {};
    lines.forEach((l, index) => {
      const values = [l.good, l.used, l.damaged, l.lost];
      if (values.some((v) => v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0))) next[index] = 'Quantities cannot be below 0.';
      else if (totalOf(l) > l.withWorkers) next[index] = `Only ${formatQuantity(l.withWorkers, l.unit)} is with the workers.`;
      else if (quantityOf(l.damaged) > 0 && (l.scrapValue === '' || !(Number(l.scrapValue) >= 0))) next[index] = 'Enter the scrap value of the damaged material (0 if nothing).';
    });
    if (!anything) next.form = 'Enter what came back for at least one item.';
    if (!returnDate) next.date = 'Choose the date.';
    else if (returnDate < issue.entryDate) next.date = 'Cannot be before the issue date.';
    else if (returnDate > todayDateOnly()) next.date = "Can't be in the future.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event) {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await centringApi.returnIssue(id, {
        returnDate,
        remarks: remarks.trim() || null,
        lines: lines
          .filter((l) => totalOf(l) > 0)
          .map((l) => ({
            itemId: l.itemId,
            returnedQuantity: quantityOf(l.good),
            usedQuantity: quantityOf(l.used),
            damagedQuantity: quantityOf(l.damaged),
            lostQuantity: quantityOf(l.lost),
            ...(quantityOf(l.damaged) > 0 ? { scrapValue: Number(l.scrapValue) } : {}),
          })),
      });
      navigate(`/centring/movements/${id}`, { state: { message: response.message } });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-3">
        <BackLink to={`/centring/movements/${id}`} label={issue.entryNumber} />
        <PageTitle className="mt-1 text-xl font-semibold text-steel-900">Return / used for {issue.entryNumber}</PageTitle>
        <p className="mt-1 text-steel-500">
          What came back from the workers goes back into the store at {issue.siteName}. Material used up at work (cement and the like), damaged and lost is taken out of stock.
        </p>
      </div>

      <Card>
        <dl className="mb-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Site</dt>
            <dd className="mt-0.5 text-steel-900">{issue.siteName}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Work / issued to</dt>
            <dd className="mt-0.5 text-steel-900">{issueText(issue) || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Issued</dt>
            <dd className="mt-0.5 text-steel-900">{entryDateTime(issue)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">Issued by</dt>
            <dd className="mt-0.5 text-steel-900">{issue.createdByName ?? '—'}</dd>
          </div>
        </dl>

        <form onSubmit={submit} noValidate>
          <Alert tone="error">{error ?? errors.form}</Alert>

          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="Return date" required error={errors.date}>
              {({ id: fieldId, invalid, describedBy }) => (
                <Input id={fieldId} type="date" min={issue.entryDate} max={todayDateOnly()} invalid={invalid} describedBy={describedBy} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
              )}
            </Field>
            <Field label="Remarks">{({ id: fieldId }) => <Input id={fieldId} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}</Field>
          </div>

          <div className="mt-4 border-t border-steel-200 pt-4">
            <h2 className="mb-2 text-sm font-semibold text-steel-900">Items with the workers ({lines.length})</h2>
            <div aria-hidden="true" className={`${GRID} hidden border-b border-steel-200 pb-2 text-xs font-semibold tracking-wide text-steel-500 uppercase lg:grid`}>
              <span>Item</span>
              <span className="text-right">With workers</span>
              <span className="text-right">Returned (good)</span>
              <span className="text-right">Used at work</span>
              <span className="text-right">Damaged</span>
              <span className="text-right">Scrap value ₹</span>
              <span className="text-right">Lost</span>
            </div>
            <div className="flex flex-col gap-2 lg:gap-0">
              {lines.map((l, index) => {
                const rowId = `return-line-${index}`;
                const damaged = quantityOf(l.damaged) > 0;
                const left = roundQuantity(l.withWorkers - totalOf(l));
                return (
                  <div key={l.itemId} className={`${GRID} rounded border border-steel-200 p-3 lg:rounded-none lg:border-0 lg:border-b lg:border-steel-100 lg:px-0 lg:py-1.5`}>
                    <div className="col-span-2 min-w-0 sm:col-span-4 lg:col-span-1">
                      <span className="font-semibold text-steel-900">{l.itemName}</span>
                      <span className="block text-xs text-steel-500">
                        Issued {formatQuantity(l.issued, l.unit)}
                        {l.back > 0 ? ` · ${formatQuantity(l.back, l.unit)} already back` : ''}
                        {left > 0 && left < l.withWorkers ? ` · ${formatQuantity(left, l.unit)} stays with workers` : ''}
                      </span>
                      <button type="button" className="mt-0.5 text-xs font-semibold text-brand-600 hover:underline" onClick={() => allUsed(index)}>
                        All used at work
                      </button>
                      {errors[index] && <p className="mt-0.5 text-xs font-medium text-danger-600">{errors[index]}</p>}
                    </div>
                    <div className="min-w-0 lg:text-right">
                      <span className={cellLabel}>With workers</span>
                      <span className="text-sm font-semibold text-steel-700 tabular-nums">{formatQuantity(l.withWorkers, l.unit)}</span>
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-good`} className={cellLabel}>
                        Returned (good)
                      </label>
                      <QuantityInput id={`${rowId}-good`} label={`Returned in good order: ${l.itemName}`} unit={l.unit} invalid={Boolean(errors[index])} value={l.good} onChange={setLine(index, 'good')} />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-used`} className={cellLabel}>
                        Used at work
                      </label>
                      <QuantityInput id={`${rowId}-used`} label={`Used up at work: ${l.itemName}`} unit={l.unit} value={l.used} onChange={setLine(index, 'used')} />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-damaged`} className={cellLabel}>
                        Damaged
                      </label>
                      <QuantityInput id={`${rowId}-damaged`} label={`Damaged: ${l.itemName}`} unit={l.unit} value={l.damaged} onChange={setLine(index, 'damaged')} />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-scrap`} className={cellLabel}>
                        Scrap value ₹
                      </label>
                      <Input
                        id={`${rowId}-scrap`}
                        aria-label={`Scrap value of damaged ${l.itemName}`}
                        className="text-right tabular-nums"
                        type="number"
                        min={0}
                        step="any"
                        inputMode="decimal"
                        disabled={!damaged}
                        value={damaged ? l.scrapValue : ''}
                        onChange={setLine(index, 'scrapValue')}
                      />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${rowId}-lost`} className={cellLabel}>
                        Lost
                      </label>
                      <QuantityInput id={`${rowId}-lost`} label={`Lost: ${l.itemName}`} unit={l.unit} value={l.lost} onChange={setLine(index, 'lost')} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {scrapTotal > 0 && (
            <p className="mt-3 text-right text-sm text-steel-600">
              Total scrap value <span className="font-semibold text-steel-900 tabular-nums">{formatCurrency(scrapTotal)}</span>
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save return
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
