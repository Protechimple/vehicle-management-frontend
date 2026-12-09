import { Link } from 'react-router-dom';
import { Badge, ActionLabel } from '../ui';
import Can from '../Can';
import { useAuth } from '../../context/AuthContext';
import { MAINTENANCE_TYPE, STAGE, elapsedMinutes, formatDuration } from '../../config/maintenance';

export { DateTimeCell } from '../ui/Table';

export function assetDetailPath(assetType, assetRecordId) {
  if (!assetRecordId) return null;
  return assetType === 'VEHICLE' ? `/vehicles/${assetRecordId}` : `/machinery/${assetRecordId}`;
}

export function AssetCell({ record }) {
  const path = assetDetailPath(record.assetType, record.assetRecordId);
  const label = record.assetLabel ?? record.assetId;
  return (
    <div className="flex flex-col">
      {path ? (
        <Link to={path} className="font-semibold text-brand-600 hover:underline">
          {label}
        </Link>
      ) : (
        <span className="font-semibold text-steel-900">{label}</span>
      )}
      <span className="text-xs text-steel-500">
        {record.assetId} · {record.assetType === 'VEHICLE' ? 'Vehicle' : 'Machinery'}
      </span>
    </div>
  );
}

export function AssetPrintCell({ record }) {
  return (
    <>
      <span className="font-semibold">{record.assetLabel ?? record.assetId}</span>
      <span className="block text-neutral-600">
        {record.assetId} · {record.assetType === 'VEHICLE' ? 'Vehicle' : 'Machinery'}
      </span>
    </>
  );
}

export function TypeBadge({ type }) {
  const meta = MAINTENANCE_TYPE[type];
  return <Badge tone={meta?.tone}>{meta?.label ?? type}</Badge>;
}

export function StageBadge({ stage }) {
  const meta = STAGE[stage];
  return <Badge tone={meta?.tone}>{meta?.label ?? stage}</Badge>;
}

export function DowntimeCell({ record, now }) {
  if (record.type !== 'breakdown') return <span className="text-steel-400">—</span>;
  if (record.stage === 'resolved' || record.status === 'archived') {
    return <span className="tabular-nums">{formatDuration(record.downtimeMinutes)}</span>;
  }
  return (
    <span className="font-semibold text-danger-600 tabular-nums" title="Still down — counting from when it was reported">
      {formatDuration(elapsedMinutes(record.reportedAt, now))}
    </span>
  );
}

export function downtimeText(record, now) {
  if (record.type !== 'breakdown') return '—';
  if (record.stage === 'resolved' || record.status === 'archived') return formatDuration(record.downtimeMinutes);
  return `${formatDuration(elapsedMinutes(record.reportedAt, now))} (still down)`;
}

export function RowActions({ record, onAction }) {
  const { role, user } = useAuth();

  if (record.status === 'archived') return <Badge tone="neutral">Deleted</Badge>;
  // Part of an asset's history from before it came to this supervisor's site: readable, not theirs to change.
  if (role !== 'admin' && !(user?.siteIds ?? [user?.siteId]).map(Number).includes(Number(record.siteId))) return <span className="text-xs text-steel-500">View only</span>;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Can resource="MAINTENANCE" action="UPDATE">
        {record.stage === 'reported' && (
          <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => onAction('start', record)}>
            <ActionLabel>Start work</ActionLabel>
          </button>
        )}
        {record.stage === 'in_progress' && (
          <button type="button" className="font-semibold text-success-600 hover:underline" onClick={() => onAction('resolve', record)}>
            {record.type === 'preventive' ? 'Complete' : 'Resolve'}
          </button>
        )}
        <button type="button" className="font-semibold text-steel-600 hover:underline" onClick={() => onAction('edit', record)}>
          <ActionLabel>Edit</ActionLabel>
        </button>
      </Can>
      <Can resource="MAINTENANCE" action="UPDATE_COST">
        <button type="button" className="font-semibold text-steel-600 hover:underline" onClick={() => onAction('cost', record)}>
          <ActionLabel>Edit cost</ActionLabel>
        </button>
      </Can>
      <Can resource="MAINTENANCE" action="DELETE">
        <button type="button" className="font-semibold text-danger-600 hover:underline" onClick={() => onAction('delete', record)}>
          <ActionLabel>Delete</ActionLabel>
        </button>
      </Can>
    </div>
  );
}
