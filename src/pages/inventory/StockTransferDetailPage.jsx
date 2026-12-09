import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { stockTransfersApi } from '../../api/client';
import { Alert, Badge, Button, Card, Field, Input, Modal, Spinner, Table, BackLink, PageTitle, ActionLabel } from '../../components/ui';
import Can from '../../components/Can';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, formatDateOnly, todayDateOnly } from '../../config/fuel';
import { BatchCostButtonCell } from '../../components/BatchCost';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
      <dd className="mt-1 text-steel-900">{children ?? <span className="text-steel-400">—</span>}</dd>
    </div>
  );
}

const STATUS = {
  in_transit: { label: 'In transit', tone: 'warning' },
  completed: { label: 'Received', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

function StatusBadge({ status }) {
  const meta = STATUS[status] ?? { label: status, tone: 'neutral' };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export default function StockTransferDetailPage() {
  const { id } = useParams();
  const { user, siteIds } = useAuth();

  const [transfer, setTransfer] = useState(null);
  const [loadError, setLoadError] = useState(null);

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receivedDate, setReceivedDate] = useState(todayDateOnly());
  const [receiving, setReceiving] = useState(false);
  const [receiveError, setReceiveError] = useState(null);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await stockTransfersApi.get(id);
      setTransfer(response.data);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleReceive() {
    setReceiving(true);
    setReceiveError(null);
    try {
      await stockTransfersApi.receive(id, { receivedDate });
      setReceiveOpen(false);
      await load();
    } catch (err) {
      setReceiveError(err.message);
    } finally {
      setReceiving(false);
    }
  }

  async function handleCancel() {
    setCancelling(true);
    setCancelError(null);
    try {
      await stockTransfersApi.cancel(id);
      setCancelOpen(false);
      await load();
    } catch (err) {
      setCancelError(err.message);
    } finally {
      setCancelling(false);
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl">
        <Alert tone="error">{loadError}</Alert>
        <Link to="/inventory/movements" state={{ type: 'TRANSFER' }} className="font-semibold text-brand-600 hover:underline">
          <ActionLabel>Back to stock transfers</ActionLabel>
        </Link>
      </div>
    );
  }

  if (!transfer) return <Spinner label="Loading stock transfer" />;

  const fromSiteName = transfer.fromSiteName ?? '—';
  const toSiteName = transfer.toSiteName ?? '—';
  const inTransit = transfer.status === 'in_transit';
  const ownSites = (siteIds ?? []).map(Number);
  const canReceiveHere = user?.role === 'admin' || ownSites.includes(Number(transfer.toSiteId));
  const canCancelHere = user?.role === 'admin' || ownSites.includes(Number(transfer.fromSiteId));

  const columns = [
    { key: 'itemId', label: 'Item', wrap: true, render: (row) => row.itemName ?? '—' },
    { key: 'quantity', label: 'Quantity', align: 'right', render: (row) => row.quantity.toLocaleString('en-IN', { maximumFractionDigits: 3 }) },
    { key: 'unitCost', label: 'Unit cost (incl. GST)', align: 'right', render: (row) => ((row.batches ?? []).length > 1 ? <span className="text-xs text-steel-500">Batch-wise →</span> : formatCurrency(row.unitCost)) },
    { key: 'totalCost', label: 'Value', align: 'right', render: (row) => formatCurrency(row.totalCost) },
    {
      key: 'batches',
      label: 'Purchase batch',
      render: (row) => <BatchCostButtonCell batches={row.batches} title={`${transfer.transferNumber} — ${row.itemName ?? ''}`} purchasePath={(b) => `/inventory/purchases/${b.purchaseId}`} />,
    },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <BackLink to="/inventory/movements" state={{ type: 'TRANSFER' }} label="All stock transfers" />
          <PageTitle className="mt-1 text-xl font-semibold text-steel-900">{transfer.transferNumber}</PageTitle>
          <div className="mt-1">
            <StatusBadge status={transfer.status} />
          </div>
        </div>

        {inTransit && (
          <div className="flex flex-wrap gap-2">
            {canCancelHere && (
              <Can resource="STOCK_TRANSFER" action="CREATE">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCancelError(null);
                    setCancelOpen(true);
                  }}
                >
                  Cancel transfer
                </Button>
              </Can>
            )}
            {canReceiveHere && (
              <Can resource="STOCK_TRANSFER" action="RECEIVE">
                <Button
                  onClick={() => {
                    setReceivedDate(todayDateOnly());
                    setReceiveError(null);
                    setReceiveOpen(true);
                  }}
                >
                  Receive transfer
                </Button>
              </Can>
            )}
          </div>
        )}
      </div>

      {inTransit && <Alert tone="warning">This stock has left {fromSiteName} and is in transit. It reaches {toSiteName} when it is received.</Alert>}

      <Card title="Transfer details">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="From site">{fromSiteName}</Detail>
          <Detail label="To site">{toSiteName}</Detail>
          <Detail label="Transfer date">{formatDateOnly(transfer.transferDate)}</Detail>
          {transfer.status === 'completed' && <Detail label="Received date">{formatDateOnly(transfer.receivedDate)}</Detail>}
          {transfer.status === 'cancelled' && <Detail label="Cancelled on">{new Date(transfer.cancelledAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</Detail>}
          <Detail label="Value (incl. GST)">{formatCurrency(transfer.totalCost)}</Detail>
          <Detail label="Remarks">{transfer.remarks}</Detail>
        </dl>
      </Card>

      <Card title="Items" className="mt-4">
        <Table columns={columns} rows={transfer.items} getRowKey={(row) => row.id} emptyMessage="No items on this transfer." />
      </Card>

      <Modal
        open={receiveOpen}
        onClose={() => setReceiveOpen(false)}
        title="Receive this transfer?"
        description={`The stock is added to ${toSiteName} on the received date, at the same cost it left ${fromSiteName} at.`}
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
        <Field label="Received date" required>
          {({ id: fieldId }) => (
            <Input id={fieldId} type="date" min={transfer.transferDate} max={todayDateOnly()} value={receivedDate} onChange={(e) => setReceivedDate(e.target.value)} />
          )}
        </Field>
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this transfer?"
        description={`The stock goes back to ${fromSiteName} at the same cost. This can't be undone.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>
              Keep it
            </Button>
            <Button loading={cancelling} onClick={handleCancel}>
              Cancel transfer
            </Button>
          </>
        }
      >
        <Alert tone="error">{cancelError}</Alert>
      </Modal>
    </div>
  );
}
