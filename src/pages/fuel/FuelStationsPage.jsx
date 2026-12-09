import { useCallback, useEffect, useState } from 'react';
import { fuelStationsApi } from '../../api/client';
import { Alert, Badge, Button, Field, Input, Modal, Pagination, Select, Spinner, Table, FilterBar, countActiveFilters, resetFilters, PageTitle, ActionLabel } from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import { tidyName, validateLettersOnlyName, validateLocation } from '../../utils/placeValidation';

const STATUS_OPTIONS = [
  { value: '', label: 'Active (default)' },
  { value: 'archived', label: 'Archived' },
];

// Keep the phone rule in step with readPhone in the backend's fuelStation.service.js.
const PHONE_CHARACTERS = /^\+?[0-9\s\-()]+$/;
const PHONE_MESSAGE = 'Enter a valid Indian phone number: a 10-digit mobile (e.g. +91 98765 43210) or a landline with STD code (e.g. 020 2712 3456).';

// Indian numbers only: 10 national digits (mobile starts 6–9, landline = STD code + number),
// written bare, with a leading 0, or with +91 / 91.
function validatePhone(value) {
  const phone = value.trim();
  if (!phone) return undefined;
  if (!PHONE_CHARACTERS.test(phone)) return 'Phone can only contain digits, spaces and + - ( )';
  const digits = phone.replace(/\D/g, '');
  let national = null;
  if (phone.startsWith('+')) {
    if (digits.length === 12 && digits.startsWith('91')) national = digits.slice(2);
  } else if (digits.length === 12 && digits.startsWith('91')) national = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
  else if (digits.length === 10) national = digits;
  if (!national || !/^[1-9]\d{9}$/.test(national) || /^(\d)\1+$/.test(national)) return PHONE_MESSAGE;
  return undefined;
}

// `initial` is the saved station on an edit, so values saved before these rules can stay as they are.
function validatorsFor(initial) {
  return {
    stationName: (value) => validateLettersOnlyName(value, 'Station name', initial?.stationName),
    location: (value) => validateLocation(value, initial?.location),
    phone: validatePhone,
  };
}

function validateStation(form, initial) {
  const errors = {};
  for (const [field, validate] of Object.entries(validatorsFor(initial))) {
    const message = validate(form[field]);
    if (message) errors[field] = message;
  }
  return errors;
}

