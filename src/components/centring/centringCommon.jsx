import { useEffect, useState } from 'react';
import { centringApi } from '../../api/client';
import { Badge } from '../ui';
import { formatCurrency, formatDateOnly, formatNumber } from '../../config/fuel';
import { ArrowRightFromLine, Recycle, Send, ShoppingCart, SlidersHorizontal } from 'lucide-react';

// The reasons a user picks for an adjustment. "Found" is made by the system when missing material of a dispatch turns up.
export const ADJUSTMENT_REASONS = ['Lost', 'Stock count'];

// The ways stock moves. Material is bought into a site, dispatched from site to site, and scrapped at the end;
// adjustments correct a site's stock. At a site, material is issued from the store to the workers and returned.
// A return has no button of its own: it is recorded from its issue.
export const ENTRY_TYPES = {
  purchase: { label: 'Purchase', button: 'Purchase', icon: ShoppingCart, title: 'New purchase', action: 'PURCHASE', tone: 'success', submit: 'Save purchase' },
  dispatch: { label: 'Dispatch', button: 'Dispatch', icon: Send, title: 'New dispatch', action: 'DISPATCH', tone: 'warning', submit: 'Save dispatch' },
  scrap: { label: 'Scrap', button: 'Scrap', icon: Recycle, title: 'New scrap', action: 'SCRAP', tone: 'danger', submit: 'Save scrap' },
  adjustment: { label: 'Adjustment', button: 'Adjustment', icon: SlidersHorizontal, title: 'New adjustment', action: 'ADJUST', tone: 'brand', submit: 'Save adjustment' },
  issue: { label: 'Issue', button: 'Issue', icon: ArrowRightFromLine, title: 'Issue to workers', action: 'ISSUE', tone: 'brand', submit: 'Save issue' },
  return: { label: 'Return', button: null, title: 'Return', action: 'RETURN', tone: 'success', submit: null },
  // Material used up at work (cement and the like), recorded on a return.
  consume: { label: 'Used', button: null, title: 'Used at work', action: 'RETURN', tone: 'neutral', submit: null },
};

// The entry types that have their own "+" button and form.
export const NEW_ENTRY_TYPES = Object.entries(ENTRY_TYPES).filter(([, meta]) => meta.button);

// Where an issue stands: open while some of it is still with the workers.
export function IssueStatusBadge({ entry }) {
  return entry.issueStatus === 'open' ? <Badge tone="warning">With workers</Badge> : <Badge tone="success">Closed</Badge>;
}

// Closed: everything issued has been returned, used up, scrapped or written off.
export const issueStatusLabel = (entry) => (entry.issueStatus === 'open' ? 'With workers' : 'Closed');

export function EntryTypeBadge({ type }) {
  return <Badge tone={ENTRY_TYPES[type]?.tone ?? 'neutral'}>{ENTRY_TYPES[type]?.label ?? type}</Badge>;
}

