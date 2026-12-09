import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { purchasesApi } from '../../api/client';
import { Alert, Badge, Button, Card, Field, Input, Modal, Spinner, Table, BackLink, PageTitle, ActionLabel } from '../../components/ui';
import Can from '../../components/Can';
import { formatCurrency, formatDateOnly, todayDateOnly } from '../../config/fuel';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
      <dd className="mt-1 text-steel-900">{children ?? <span className="text-steel-400">—</span>}</dd>
    </div>
  );
}

const PURCHASE_STATUS = {
  draft: { label: 'Draft', tone: 'neutral' },
  partially_received: { label: 'Partially received', tone: 'warning' },
  received: { label: 'Received', tone: 'success' },
  closed: { label: 'Closed short', tone: 'danger' },
};

function StatusBadge({ status }) {
  const meta = PURCHASE_STATUS[status] ?? { label: status, tone: 'neutral' };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const qty = (value, unit) => `${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 })} ${unit ?? ''}`.trim();
const remainingOf = (line) => Math.max(Math.round((line.purchasedQuantity - line.receivedQuantity) * 1000) / 1000, 0);

export default function PurchaseDetailPage() {
  const { id } = useParams();

  const [purchase, setPurchase] = useState(null);
  const [loadError, setLoadError] = useState(null);

  // Receiving: what came this time, line by line, and the date it came.
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receivedDate, setReceivedDate] = useState(todayDateOnly());
  const [quantities, setQuantities] = useState({});
  const [receiving, setReceiving] = useState(false);
  const [receiveError, setReceiveError] = useState(null);

  // Closing: the rest will not come.
  const [closeOpen, setCloseOpen] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await purchasesApi.get(id);
      setPurchase(response.data);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  function openReceive() {
    // Each line starts with all that is still to come; change it when less came.
    setQuantities(Object.fromEntries(purchase.items.map((line) => [line.id, String(remainingOf(line))])));
    setReceivedDate(todayDateOnly());
    setReceiveError(null);
    setReceiveOpen(true);
  }

  async function handleReceive() {
    const items = purchase.items
      .filter((line) => remainingOf(line) > 0)
      .map((line) => ({ purchaseItemId: line.id, quantity: quantities[line.id] === '' ? 0 : Number(quantities[line.id]) }));
    const bad = items.find((i) => !Number.isFinite(i.quantity) || i.quantity < 0);
    if (bad) return setReceiveError('Enter a quantity of 0 or more for every item.');
    if (!items.some((i) => i.quantity > 0)) return setReceiveError('Enter the quantity received for at least one item.');

    setReceiving(true);
    setReceiveError(null);
    try {
      await purchasesApi.receive(id, { receivedDate, items });
      setReceiveOpen(false);
      await load();
    } catch (err) {
      setReceiveError(err.message);
    } finally {
      setReceiving(false);
    }
  }

  async function handleClose() {
    if (!closeReason.trim()) return setCloseError('Write why the rest will not come.');
    setClosing(true);
    setCloseError(null);
    try {
      await purchasesApi.close(id, closeReason.trim());
      setCloseOpen(false);
      await load();
    } catch (err) {
      setCloseError(err.message);
    } finally {
      setClosing(false);
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl">
        <Alert tone="error">{loadError}</Alert>
        <Link to="/inventory/movements" state={{ type: 'PURCHASE' }} className="font-semibold text-brand-600 hover:underline">
          <ActionLabel>Back to purchases</ActionLabel>
        </Link>
      </div>
    );
  }

  if (!purchase) return <Spinner label="Loading purchase" />;

  const isDraft = purchase.status === 'draft';
  const isPartial = purchase.status === 'partially_received';
  const isClosed = purchase.status === 'closed';

  const itemColumns = [
    { key: 'itemId', label: 'Item', wrap: true, render: (row) => row.itemName ?? '—' },
    { key: 'purchasedQuantity', label: 'Ordered', align: 'right', render: (row) => qty(row.purchasedQuantity, row.uomName) },
    { key: 'receivedQuantity', label: 'Received', align: 'right', render: (row) => qty(row.receivedQuantity, row.uomName) },
    {
      key: 'remaining',
      label: isClosed ? 'Not received' : 'Still to come',
      align: 'right',
      render: (row) => (remainingOf(row) > 0 ? <span className="font-semibold text-warning-600">{qty(remainingOf(row), row.uomName)}</span> : '—'),
    },
    {
      key: 'unitPriceInclTax',
      label: 'Unit price (incl. GST)',
      align: 'right',
      render: (row) => (
        <div className="flex flex-col items-end">
          <span>{formatCurrency(row.unitPriceInclTax)}</span>
          {row.taxPercentage > 0 && <span className="text-xs text-steel-500">incl. {row.taxPercentage}% GST</span>}
        </div>
      ),
    },
    { key: 'lineTotalAmount', label: 'Ordered value', align: 'right', render: (row) => formatCurrency(row.lineTotalAmount) },
  ];

  const receiptColumns = [
    { key: 'date', label: 'Received on', render: (r) => new Date(r.receivedAt).toLocaleDateString(undefined, { dateStyle: 'medium' }) },
    { key: 'item', label: 'Item', wrap: true, render: (r) => r.itemName ?? '—' },
    { key: 'quantity', label: 'Quantity', align: 'right', render: (r) => qty(r.quantity, r.uomName) },
    { key: 'unitCost', label: 'Unit cost (incl. GST)', align: 'right', render: (r) => formatCurrency(r.unitCost) },
    { key: 'totalCost', label: 'Value', align: 'right', render: (r) => formatCurrency(r.totalCost) },
    { key: 'by', label: 'Received by', render: (r) => r.receivedByName ?? '—' },
  ];

  const receivable = purchase.items.filter((line) => remainingOf(line) > 0);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <BackLink to="/inventory/movements" state={{ type: 'PURCHASE' }} label="All purchases" />
          <PageTitle className="mt-1 text-xl font-semibold text-steel-900">{purchase.purchaseNumber}</PageTitle>
          <div className="mt-1">
            <StatusBadge status={purchase.status} />
          </div>
        </div>

        {(isDraft || isPartial) && (
          <div className="flex flex-wrap gap-2">
            {isDraft && (
              <Can resource="PURCHASE" action="UPDATE">
                <Button as={Link} to={`/inventory/purchases/${purchase.id}/edit`} variant="secondary">
                  Edit
                </Button>
              </Can>
            )}
            {isPartial && (
              <Can resource="PURCHASE" action="RECEIVE">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCloseReason('');
                    setCloseError(null);
                    setCloseOpen(true);
                  }}
                >
                  Close PO
                </Button>
              </Can>
            )}
            <Can resource="PURCHASE" action="RECEIVE">
              <Button onClick={openReceive}>{isPartial ? 'Receive more' : 'Receive purchase'}</Button>
            </Can>
          </div>
        )}
      </div>

      {isClosed && (
        <Alert tone="warning">
          Closed short{purchase.closedAt ? ` on ${new Date(purchase.closedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : ''}: {purchase.closeReason}
        </Alert>
      )}

      <Card title="Purchase details">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Site">{purchase.siteName ?? '—'}</Detail>
          <Detail label="Supplier">{purchase.supplierName ?? '—'}</Detail>
          <Detail label="Purchase date">{formatDateOnly(purchase.purchaseDate)}</Detail>
          <Detail label="Ordered value (incl. GST)">{formatCurrency(purchase.orderedValue)}</Detail>
          <Detail label="Received value (incl. GST)">{formatCurrency(purchase.receivedValue)}</Detail>
          <Detail label={isClosed ? 'Not received (incl. GST)' : 'Still to come (incl. GST)'}>{formatCurrency(purchase.pendingValue)}</Detail>
          <Detail label="Remarks">{purchase.remarks}</Detail>
        </dl>
      </Card>

      <Card title="Items" className="mt-4">
        <Table columns={itemColumns} rows={purchase.items} getRowKey={(row) => row.id} emptyMessage="No items on this purchase." />
      </Card>

      <Card title="Receipts" className="mt-4">
        <Table columns={receiptColumns} rows={purchase.receipts ?? []} getRowKey={(r) => r.id} emptyMessage="Nothing has been received yet." />
      </Card>

      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        wide
        title={isPartial ? 'Receive more' : 'Receive purchase'}
        description="Enter what came this time. Anything left stays on this purchase until it comes or the PO is closed."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReceiveOpen(false)}>
              Cancel
            </Button>
            <Button loading={receiving} onClick={handleReceive}>
              Receive
            </Button>
          </>
        }
      >
        <Alert tone="error">{receiveError}</Alert>
        <div className="max-w-xs">
          <Field label="Received date" required hint="Stock is added on this date.">
            {({ id: fieldId }) => (
              <Input id={fieldId} type="date" min={purchase.purchaseDate} max={todayDateOnly()} value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
            )}
          </Field>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[0.8125rem] leading-5">
            <thead>
              <tr className="border-b border-steel-200 text-left text-[0.6875rem] leading-4 font-semibold tracking-wide text-steel-500 uppercase">
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3 text-right">Ordered</th>
                <th className="py-2 pr-3 text-right">Already received</th>
                <th className="py-2 pr-3 text-right">Still to come</th>
                <th className="py-2 text-right">Received now</th>
              </tr>
            </thead>
            <tbody>
              {receivable.map((line) => (
                <tr key={line.id} className="border-b border-steel-100">
                  <td className="py-2 pr-3 font-semibold text-steel-900">{line.itemName}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{qty(line.purchasedQuantity, line.uomName)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{qty(line.receivedQuantity, line.uomName)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{qty(remainingOf(line), line.uomName)}</td>
                  <td className="w-32 py-2">
                    <Input
                      aria-label={`Received now: ${line.itemName}`}
                      className="text-right tabular-nums"
                      type="number"
                      min={0}
                      max={remainingOf(line)}
                      step="any"
                      inputMode="decimal"
                      value={quantities[line.id] ?? ''}
                      onChange={(e) => setQuantities((q) => ({ ...q, [line.id]: e.target.value }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>

      <Modal
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        title="Close this purchase?"
        description="Use this when the rest will not come. What was received stays in stock; nothing more can be received on this PO."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCloseOpen(false)}>
              Cancel
            </Button>
            <Button loading={closing} onClick={handleClose}>
              Close PO
            </Button>
          </>
        }
      >
        <Alert tone="error">{closeError}</Alert>
        <Field label="Reason" required hint="For example: the supplier has no more stock.">
          {({ id: fieldId }) => <Input id={fieldId} maxLength={500} value={closeReason} onChange={(e) => setCloseReason(e.target.value)} />}
        </Field>
      </Modal>
    </div>
  );
}