function StationForm({ mode, initial, onCancel, onSaved }) {
  const [form, setForm] = useState({
    stationName: initial?.stationName ?? '',
    location: initial?.location ?? '',
    phone: initial?.phone ?? '',
  });
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  // Check a field when the user leaves it, but don't nag about an empty field they only tabbed through.
  const check = (field) => () => {
    if (!form[field].trim()) return;
    setErrors((e) => ({ ...e, [field]: validatorsFor(initial)[field](form[field]) }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    const found = validateStation(form, initial);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSubmitting(true);
    try {
      const payload = {
        stationName: tidyName(form.stationName),
        location: form.location.trim() || null,
        phone: form.phone.trim() || null,
      };
      if (mode === 'create') await fuelStationsApi.create(payload);
      else await fuelStationsApi.update(initial.id, payload);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Alert tone="error">{error}</Alert>

      <Field label="Station name" required error={errors.stationName} hint="Letters and spaces only">
        {({ id, invalid, describedBy }) => (
          <Input
            id={id}
            invalid={invalid}
            describedBy={describedBy}
            value={form.stationName}
            onChange={update('stationName')}
            onBlur={check('stationName')}
            maxLength={255}
            placeholder="e.g. Shree Petroleum"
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
            placeholder="e.g. Chakan–Talegaon Road, Chakan"
          />
        )}
      </Field>
      <Field label="Phone" error={errors.phone}>
        {({ id, invalid, describedBy }) => (
          <Input
            id={id}
            invalid={invalid}
            describedBy={describedBy}
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={update('phone')}
            onBlur={check('phone')}
            maxLength={20}
            placeholder="e.g. +91 98765 43210"
          />
        )}
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {mode === 'create' ? 'Add station' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

export default function FuelStationsPage() {
  const [filters, setFilters] = useState({ search: '', status: '', page: 1 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [formState, setFormState] = useState(null);
  const [archiving, setArchiving] = useState(null);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [restoringId, setRestoringId] = useState(null);

  const load = useCallback(async (activeFilters) => {
    setError(null);
    try {
      const response = await fuelStationsApi.list({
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

  async function handleArchive() {
    setDeletePending(true);
    setDeleteError(null);
    try {
      await fuelStationsApi.remove(archiving.id, 'DELETE');
      setArchiving(null);
      await load(filters);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeletePending(false);
    }
  }

  async function handleRestore(station) {
    setRestoringId(station.id);
    setError(null);
    try {
      await fuelStationsApi.restore(station.id);
      await load(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  }

  const columns = [
    { key: 'stationName', label: 'Station', wrap: true },
    { key: 'location', label: 'Location', wrap: true, render: (s) => s.location ?? '—' },
    { key: 'phone', label: 'Phone', render: (s) => s.phone ?? '—' },
    { key: 'status', label: 'Status', render: (s) => <Badge tone={s.status === 'archived' ? 'neutral' : 'success'}>{s.status}</Badge> },
    {
      key: 'actions',
      label: '',
      render: (s) => (
        <div className="flex justify-end gap-3">
          <Can resource="FUEL_STATION" action="UPDATE">
            <button type="button" className="font-semibold text-brand-600 hover:underline" onClick={() => setFormState(s)}>
              <ActionLabel>Edit</ActionLabel>
            </button>
          </Can>
          <Can resource="FUEL_STATION" action="DELETE">
            {s.status === 'active' && (
              <button type="button" className="font-semibold text-danger-600 hover:underline" onClick={() => setArchiving(s)}>
                <ActionLabel>Delete</ActionLabel>
              </button>
            )}
          </Can>
          <Can resource="FUEL_STATION" action="RESTORE">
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
          <PageTitle className="text-xl font-semibold text-steel-900">Fuel Stations</PageTitle>
          <p className="mt-1 text-steel-500">The pumps your carrier vehicles buy fuel from.</p>
        </div>
        <Can resource="FUEL_STATION" action="CREATE">
          <Button onClick={() => setFormState('create')}>Add station</Button>
        </Can>
      </div>

      <Alert tone="error">{error}</Alert>

      <FilterBar
        className="sm:max-w-md sm:grid-cols-2"
        activeCount={countActiveFilters(filters, ['status'])}
        onClear={countActiveFilters(filters, ['search', 'status']) ? () => setFilters((f) => resetFilters(f, ['search', 'status'])) : undefined}
        search={
          <Input
            placeholder="Search by name..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
          />
        }
      >
        <Select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FilterBar>

      <div className="rounded border border-steel-200 bg-surface">
        {!result ? (
          <Spinner label="Loading fuel stations" />
        ) : (
          <>
            <Table columns={columns} rows={result.data} getRowKey={(s) => s.id} emptyMessage="No fuel stations yet. Add the pumps your carriers use." />
            <Pagination
              page={result.pagination.page}
              pages={result.pagination.pages}
              total={result.pagination.total}
              onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
            />
          </>
        )}
      </div>

      <Modal open={formState !== null} onClose={() => setFormState(null)} title={formState === 'create' ? 'Add fuel station' : 'Edit fuel station'}>
        {formState !== null && (
          <StationForm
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

      <DeleteWordModal
        open={archiving !== null}
        title="Delete this fuel station?"
        description={`${archiving?.stationName} will be archived. Past collections keep showing its name.`}
        onCancel={() => setArchiving(null)}
        onConfirm={handleArchive}
        pending={deletePending}
        error={deleteError}
      />
    </div>
  );
}
