import { useCallback, useEffect, useState } from 'react';
import { suppliersApi } from '../../api/client';
import { Alert, Badge, Button, Field, Input, Modal, Pagination, Select, Spinner, Table, FilterBar, countActiveFilters, resetFilters, PageTitle, ActionLabel } from '../../components/ui';
import Can from '../../components/Can';
import DeleteWordModal from '../../components/DeleteWordModal';
import useLastValidPage from '../../hooks/useLastValidPage';

const STATUS_OPTIONS = [
  { value: '', label: 'Active (default)' },
  { value: 'archived', label: 'Archived' },
];

function StatusBadge({ status }) {
  return <Badge tone={status === 'archived' ? 'neutral' : 'success'}>{status}</Badge>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^\+?[0-9\s\-()]+$/;

function validateSupplier(form) {
  const errors = {};
  if (!form.supplierName.trim()) errors.supplierName = 'Enter the supplier name.';
  const email = form.email.trim();
  if (email && !EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email';
  const phone = form.phone.trim();
  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (!PHONE_PATTERN.test(phone) || digits.length < 10 || digits.length > 15) {
      errors.phone = 'Enter a valid phone number';
    }
  }
  return errors;
}

function SupplierForm({ mode, initial, onCancel, onSaved }) {
  const [form, setForm] = useState({
    supplierName: initial?.supplierName ?? '',
    taxRegistrationNo: initial?.taxRegistrationNo ?? '',
    contactPerson: initial?.contactPerson ?? '',
    phone: initial?.phone ?? '',
    email: initial?.email ?? '',
    address: initial?.address ?? '',
  });
  const [error, setError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (field) => (event) => {
    const value = event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    const found = validateSupplier(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSubmitting(true);
    try {
      const payload = {
        supplierName: form.supplierName,
        taxRegistrationNo: form.taxRegistrationNo || null,
        contactPerson: form.contactPerson || null,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
      };
      const response =
        mode === 'create'
          ? await suppliersApi.create(payload)
          : await suppliersApi.update(initial.id, payload);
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

      <div className="grid gap-x-4 sm:grid-cols-2">
        <Field label="Supplier name" required error={errors.supplierName}>
          {({ id, invalid, describedBy }) => (
            <Input
              id={id}
              invalid={invalid}
              describedBy={describedBy}
              value={form.supplierName}
              onChange={update('supplierName')}
              maxLength={255}
              required
            />
          )}
        </Field>

        <Field label="Tax registration no.">
          {({ id, invalid, describedBy }) => (
            <Input
              id={id}
              invalid={invalid}
              describedBy={describedBy}
              value={form.taxRegistrationNo}
              onChange={update('taxRegistrationNo')}
              maxLength={64}
            />
          )}
        </Field>

        <Field label="Contact person">
          {({ id, invalid, describedBy }) => (
            <Input
              id={id}
              invalid={invalid}
              describedBy={describedBy}
              value={form.contactPerson}
              onChange={update('contactPerson')}
              maxLength={150}
            />
          )}
        </Field>

        <Field label="Phone" error={errors.phone}>
          {({ id, invalid, describedBy }) => (
            <Input
              type="tel"
              inputMode="tel"
              id={id}
              invalid={invalid}
              describedBy={describedBy}
              value={form.phone}
              onChange={update('phone')}
              maxLength={30}
            />
          )}
        </Field>

        <Field label="Email" error={errors.email}>
          {({ id, invalid, describedBy }) => (
            <Input
              id={id}
              invalid={invalid}
              describedBy={describedBy}
              type="email"
              value={form.email}
              onChange={update('email')}
              maxLength={255}
            />
          )}
        </Field>
      </div>

      <Field label="Address">
        {({ id, invalid, describedBy }) => (
          <Input
            id={id}
            invalid={invalid}
            describedBy={describedBy}
            value={form.address}
            onChange={update('address')}
            maxLength={2000}
          />
        )}
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={submitting}>
          {mode === 'create' ? 'Create supplier' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

export default function SuppliersPage() {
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
      const response = await suppliersApi.list({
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

  useLastValidPage(result, filters.page, setFilters);

  async function handleArchive() {
    setDeletePending(true);
    setDeleteError(null);
    try {
      await suppliersApi.remove(archiving.id, 'DELETE');
      setArchiving(null);
      await load(filters);
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setDeletePending(false);
    }
  }

  async function handleRestore(supplier) {
    setRestoringId(supplier.id);
    setError(null);
    try {
      await suppliersApi.restore(supplier.id);
      await load(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setRestoringId(null);
    }
  }

  const columns = [
    { key: 'supplierName', label: 'Name', wrap: true },
    { key: 'contactPerson', label: 'Contact', render: (s) => s.contactPerson ?? '—' },
    { key: 'phone', label: 'Phone', render: (s) => s.phone ?? '—' },
    { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    {
      key: 'actions',
      label: '',
      render: (s) => (
        <div className="flex justify-end gap-3">
          <Can resource="SUPPLIER" action="UPDATE">
            {s.status === 'active' && (
              <button
                type="button"
                className="font-semibold text-brand-600 hover:underline"
                onClick={() => setFormState(s)}
              >
                <ActionLabel>Edit</ActionLabel>
              </button>
            )}
          </Can>
          <Can resource="SUPPLIER" action="DELETE">
            {s.status === 'active' && (
              <button
                type="button"
                className="font-semibold text-danger-600 hover:underline"
                onClick={() => setArchiving(s)}
              >
                <ActionLabel>Delete</ActionLabel>
              </button>
            )}
          </Can>
          <Can resource="SUPPLIER" action="RESTORE">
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
          <PageTitle className="text-xl font-semibold text-steel-900">Suppliers</PageTitle>
          <p className="mt-1 text-steel-500">Who you buy inventory items from.</p>
        </div>
        <Can resource="SUPPLIER" action="CREATE">
          <Button onClick={() => setFormState('create')}>Add supplier</Button>
        </Can>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <FilterBar
        className="sm:grid-cols-2 sm:max-w-md"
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
          <Spinner label="Loading suppliers" />
        ) : (
          <>
            <Table
              columns={columns}
              rows={result.data}
              getRowKey={(s) => s.id}
              emptyMessage="No suppliers match these filters."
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
        title={formState === 'create' ? 'Add supplier' : 'Edit supplier'}
      >
        {formState !== null && (
          <SupplierForm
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
        title="Delete this supplier?"
        description={`${archiving?.supplierName} will be archived and disappear from the supplier list.`}
        onCancel={() => {
          setArchiving(null);
          setDeleteError(null);
        }}
        onConfirm={handleArchive}
        pending={deletePending}
        error={deleteError}
      />
    </div>
  );
}
