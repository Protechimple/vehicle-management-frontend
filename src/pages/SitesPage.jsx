import { useCallback, useEffect, useState } from 'react';
import { sitesApi, listAll } from '../api/client';
import { Alert, Badge, Button, Field, Input, Modal, Pagination, Select, Spinner, Table, FilterBar, countActiveFilters, resetFilters } from '../components/ui';
import Can from '../components/Can';
import DeleteWordModal from '../components/DeleteWordModal';
import { tidyName, validateLettersOnlyName, validateLocation } from '../utils/placeValidation';

const STATUS_OPTIONS = [
  { value: '', label: 'Active (default)' },
  { value: 'archived', label: 'Archived' },
];

// Before deleting, ask the server what still points at the site. A site with linked records can't be deleted;
// one with none is removed for good. The server checks again when deleting, so this only spares the user a wasted step.
// Sized for phones as small as 320px: long site names wrap instead of widening the dialog, the module list goes to
// two columns only when there is room, and the Close button spans the footer on touch-sized screens.
function SiteBlockedModal({ site, modules, onClose }) {
  return (
    <Modal
      open
      onClose={onClose}
      title="This site can't be deleted"
      footer={
        <Button variant="secondary" onClick={onClose} className="w-full sm:w-auto pointer-coarse:min-h-11">
          Close
        </Button>
      }
    >
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded border border-warning-600/30 bg-warning-50 px-3 py-2.5 text-sm text-warning-600"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className="mt-0.5 size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 3.5 2.5 16.5h15L10 3.5Z" />
          <path d="M10 8.5v3.5M10 14.25v.01" />
        </svg>
        <p className="min-w-0 wrap-anywhere">
          <span className="font-semibold">{site.name}</span> has records in the modules below, so it can't be deleted.
        </p>
      </div>

      <h3 className="mt-4 mb-2 text-sm font-semibold text-steel-700">Affected modules</h3>
      <ul className={`grid gap-x-6 text-sm text-steel-700 ${modules.length > 4 ? 'sm:grid-cols-2' : ''}`}>
        {modules.map((name) => (
          <li key={name} className="min-w-0 border-b border-steel-100 py-1.5 wrap-anywhere">
            {name}
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function StatusBadge({ status }) {
  return <Badge tone={status === 'archived' ? 'neutral' : 'success'}>{status}</Badge>;
}

// Site names are unique within the organisation, archived sites included. Like the server, the match ignores case and
// accents, so "D-mart" and "d-mart" clash. The server checks again on save (it also sees sites this user can't).
function duplicateSiteMessage(value, sites, initial) {
  const name = tidyName(value);
  const clash = sites.find((s) => s.id !== initial?.id && s.name.localeCompare(name, undefined, { sensitivity: 'base' }) === 0);
  if (!clash) return undefined;
  return clash.status === 'archived'
    ? `An archived site named "${clash.name}" already exists. Restore it from the Archived list, or choose a different name.`
    : `A site named "${clash.name}" already exists. Choose a different name.`;
}

// `initial` is the saved site on an edit, so values saved before these rules can stay as they are.
function validatorsFor(initial, sites) {
  return {
    name: (value) => validateLettersOnlyName(value, 'Site name', initial?.name) ?? duplicateSiteMessage(value, sites, initial),
    location: (value) => validateLocation(value, initial?.location),
  };
}

function SiteForm({ mode, initial, onCancel, onSaved }) {
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    location: initial?.location ?? '',
  });
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  // Every site's name, active and archived, for the duplicate check. If they can't be loaded, the server still checks.
  const [sites, setSites] = useState([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listAll(sitesApi.list), listAll(sitesApi.list, { status: 'archived' })])
      .then(([active, archived]) => {
        if (!cancelled) setSites([...active.data, ...archived.data]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  // Check a field when the user leaves it, but don't nag about an empty field they only tabbed through.
  const check = (field) => () => {
    if (!form[field].trim()) return;
    setErrors((e) => ({ ...e, [field]: validatorsFor(initial, sites)[field](form[field]) }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    const found = {};
    for (const [field, validate] of Object.entries(validatorsFor(initial, sites))) {
      const message = validate(form[field]);
      if (message) found[field] = message;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSubmitting(true);
    try {
      const payload = { name: tidyName(form.name), location: form.location.trim() || null };
      const response =
        mode === 'create' ? await sitesApi.create(payload) : await sitesApi.update(initial.id, payload);
      onSaved(response.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Alert tone="error">{error}</Alert>

      <Field label="Name" required error={errors.name} hint="Letters and spaces only, e.g. Chakan Plant">
        {({ id, invalid, describedBy }) => (
          <Input
            id={id}
            invalid={invalid}
            describedBy={describedBy}
            value={form.name}
            onChange={update('name')}
            onBlur={check('name')}
            maxLength={150}
            required
          />
        )}
      </Field>

      <Field label="Location" error={errors.location}>
        {({ id, invalid, describedBy }) => (
          <Input
            id={id}
            invalid={invalid}
            describedBy={describedBy}
            value={form.location}
            onChange={update('location')}
            onBlur={check('location')}
            maxLength={255}
            placeholder="e.g. Talegaon Dabhade to Chakan (SH-55), Pune"
          />
        )}
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {mode === 'create' ? 'Create site' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

export default function SitesPage() {
  const [filters, setFilters] = useState({ search: '', status: '', page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [formState, setFormState] = useState(null);
  // { site, modules } once the server has said which modules still hold records for the site.
  const [deleting, setDeleting] = useState(null);
  const [checkingId, setCheckingId] = useState(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [restoringId, setRestoringId] = useState(null);

  const load = useCallback(async (activeFilters) => {
    setError(null);
    try {
      const response = await sitesApi.list({
        search: activeFilters.search || undefined,
        status: activeFilters.status || undefined,
        page: activeFilters.page,
      });
      setResult(response);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(filters), 300);
    return () => clearTimeout(timer);
  }, [filters, load]);

  async function startDelete(site) {
    setCheckingId(site.id);
    setError(null);
    setDeleteError(null);
    try {
      const response = await sitesApi.dependencies(site.id);
      setDeleting({ site, modules: response.data.modules });
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingId(null);
    }
  }

  async function handleDelete() {
    setDeletePending(true);
    setDeleteError(null);
    try {
      await sitesApi.remove(deleting.site.id, 'DELETE');
      setDeleting(null);
      await load(filters);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeletePending(false);
    }
  }

  async function handleRestore(site) {
    setRestoringId(site.id);
    setError(null);
    try {
      await sitesApi.restore(site.id);
      await load(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  }

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'location', label: 'Location', render: (s) => s.location ?? '—' },
    { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'actions',
      label: '',
      render: (s) => (
        <div className="flex justify-end gap-3">
          <Can resource="SITE" action="UPDATE">
            <button
              type="button"
              className="font-semibold text-brand-600 hover:underline"
              onClick={() => setFormState(s)}
            >
              Edit
            </button>
          </Can>
          <Can resource="SITE" action="DELETE">
            <button
              type="button"
              className="font-semibold text-danger-600 hover:underline disabled:opacity-60"
              disabled={checkingId === s.id}
              onClick={() => startDelete(s)}
            >
              {checkingId === s.id ? 'Checking…' : 'Delete'}
            </button>
          </Can>
          <Can resource="SITE" action="RESTORE">
            {s.status === 'archived' && (
              <button
                type="button"
                className="font-semibold text-brand-600 hover:underline disabled:opacity-60"
                disabled={restoringId === s.id}
                onClick={() => handleRestore(s)}
              >
                {restoringId === s.id ? 'Restoring…' : 'Restore'}
              </button>
            )}
          </Can>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5 [&>:not(:first-child)]:ml-auto [&>:not(:first-child)]:justify-end">
        <div>
          <h1 className="text-xl font-semibold text-steel-900">Sites</h1>
          <p className="mt-1 text-steel-500">Locations a vehicle or machine can be assigned to.</p>
        </div>
        <Can resource="SITE" action="CREATE">
          <Button onClick={() => setFormState('create')}>Add site</Button>
        </Can>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <FilterBar
        className="sm:grid-cols-2 sm:max-w-md"
        activeCount={countActiveFilters(filters, ['status'])}
        onClear={countActiveFilters(filters, ['search', 'status']) ? () => setFilters((f) => resetFilters(f, ['search', 'status'])) : undefined}
        search={
          <Input
            placeholder="Search by name or location..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
          />
        }
      >
        <Select
          value={filters.status}
          onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FilterBar>

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          <Spinner label="Loading sites" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(s) => s.id}
              emptyMessage="No sites match these filters."
            />
            <Pagination
              page={result.pagination.page}
              pages={result.pagination.pages}
              total={result.pagination.total}
              onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            />
          </>
        )}
      </div>

      <Modal
        open={formState !== null}
        onClose={() => setFormState(null)}
        title={formState === 'create' ? 'Add site' : 'Edit site'}
      >
        {formState !== null && (
          <SiteForm
            mode={formState === 'create' ? 'create' : 'edit'}
            initial={formState === 'create' ? null : formState}
            onCancel={() => setFormState(null)}
            onSaved={async () => {
              setFormState(null);
              await load(filters);
            }}
          />
        )}
      </Modal>

      {deleting && deleting.modules.length > 0 && (
        <SiteBlockedModal site={deleting.site} modules={deleting.modules} onClose={() => setDeleting(null)} />
      )}

      <DeleteWordModal
        open={deleting !== null && deleting.modules.length === 0}
        title="Permanently delete this site?"
        description={`${deleting?.site.name} has no linked records. It will be removed completely and can't be restored.`}
        confirmLabel="Delete permanently"
        onCancel={() => setDeleting(null)}
        onConfirm={handleDelete}
        pending={deletePending}
        error={deleteError}
      />
    </div>
  );
}