export const DISPATCH_STATUSES = {
  in_transit: { label: 'In transit', tone: 'warning' },
  received: { label: 'Received', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

// Where a dispatch stands. A received dispatch with material still missing says so.
export function DispatchStatusBadge({ entry }) {
  if (entry.dispatchStatus === 'received' && entry.missingQuantity > 0) return <Badge tone="danger">Items missing</Badge>;
  const meta = DISPATCH_STATUSES[entry.dispatchStatus] ?? { label: entry.dispatchStatus, tone: 'neutral' };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function dispatchStatusLabel(entry) {
  if (entry.dispatchStatus === 'received' && entry.missingQuantity > 0) return 'Items missing';
  return DISPATCH_STATUSES[entry.dispatchStatus]?.label ?? entry.dispatchStatus ?? '';
}

export function formatQuantity(value, unit) {
  return `${formatNumber(value, 3)}${unit ? ` ${unit}` : ''}`;
}

// Whether the signed-in user covers this site (the Admin covers every site).
export function coversSite(siteIds, siteId) {
  return siteIds === null || (siteIds ?? []).map(Number).includes(Number(siteId));
}

// The time an entry was recorded in the system.
export function entryTime(entry) {
  return entry.createdAt ? new Date(entry.createdAt).toLocaleTimeString(undefined, { timeStyle: 'short' }) : null;
}

// When an entry happened: its date, with the time it was recorded.
export function entryDateTime(entry) {
  const time = entryTime(entry);
  return time ? `${formatDateOnly(entry.entryDate)}, ${time}` : formatDateOnly(entry.entryDate);
}

// When a dispatch was received: the received date, with the time it was recorded.
export function receivedDateTime(entry) {
  if (!entry.receivedDate) return null;
  const time = entry.receivedAt ? new Date(entry.receivedAt).toLocaleTimeString(undefined, { timeStyle: 'short' }) : null;
  return time ? `${formatDateOnly(entry.receivedDate)}, ${time}` : formatDateOnly(entry.receivedDate);
}

// The same, on two lines, for a narrow table column.
export function EntryDateCell({ entry, by }) {
  const time = entryTime(entry);
  return (
    <div className="flex flex-col whitespace-nowrap">
      <span>{formatDateOnly(entry.entryDate)}</span>
      <span className="text-xs text-steel-500">{[time, by && `by ${by}`].filter(Boolean).join(' · ')}</span>
    </div>
  );
}

export function itemPath(item) {
  return [item.categoryName, item.subCategoryName].filter(Boolean).join(' › ');
}

// Where an entry happened, in words.
export function entryPlace(entry) {
  if (entry.entryType === 'dispatch') return `${entry.fromSiteName} → ${entry.siteName}`;
  return entry.siteName;
}

// The vehicle and driver of a dispatch, in words.
export function vehicleText(entry) {
  return [entry.vehicleLabel, entry.driverName && `Driver ${entry.driverName}`].filter(Boolean).join(' · ');
}

// What an entry was for, in words. Scrap value is shown only to those who see costs (it is in the entry only for them).
export function entryDetail(entry) {
  if (entry.entryType === 'purchase') return [entry.supplierName, entry.billNumber && `Bill ${entry.billNumber}`].filter(Boolean).join(' · ');
  if (entry.entryType === 'dispatch') return vehicleText(entry);
  if (entry.entryType === 'issue') return issueText(entry);
  if (entry.entryType === 'return') return `Back to store · from ${entry.relatedEntryNumber ?? 'an issue'}`;
  // Scrap and losses recorded by a return: the material came back damaged, or was lost at work.
  const atWork = entry.relatedEntryType === 'return';
  if (entry.entryType === 'scrap') {
    const scrap = entry.scrapValue != null ? `Scrap value ${formatCurrency(entry.scrapValue)}` : '';
    return atWork ? ['Damaged at work', scrap].filter(Boolean).join(' · ') : scrap || (entry.remarks ?? '');
  }
  if (entry.entryType === 'consume') return `Used at work · ${entry.relatedEntryNumber ?? 'a return'}`;
  if (entry.reason === 'Found') return `Found · missing from ${entry.relatedEntryNumber ?? 'a dispatch'}`;
  if (atWork) return `Lost at work · ${entry.relatedEntryNumber}`;
  return entry.reason;
}

// What an issue was for and who took it, in words.
export function issueText(entry) {
  return [entry.purpose, entry.issuedTo && `To ${entry.issuedTo}`].filter(Boolean).join(' · ');
}

// The sites to pick from: `own` are the user's sites (where they record entries), `all` every active site (where a
// dispatch may go).
export function useCentringSites() {
  const [sites, setSites] = useState(null);
  useEffect(() => {
    let cancelled = false;
    centringApi
      .sites()
      .then((r) => !cancelled && setSites(r.data))
      .catch(() => !cancelled && setSites({ own: [], all: [] }));
    return () => {
      cancelled = true;
    };
  }, []);
  return sites;
}
