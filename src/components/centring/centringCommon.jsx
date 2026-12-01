import { useEffect, useState } from 'react';
import { centringApi } from '../../api/client';
import { Badge } from '../ui';
import { formatCurrency, formatDateOnly, formatNumber } from '../../config/fuel';

// The reasons a user picks for an adjustment. "Found" is made by the system when missing material of a dispatch turns up.
export const ADJUSTMENT_REASONS = ['Lost', 'Stock count'];

// The four ways stock moves. Material is bought into a site, dispatched from site to site, and scrapped at the end;
// adjustments correct a site's stock.
export const ENTRY_TYPES = {
  purchase: { label: 'Purchase', button: '+ Purchase', title: 'New purchase', action: 'PURCHASE', tone: 'success', submit: 'Save purchase' },
  dispatch: { label: 'Dispatch', button: '+ Dispatch', title: 'New dispatch', action: 'DISPATCH', tone: 'warning', submit: 'Save dispatch' },
  scrap: { label: 'Scrap', button: '+ Scrap', title: 'New scrap', action: 'SCRAP', tone: 'danger', submit: 'Save scrap' },
  adjustment: { label: 'Adjustment', button: '+ Adjustment', title: 'New adjustment', action: 'ADJUST', tone: 'brand', submit: 'Save adjustment' },
};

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
  if (entry.entryType === 'scrap') return entry.scrapValue != null ? `Scrap value ${formatCurrency(entry.scrapValue)}` : (entry.remarks ?? '');
  if (entry.reason === 'Found') return `Found · missing from ${entry.relatedEntryNumber ?? 'a dispatch'}`;
  return entry.reason;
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
