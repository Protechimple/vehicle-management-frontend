import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { vehiclesApi, sitesApi } from '../api/client';
import { Alert, Badge, Button, Card, Spinner, BackLink, PageTitle, ActionLabel } from '../components/ui';
import Can from '../components/Can';
import DeleteWordModal from '../components/DeleteWordModal';
import AssetDocumentsCard from '../components/AssetDocumentsCard';
import AssetCostCard from '../components/AssetCostCard';
import AssetPhotosCard from '../components/AssetPhotosCard';
import AssetPhoto from '../components/AssetPhoto';
import { DOCUMENT_LABELS } from '../config/assetDocuments';
import { ROUTE_ICONS } from '../components/ui/icons';

function Detail({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-steel-500 uppercase">{label}</dt>
      <dd className="mt-1 text-steel-900">{children ?? <span className="text-steel-400">—</span>}</dd>
    </div>
  );
}

function formatDate(value) {
  if (!value) return null;
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function VehicleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const photoUploadErrors = useLocation().state?.photoUploadErrors ?? [];

  const [vehicle, setVehicle] = useState(null);
  const [siteName, setSiteName] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await vehiclesApi.get(id);
      setVehicle(response.data);
    } catch (err) {
      setLoadError(err.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!vehicle?.currentSiteId) {
      setSiteName(null);
      return;
    }
    sitesApi
      .get(vehicle.currentSiteId)
      .then((response) => setSiteName(response.data.name))
      .catch(() => setSiteName(null));
  }, [vehicle?.currentSiteId]);

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await vehiclesApi.remove(id, 'DELETE');
      navigate('/vehicles');
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  async function handleRestore() {
    setRestoring(true);
    setRestoreError(null);
    try {
      await vehiclesApi.restore(id);
      await load();
    } catch (err) {
      setRestoreError(err.message);
    } finally {
      setRestoring(false);
    }
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-4xl">
        <Alert tone="error">{loadError}</Alert>
        <Link to="/vehicles" className="font-semibold text-brand-600 hover:underline">
          <ActionLabel>Back to vehicles</ActionLabel>
        </Link>
      </div>
    );
  }

  if (!vehicle) return <Spinner label="Loading vehicle" />;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div className="flex items-start gap-3">
          <AssetPhoto
            assetType="VEHICLE"
            assetId={vehicle.assetId}
            photoId={vehicle.coverPhotoId}
            alt={vehicle.registrationNumber}
            className="mt-1 size-16 shrink-0 rounded border border-steel-200"
          />
          <div>
            <BackLink to="/vehicles" label="All vehicles" />
            <PageTitle className="mt-1 text-xl font-semibold text-steel-900">{vehicle.registrationNumber}</PageTitle>
            <div className="mt-1 flex items-center gap-1.5">
              <Badge tone={vehicle.status === 'archived' ? 'neutral' : 'success'}>{vehicle.status}</Badge>
              {vehicle.isServiceDue && <Badge tone="warning">Service due</Badge>}
            </div>
          </div>
        </div>

        {vehicle.status === 'active' ? (
          <div className="flex flex-wrap gap-2">
            <Button
              as={Link}
              to={`/compliance?assetType=VEHICLE&assetId=${encodeURIComponent(vehicle.assetId)}`}
              variant="secondary"
              icon={ROUTE_ICONS['/compliance']}
            >
              Compliance
            </Button>
            <Button
              as={Link}
              to={`/maintenance/history?assetType=VEHICLE&assetId=${encodeURIComponent(vehicle.assetId)}`}
              variant="secondary"
            >
              Maintenance history
            </Button>
            <Can resource="VEHICLE" action="UPDATE">
              <Button as={Link} to={`/vehicles/${vehicle.id}/edit`} variant="secondary">
                Edit
              </Button>
            </Can>
            <Can resource="VEHICLE" action="DELETE">
              <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
                Delete
              </Button>
            </Can>
          </div>
        ) : (
          <Can resource="VEHICLE" action="RESTORE">
            <div className="flex flex-col items-end gap-1">
              <Button variant="secondary" onClick={handleRestore} disabled={restoring}>
                {restoring ? 'Restoring…' : 'Restore'}
              </Button>
              {restoreError && <p className="text-sm text-danger-600">{restoreError}</p>}
            </div>
          </Can>
        )}
      </div>

      {photoUploadErrors.length > 0 && (
        <Alert tone="error">
          The vehicle was created, but some photos did not upload. Add them again in the Photos section:
          <ul className="mt-1 list-disc pl-4">
            {photoUploadErrors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </Alert>
      )}

      {vehicle.missingDocTypes?.length > 0 && (
        <Alert tone="warning">
          {vehicle.missingDocTypes.map((docType) => DOCUMENT_LABELS[docType] ?? docType).join(' and ')} not uploaded yet.
          Upload {vehicle.missingDocTypes.length > 1 ? 'them' : 'it'} in the Documents section below.
        </Alert>
      )}

      <Card title="Vehicle details">
        <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Asset ID">{vehicle.assetId}</Detail>
          <Detail label="Registration number">{vehicle.registrationNumber}</Detail>
          <Detail label="Type">{vehicle.type}</Detail>
          <Detail label="Fuel type">{vehicle.fuelType}</Detail>
          <Detail label="Year">{vehicle.year}</Detail>
          <Detail label="Model number">{vehicle.modelNumber}</Detail>
          <Detail label="Chassis number">{vehicle.chassisNumber}</Detail>
          <Detail label="Current site">{siteName ?? (vehicle.currentSiteId ? '—' : 'Not assigned')}</Detail>
          {vehicle.isHoursBased ? (
            <>
              <Detail label="Current hours">{Number(vehicle.currentHours).toLocaleString()}</Detail>
              <Detail label="Service interval (hours)">
                {Number(vehicle.serviceIntervalHours).toLocaleString()}
              </Detail>
              <Detail label="Next service due at">
                {Number(vehicle.nextServiceHours).toLocaleString()} hrs
              </Detail>
            </>
          ) : (
            <>
              <Detail label="Current KM">{Number(vehicle.currentKM).toLocaleString()}</Detail>
              <Detail label="Service interval (KM)">
                {Number(vehicle.serviceIntervalKM).toLocaleString()}
              </Detail>
              <Detail label="Next service due at">
                {Number(vehicle.nextServiceKM).toLocaleString()} KM
              </Detail>
            </>
          )}
          <Detail label="Created">{formatDate(vehicle.createdAt)}</Detail>
          <Detail label="Last updated">{formatDate(vehicle.updatedAt)}</Detail>
          {vehicle.status === 'archived' && (
            <Detail label="Archived">{formatDate(vehicle.archivedAt)}</Detail>
          )}
        </dl>
      </Card>

      <Can resource="DOCUMENT" action="READ">
        <AssetPhotosCard assetType="VEHICLE" assetId={vehicle.assetId} onChange={load} />
        <AssetDocumentsCard assetType="VEHICLE" assetId={vehicle.assetId} onChange={load} />
      </Can>

      <AssetCostCard assetType="VEHICLE" asset={vehicle} />

      <DeleteWordModal
        open={confirmingDelete}
        title="Delete this vehicle?"
        description={`${vehicle.registrationNumber} will be archived. It disappears from the fleet list, but its history is preserved and it can be restored later from this page.`}
        onCancel={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
        pending={deleting}
        error={deleteError}
      />
    </div>
  );
}
