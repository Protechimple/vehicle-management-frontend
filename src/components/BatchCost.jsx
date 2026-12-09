import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Modal, Table } from './ui';

// Purchase-batch-wise cost of a movement: which purchase each part of the quantity came from (or went back into), and
// at that purchase's own rate — never an average. Used by Inventory and Centring alike; each module sends its own
// batches, in the same shape:
//   { batchId, source, reference, referenceDate, purchaseId, supplierName, quantity, basePrice, taxPercent,
//     taxAmount, unitCost, amount }
// `source` is PURCHASE for bought stock; other values say what brought stock in that was not bought.

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const money = (value) => currency.format(Number(value));
const rateText = (value) => rate.format(Number(value));
const qty = (value) => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const day = (value) => (value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');

const SOURCE_LABEL = {
  FOUND: 'Found at stock count',
  RETURN: 'Returned stock',
  TRANSFER: 'Transferred stock',
  OPENING: 'Opening stock',
  UNBATCHED: 'Not from a batch (old entry)',
};

// "PUR-000003" for a purchase; otherwise what brought the stock in, with its reference.
export function batchLabel(line) {
  if (line.source === 'PURCHASE') return line.reference ?? 'Purchase';
  const label = SOURCE_LABEL[line.source] ?? 'Other';
  return line.reference ? `${label} (${line.reference})` : label;
}

// One line of text per batch, for printed reports.
export function batchCostText(batches) {
  return (batches ?? []).map((b) => `${batchLabel(b)}: ${qty(b.quantity)} × ${rateText(b.unitCost)} = ${money(b.amount)}`).join('\n') || '—';
}

const INLINE_LIMIT = 2;

// Neighbouring batches at the same rate read as one chip, as on Inventory Stock's "Bought at".
export function groupNeighboursByRate(list) {
  const groups = [];
  for (const b of list) {
    const last = groups[groups.length - 1];
    if (last && last.unitCost === b.unitCost) last.quantity = Math.round((last.quantity + Number(b.quantity)) * 1000) / 1000;
    else groups.push({ key: `${b.batchId ?? 'x'}-${groups.length}`, unitCost: b.unitCost, quantity: Number(b.quantity) });
  }
  return groups;
}

// One value as Centring shows it everywhere: the rate incl. GST and, in brackets, the quantity at it — "₹1,652.00 (5)".
export function ValueChip({ rate: value, quantity }) {
  return (
    <span className="rounded bg-steel-100 px-1.5 py-0.5 text-xs whitespace-nowrap text-steel-700 tabular-nums">
      {money(value)} ({qty(quantity)})
    </span>
  );
}

// The same as text, for printed reports: one value a line, with no purchase references.
export function batchValueText(batches) {
  const groups = groupNeighboursByRate(batches ?? []);
  return groups.length ? groups.map((g) => `${money(g.unitCost)} (${qty(g.quantity)})`).join('\n') : '—';
}

// Like Inventory Stock's "Bought at": "₹177.00 (3)" chips one under another, and beside the last a link to the full
// breakdown (purchase number, supplier, base rate, GST) — always there, as that is where the purchase batch is named.
function CompactBatchCostCell({ batches, onDetails }) {
  const groups = groupNeighboursByRate(batches);
  const shown = groups.slice(0, INLINE_LIMIT);
  const hidden = groups.length - INLINE_LIMIT;
  return (
    <div className="flex flex-col items-start gap-1">
      {shown.map((group, index) => (
        <div key={group.key} className="flex items-center gap-1.5">
          <ValueChip rate={group.unitCost} quantity={group.quantity} />
          {onDetails && index === shown.length - 1 && (
            <button type="button" onClick={onDetails} className="text-xs font-semibold whitespace-nowrap text-brand-600 hover:underline">
              {hidden > 0 ? `+${hidden} more` : 'Details'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

// Each batch as "PUR-000003 · 5 × ₹140.00", and a Details link for the full breakdown with GST. `compact` gives the
// one-line "Bought at" layout instead.
export function BatchCostCell({ batches, onDetails, compact = false }) {
  const list = batches ?? [];
  if (list.length === 0) return <span className="text-steel-400">—</span>;
  if (compact) return <CompactBatchCostCell batches={list} onDetails={onDetails} />;
  const hidden = list.length - INLINE_LIMIT;
  return (
    <div className="flex flex-col items-start gap-0.5">
      {list.slice(0, INLINE_LIMIT).map((b, index) => (
        <span key={b.batchId ?? `x${index}`} className="rounded bg-steel-100 px-1.5 py-0.5 text-xs whitespace-nowrap text-steel-700 tabular-nums">
          {batchLabel(b)} · {qty(b.quantity)} × {rateText(b.unitCost)}
        </span>
      ))}
      {onDetails && (
        <button type="button" onClick={onDetails} className="text-xs font-semibold text-brand-600 hover:underline">
          {hidden > 0 ? `+${hidden} more · Details` : 'Details'}
        </button>
      )}
    </div>
  );
}

// The full breakdown: per purchase batch — quantity, base rate, GST % and amount, rate incl. GST and total.
export function BatchCostTable({ batches, purchasePath }) {
  const list = batches ?? [];
  const columns = [
    {
      key: 'batch',
      label: 'Purchase batch',
      wrap: true,
      render: (b) => (
        <div>
          {b.source === 'PURCHASE' && purchasePath && b.purchaseId ? (
            <Link to={purchasePath(b)} className="font-semibold text-brand-600 hover:underline">
              {batchLabel(b)}
            </Link>
          ) : (
            <span className="font-semibold text-steel-900">{batchLabel(b)}</span>
          )}
          {(b.referenceDate || b.supplierName) && (
            <div className="text-xs text-steel-500">{[day(b.referenceDate), b.supplierName].filter(Boolean).join(' · ')}</div>
          )}
        </div>
      ),
    },
    { key: 'quantity', label: 'Qty', align: 'right', render: (b) => <span className="tabular-nums">{qty(b.quantity)}</span> },
    {
      key: 'basePrice',
      label: 'Purchase rate',
      align: 'right',
      render: (b) => (b.basePrice != null ? <span className="tabular-nums">{rateText(b.basePrice)}</span> : <span className="text-steel-400">—</span>),
    },
    {
      key: 'tax',
      label: 'GST',
      align: 'right',
      render: (b) =>
        b.taxPercent != null ? (
          <span className="tabular-nums">
            {Number(b.taxPercent).toLocaleString('en-IN')}% · {money(b.taxAmount ?? 0)}
          </span>
        ) : (
          <span className="text-steel-400">—</span>
        ),
    },
    { key: 'unitCost', label: 'Rate incl. GST', align: 'right', render: (b) => <span className="tabular-nums">{rateText(b.unitCost)}</span> },
    { key: 'amount', label: 'Total', align: 'right', render: (b) => <span className="font-semibold tabular-nums">{money(b.amount)}</span> },
  ];
  return <Table columns={columns} rows={list} getRowKey={(b) => `${b.batchId ?? 'x'}-${b.quantity}-${b.unitCost}`} emptyMessage="No batch details for this entry." />;
}

export function BatchCostModal({ open, title, description, batches, purchasePath, onClose }) {
  const list = batches ?? [];
  const totalQuantity = list.reduce((sum, b) => sum + Number(b.quantity), 0);
  const total = list.reduce((sum, b) => sum + Number(b.amount), 0);
  return (
    <Modal
      wide="xl"
      open={open}
      onClose={onClose}
      title={title}
      description={description ?? 'Each part of the quantity at the rate of the purchase batch it came from. Rates include GST.'}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <BatchCostTable batches={list} purchasePath={purchasePath} />
      {list.length > 0 && (
        <p className="mt-3 text-sm font-semibold text-steel-900 tabular-nums">
          Total: {qty(totalQuantity)} · {money(total)}
        </p>
      )}
    </Modal>
  );
}

// A cell that opens its own breakdown — for tables that do not keep a modal of their own.
export function BatchCostButtonCell({ batches, title, description, purchasePath, compact = false }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <BatchCostCell batches={batches} onDetails={() => setOpen(true)} compact={compact} />
      <BatchCostModal open={open} title={title} description={description} batches={batches} purchasePath={purchasePath} onClose={() => setOpen(false)} />
    </>
  );
}
