import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { centringApi } from '../../api/client';
import { Alert, BackLink, Button, Card, Field, Input, Modal, Spinner, Table, PageTitle, ActionLabel } from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import { useAuth } from '../../context/AuthContext';
import { DispatchStatusBadge, EntryTypeBadge, IssueStatusBadge, coversSite, entryDateTime, formatQuantity, receivedDateTime, vehicleText } from '../../components/centring/centringCommon';
import { formatCurrency, todayDateOnly } from '../../config/fuel';
import { BatchCostButtonCell } from '../../components/BatchCost';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm text-steel-900">{children || '—'}</dd>
    </div>
  );
}

const quantityCell = (value, unit, className = '') => <span className={`whitespace-nowrap tabular-nums ${className}`}>{formatQuantity(value, unit)}</span>;

export default function CentringEntryDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can, siteIds } = useAuth();
  const seesCost = can('CENTRING', 'VIEW_COST');
  const [entry, setEntry] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(location.state?.message ?? null);
  const [deleting, setDeleting] = useState(false);
  const [deleteState, setDeleteState] = useState({ pending: false, error: null });
  const [cancelState, setCancelState] = useState({ open: false, pending: false, error: null });
  const [finding, setFinding] = useState(null);

  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const load = useCallback(() => {
    centringApi
      .getEntry(id)
      .then((r) => setEntry(r.data))
      .catch((err) => setError(err.message));
  }, [id]);
  useEffect(load, [load]);

  async function confirmDelete() {
    setDeleteState({ pending: true, error: null });
    try {
      await centringApi.deleteEntry(id, 'DELETE');
      navigate('/centring/movements', { state: { message: `${entry.entryNumber} deleted` } });
    } catch (err) {
      setDeleteState({ pending: false, error: err.message });
    }
  }

  async function confirmCancel() {
    setCancelState((s) => ({ ...s, pending: true, error: null }));
    try {
      const response = await centringApi.cancelDispatch(id);
      setEntry(response.data);
      setNotice(response.message);
      setCancelState({ open: false, pending: false, error: null });
    } catch (err) {
      setCancelState((s) => ({ ...s, pending: false, error: err.message }));
    }
  }

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!entry) return <Spinner label="Loading entry" />;

  const type = entry.entryType;
  const isPurchase = type === 'purchase';
  const isDispatch = type === 'dispatch';
  const isScrap = type === 'scrap';
  const isAdjustment = type === 'adjustment';
  const isIssue = type === 'issue';
  const isReturn = type === 'return';
  // Issue and return move material between the site's store and its workers, and carry no value.
  const work = isIssue || isReturn;
  const openIssue = isIssue && entry.issueStatus === 'open';
  const received = isDispatch && entry.dispatchStatus === 'received';
  const inTransit = isDispatch && entry.dispatchStatus === 'in_transit';
  const atReceivingSite = coversSite(siteIds, entry.toSiteId);
  const canMarkFound = received && atReceivingSite && can('CENTRING', 'RECEIVE');
  // A dispatch that arrived short shows what was missing and what happened; one that arrived in full needs no more.
  const showShort = received && entry.shortLines > 0;

  const columns = [
    {
      key: 'item',
      label: 'Item',
      wrap: true,
      render: (l) => (
        <div className="flex max-w-64 min-w-32 flex-col whitespace-normal">
          <span className="font-semibold text-steel-900">{l.itemName}</span>
          {showShort && <span className="text-xs text-steel-500">{[l.categoryName, l.subCategoryName].filter(Boolean).join(' › ')}</span>}
        </div>
      ),
    },
    ...(showShort ? [] : [{ key: 'group', label: 'Category › Sub category', wrap: true, render: (l) => [l.categoryName, l.subCategoryName].filter(Boolean).join(' › ') }]),
    {
      key: 'quantity',
      label: isAdjustment ? 'Change' : isDispatch ? 'Sent' : isScrap ? 'Scrapped' : isIssue ? 'Issued' : isReturn ? 'Came back' : 'Quantity',
      align: 'right',
      render: (l) => (
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {isAdjustment ? (l.direction === 'out' ? '−' : '+') : ''}
          {formatQuantity(l.quantity, l.unit)}
        </span>
      ),
    },
    ...(received ? [{ key: 'received', label: 'Received', align: 'right', render: (l) => quantityCell(l.receivedQuantity, l.unit, 'font-semibold') }] : []),
    // An issue: what has come back so far, and what is still with the workers. A return: how what came back was split.
    ...(work
      ? [
          { key: 'returned', label: 'Returned (good)', align: 'right', render: (l) => quantityCell(l.returnedQuantity, l.unit) },
          { key: 'used', label: 'Used at work', align: 'right', render: (l) => (l.usedQuantity > 0 ? quantityCell(l.usedQuantity, l.unit) : <span className="text-steel-400">—</span>) },
          { key: 'damaged', label: 'Damaged', align: 'right', render: (l) => (l.damagedQuantity > 0 ? quantityCell(l.damagedQuantity, l.unit, 'text-danger-600') : <span className="text-steel-400">—</span>) },
          { key: 'lost', label: 'Lost', align: 'right', render: (l) => (l.lostQuantity > 0 ? quantityCell(l.lostQuantity, l.unit, 'text-danger-600') : <span className="text-steel-400">—</span>) },
        ]
      : []),
    ...(isIssue
      ? [
          {
            key: 'withWorkers',
            label: 'With workers',
            align: 'right',
            render: (l) => (l.withWorkers > 0 ? quantityCell(l.withWorkers, l.unit, 'font-semibold text-warning-600') : <span className="text-steel-400">—</span>),
          },
        ]
      : []),
    ...(showShort
      ? [
          {
            key: 'missing',
            label: 'Missing',
            align: 'right',
            render: (l) =>
              l.shortQuantity > 0 ? (
                <div className="flex flex-col items-end whitespace-nowrap">
                  {quantityCell(l.missingQuantity, l.unit, l.missingQuantity > 0 ? 'font-semibold text-danger-600' : 'text-steel-500')}
                  {/* Its value sits under it, so the table stays narrow. */}
                  {seesCost && l.missingValue > 0 && <span className="text-xs text-danger-600 tabular-nums">{formatCurrency(l.missingValue)}</span>}
                  {l.foundQuantity > 0 && <span className="text-xs text-success-600">{formatQuantity(l.foundQuantity, l.unit)} found later</span>}
                </div>
              ) : (
                <span className="text-steel-400">—</span>
              ),
          },
          {
            key: 'note',
            label: 'What happened',
            wrap: 'wide',
            render: (l) => <span className="block max-w-56 min-w-24 whitespace-normal text-steel-700">{l.shortQuantity > 0 ? l.shortageNote || '—' : ''}</span>,
          },
        ]
      : []),
    ...(seesCost && isPurchase
      ? [
          { key: 'price', label: 'Unit price (before GST)', align: 'right', render: (l) => <span className="tabular-nums">{formatCurrency(l.unitPrice)}</span> },
          { key: 'tax', label: 'GST %', align: 'right', render: (l) => <span className="tabular-nums">{l.taxPercent}%</span> },
        ]
      : []),
    // Every kind of entry shows what one unit cost, GST included: a purchase's price with its GST, and a dispatch, scrap
    // or adjustment at the site's rate, which already includes GST.
    // A dispatch that arrived short has many columns: its rate goes under the value sent, so the table stays narrow.
    ...(seesCost && showShort
      ? [
          {
            key: 'amount',
            label: 'Value sent',
            align: 'right',
            render: (l) => (
              <div className="flex flex-col items-end whitespace-nowrap tabular-nums">
                <span className="font-semibold">{formatCurrency(l.amount)}</span>
                <span className="text-xs text-steel-500">{(l.batches ?? []).length > 1 ? 'batch-wise →' : `@ ${formatCurrency(l.quantity ? l.amount / l.quantity : 0)}`}</span>
              </div>
            ),
          },
        ]
      : []),
    ...(seesCost && !work && !showShort
      ? [
          {
            key: 'unitCost',
            label: 'Unit cost incl. GST',
            align: 'right',
            // Material from more than one purchase batch has no single rate: each batch's own rate is under Purchase batch.
            render: (l) =>
              (l.batches ?? []).length > 1 ? (
                <span className="text-xs whitespace-nowrap text-steel-500">Batch-wise →</span>
              ) : (
                <span className="whitespace-nowrap tabular-nums">{formatCurrency(l.quantity ? l.amount / l.quantity : 0)}</span>
              ),
          },
          {
            key: 'amount',
            label: isPurchase ? 'Total incl. GST' : 'Value incl. GST',
            align: 'right',
            render: (l) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatCurrency(l.amount)}</span>,
          },
        ]
      : []),
    ...(seesCost && isScrap ? [{ key: 'scrapValue', label: 'Scrap value', align: 'right', render: (l) => <span className="font-semibold whitespace-nowrap tabular-nums">{formatCurrency(l.scrapValue)}</span> }] : []),
    // Which purchase batch each part came from, at that purchase's own rate (an issue: what was handed to the workers;
    // a return: what came back; a dispatch: what was sent, and once received, what arrived).
    ...(seesCost && !isPurchase
      ? [
          {
            key: 'batches',
            label: isDispatch ? (received ? 'Batches sent / received' : 'Batches sent') : 'Purchase batch',
            // A received dispatch: what was sent and what arrived, one line each, so the table stays narrow.
            render: (l) =>
              received ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-14 text-xs text-steel-500">Sent</span>
                    <BatchCostButtonCell batches={l.batches} title={`${entry.entryNumber} — ${l.itemName ?? ''} (sent)`} purchasePath={(b) => `/centring/movements/${b.purchaseId}`} compact />
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-14 text-xs text-steel-500">Received</span>
                    <BatchCostButtonCell batches={l.receivedBatches} title={`${entry.entryNumber} — ${l.itemName ?? ''} (received)`} purchasePath={(b) => `/centring/movements/${b.purchaseId}`} compact />
                  </div>
                </div>
              ) : (
                <BatchCostButtonCell batches={l.batches} title={`${entry.entryNumber} — ${l.itemName ?? ''}`} purchasePath={(b) => `/centring/movements/${b.purchaseId}`} compact />
              ),
          },
        ]
      : []),
    ...(canMarkFound
      ? [
          {
            key: 'found',
            label: '',
            align: 'right',
            render: (l) =>
              l.missingQuantity > 0 ? (
                <button type="button" className="text-sm font-semibold whitespace-nowrap text-brand-600 hover:underline" onClick={() => setFinding(l)}>
                  <ActionLabel>Mark found</ActionLabel>
                </button>
              ) : null,
          },
        ]
      : []),
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <BackLink to="/centring/movements" label="Centring Movements" />
          <PageTitle className="mt-1 flex flex-wrap items-center gap-2 text-xl font-semibold text-steel-900">
            {entry.entryNumber} <EntryTypeBadge type={type} />
            {isDispatch && <DispatchStatusBadge entry={entry} />}
            {isIssue && <IssueStatusBadge entry={entry} />}
          </PageTitle>
        </div>
        <div className="flex flex-wrap gap-2">
          {inTransit && coversSite(siteIds, entry.fromSiteId) && (
            <Can resource="CENTRING" action="DISPATCH">
              <Button variant="secondary" onClick={() => setCancelState({ open: true, pending: false, error: null })}>
                Cancel dispatch
              </Button>
            </Can>
          )}
          {inTransit && atReceivingSite && (
            <Can resource="CENTRING" action="RECEIVE">
              <Button as={Link} to={`/centring/movements/${entry.id}/receive`}>
                Receive
              </Button>
            </Can>
          )}
          {openIssue && atReceivingSite && (
            <Can resource="CENTRING" action="RETURN">
              <Button as={Link} to={`/centring/movements/${entry.id}/return`}>
                Return / Used
              </Button>
            </Can>
          )}
          <Can resource="CENTRING" action="DELETE">
            <Button variant="secondary" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          </Can>
        </div>
      </div>

      <Alert tone="success">{notice}</Alert>
      {inTransit && (
        <Alert tone="warning">
          This material has left {entry.fromSiteName} and is on its way. It is added to {entry.siteName} when {entry.siteName} receives it and counts what arrived.
        </Alert>
      )}
      {openIssue && (
        <Alert tone="warning">
          Some of this material is still with the workers. When the work is done, use “Return” to put what comes back into the store at {entry.siteName}.
        </Alert>
      )}
      {received && entry.missingQuantity > 0 && (
        <Alert tone="error">
          Some material did not arrive{seesCost && entry.missingValue > 0 ? ` (worth ${formatCurrency(entry.missingValue)})` : ''}. If it turns up, use “Mark found” on its line to add it to {entry.siteName}.
        </Alert>
      )}

      <Card>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={isDispatch ? 'Dispatched' : 'Date'}>{entryDateTime(entry)}</Detail>
          {isPurchase && <Detail label="Supplier">{entry.supplierName}</Detail>}
          {isPurchase && <Detail label="Bill no.">{entry.billNumber}</Detail>}
          {isDispatch ? (
            <>
              <Detail label="From site">{entry.fromSiteName}</Detail>
              <Detail label="To site">{entry.siteName}</Detail>
              <Detail label="Vehicle">{vehicleText(entry)}</Detail>
              {received && <Detail label="Received">{receivedDateTime(entry)}</Detail>}
              {received && <Detail label="Received by">{entry.receivedByName}</Detail>}
              {received && entry.receiveRemarks && <Detail label="Receiving remarks">{entry.receiveRemarks}</Detail>}
              {entry.dispatchStatus === 'cancelled' && (
                <Detail label="Cancelled">
                  {new Date(entry.cancelledAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                  {entry.cancelledByName ? ` by ${entry.cancelledByName}` : ''}
                </Detail>
              )}
            </>
          ) : (
            <Detail label="Site">{entry.siteName}</Detail>
          )}
          {isIssue && <Detail label="Work / purpose">{entry.purpose}</Detail>}
          {isIssue && <Detail label="Issued to">{entry.issuedTo}</Detail>}
          {isAdjustment && <Detail label="Reason">{entry.reason}</Detail>}
          {entry.relatedEntryId && entry.relatedEntryType !== 'dispatch' && (
            <Detail label={isReturn ? 'Returned against' : 'Recorded by return'}>
              <Link to={`/centring/movements/${entry.relatedEntryId}`} className="font-semibold text-brand-600 hover:underline">
                {entry.relatedEntryNumber}
              </Link>
            </Detail>
          )}
          {isAdjustment && entry.relatedEntryType === 'dispatch' && (
            <Detail label="Missing from">
              <Link to={`/centring/movements/${entry.relatedEntryId}`} className="font-semibold text-brand-600 hover:underline">
                {entry.relatedEntryNumber}
              </Link>
            </Detail>
          )}
          {seesCost && !work && <Detail label={isPurchase ? 'Total incl. GST' : isScrap ? 'Cost written off' : 'Value incl. GST'}>{formatCurrency(entry.totalAmount)}</Detail>}
          {seesCost && isScrap && <Detail label="Scrap value">{formatCurrency(entry.scrapValue)}</Detail>}
          {seesCost && isScrap && <Detail label="Loss (cost − scrap value)">{formatCurrency(entry.totalAmount - entry.scrapValue)}</Detail>}
          <Detail label={isDispatch ? 'Dispatched by' : isIssue ? 'Issued by' : 'Recorded by'}>{entry.createdByName}</Detail>
          <Detail label="Remarks">{entry.remarks}</Detail>
        </dl>
      </Card>

      <div className="mt-4 rounded border border-steel-200 bg-surface">
        <Table columns={columns} rows={entry.lines} getRowKey={(l) => l.itemId} />
      </div>
      {isAdjustment && entry.reason === 'Stock count' && <p className="mt-2 text-xs text-steel-500">A stock count saves only the items whose count differed from the system.</p>}
      {entry.linkedEntries?.length > 0 && (
        <p className="mt-2 text-sm text-steel-600">
          {isIssue ? 'Returns: ' : 'Recorded as: '}
          {entry.linkedEntries.map((f, i) => (
            <span key={f.id}>
              {i > 0 && ', '}
              <Link to={`/centring/movements/${f.id}`} className="font-semibold text-brand-600 hover:underline">
                {f.entryNumber}
              </Link>
              {!isIssue && <span className="text-steel-500"> ({ { scrap: 'damaged → scrap', consume: 'used at work' }[f.entryType] ?? 'lost' })</span>}
            </span>
          ))}
        </p>
      )}
      {entry.foundEntries?.length > 0 && (
        <p className="mt-2 text-sm text-steel-600">
          Found later:{' '}
          {entry.foundEntries.map((f, i) => (
            <span key={f.id}>
              {i > 0 && ', '}
              <Link to={`/centring/movements/${f.id}`} className="font-semibold text-brand-600 hover:underline">
                {f.entryNumber}
              </Link>
            </span>
          ))}
        </p>
      )}

      <DeleteWordModal
        open={deleting}
        title={`Delete ${entry.entryNumber}?`}
        description="The stock goes back to what it was before this entry. This cannot be undone."
        pending={deleteState.pending}
        error={deleteState.error}
        onCancel={() => {
          setDeleting(false);
          setDeleteState({ pending: false, error: null });
        }}
        onConfirm={confirmDelete}
      />

      <Modal
        open={cancelState.open}
        onClose={() => setCancelState({ open: false, pending: false, error: null })}
        title={`Cancel ${entry.entryNumber}?`}
        description={`The material goes back to ${entry.fromSiteName}, as if it never left. This can't be undone.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelState({ open: false, pending: false, error: null })}>
              Keep it
            </Button>
            <Button loading={cancelState.pending} onClick={confirmCancel}>
              Cancel dispatch
            </Button>
          </>
        }
      >
        <Alert tone="error">{cancelState.error}</Alert>
      </Modal>

      {finding && (
        <FoundModal
          entry={entry}
          line={finding}
          onClose={() => setFinding(null)}
          onSaved={(message) => {
            setFinding(null);
            setNotice(message);
            load();
          }}
        />
      )}
    </div>
  );
}

// Missing material that turned up: how much, and when. It is added to the receiving site.
function FoundModal({ entry, line, onClose, onSaved }) {
  const [quantity, setQuantity] = useState(String(line.missingQuantity));
  const [date, setDate] = useState(todayDateOnly());
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState({});
  const [state, setState] = useState({ pending: false, error: null });
  const minDate = entry.receivedDate;

  async function save() {
    const qty = Number(quantity);
    const next = {
      quantity: !(qty > 0) ? 'Enter a quantity above 0.' : qty > line.missingQuantity ? `Only ${formatQuantity(line.missingQuantity, line.unit)} is missing.` : null,
      date: !date ? 'Choose the date.' : date < minDate ? 'Cannot be before it was received.' : date > todayDateOnly() ? "Can't be in the future." : null,
    };
    setErrors(next);
    if (next.quantity || next.date) return;
    setState({ pending: true, error: null });
    try {
      const response = await centringApi.markFound(entry.id, { itemId: line.itemId, quantity: qty, entryDate: date, remarks: remarks.trim() || null });
      onSaved(response.message);
    } catch (err) {
      setState({ pending: false, error: err.message });
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Mark ${line.itemName} found`}
      description={`${formatQuantity(line.missingQuantity, line.unit)} is missing on ${entry.entryNumber}. What is found is added to ${entry.siteName}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={state.pending} onClick={save}>
            Add to {entry.siteName}
          </Button>
        </>
      }
    >
      <Alert tone="error">{state.error}</Alert>
      <Field label="Quantity found" required error={errors.quantity}>
        {({ id, invalid, describedBy }) => (
          <div className="relative">
            <Input id={id} invalid={invalid} describedBy={describedBy} className="pr-11 text-right tabular-nums" type="number" min={0} max={line.missingQuantity} step="any" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-steel-500">{line.unit ?? ''}</span>
          </div>
        )}
      </Field>
      <Field label="Date found" required error={errors.date}>
        {({ id, invalid, describedBy }) => <Input id={id} type="date" min={minDate} max={todayDateOnly()} invalid={invalid} describedBy={describedBy} value={date} onChange={(e) => setDate(e.target.value)} />}
      </Field>
      <Field label="Remarks">{({ id }) => <Input id={id} maxLength={1000} placeholder="Optional — where it was found" value={remarks} onChange={(e) => setRemarks(e.target.value)} />}</Field>
    </Modal>
  );
}
