import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { driversApi, listAll, sitesApi } from '../../api/client';
import { Alert, BackLink, Button, Card, Field, Input, PageTitle, Select, Spinner } from '../../components/ui';
import { textareaClasses } from '../../components/drivers/DriverForms';
import { useAuth } from '../../context/AuthContext';
import useSiteNames from '../../hooks/useSiteNames';
import { SALARY_TYPES, todayDateOnly } from '../../config/drivers';
import { DRIVER_NAME_NUMBERS_ONLY, NOTES_NUMBERS_ONLY, lettersRequiredError } from '../../utils/textValidation';

const EMPTY = {
  name: '',
  mobile: '',
  address: '',
  licenceNumber: '',
  licenceType: '',
  licenceExpiry: '',
  joiningDate: todayDateOnly(),
  siteId: '',
  salaryType: 'monthly',
  salaryRate: '',
  notes: '',
};

const PHONE = /^\+?[0-9\s\-()]+$/;

function SectionTitle({ children }) {
  return <h2 className="mt-2 mb-3 border-b border-steel-100 pb-1.5 text-sm font-semibold tracking-wide text-steel-500 uppercase first:mt-0">{children}</h2>;
}

export default function DriverFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user, can, canPickSite } = useAuth();
  const seesSalary = can('DRIVER', 'SALARY');
  const siteNames = useSiteNames();

  const [form, setForm] = useState(EMPTY);
  const [original, setOriginal] = useState(null);
  const [sites, setSites] = useState([]);
  const [loadError, setLoadError] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (canPickSite) listAll(sitesApi.list).then((r) => setSites(r.data)).catch(() => setSites([]));
    if (!isEdit) return;
    driversApi
      .get(id)
      .then(({ data: d }) => {
        setOriginal(d);
        setForm({
          name: d.name,
          mobile: d.mobile,
          address: d.address ?? '',
          licenceNumber: d.licenceNumber ?? '',
          licenceType: d.licenceType ?? '',
          licenceExpiry: d.licenceExpiry ?? '',
          joiningDate: d.joiningDate,
          siteId: String(d.siteId),
          salaryType: d.salaryType,
          salaryRate: d.salaryRate == null ? '' : String(d.salaryRate),
          notes: d.notes ?? '',
        });
      })
      .catch((err) => setLoadError(err.message));
  }, [id, isEdit, canPickSite]);

  const update = (field) => (event) => {
    const { value } = event.target;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  function validate() {
    const found = {};
    if (!form.name.trim()) found.name = "Enter the driver's name.";
    else found.name = lettersRequiredError(form.name, DRIVER_NAME_NUMBERS_ONLY, original?.name);
    const digits = form.mobile.replace(/\D/g, '');
    if (!form.mobile.trim()) found.mobile = 'Enter a mobile number.';
    else if (!PHONE.test(form.mobile.trim()) || digits.length < 10 || digits.length > 15) found.mobile = 'Enter a valid mobile number (10–15 digits).';
    if (form.licenceNumber.trim() && !/^[A-Za-z0-9][A-Za-z0-9 /-]*$/.test(form.licenceNumber.trim())) {
      found.licenceNumber = 'Use only letters, numbers, spaces, / and -.';
    }
    if (!form.joiningDate) found.joiningDate = 'Enter the joining date.';
    else if (form.joiningDate > todayDateOnly()) found.joiningDate = "The joining date can't be in the future.";
    if (canPickSite && !form.siteId) found.siteId = 'Choose the site this driver works at.';
    if (seesSalary && form.salaryRate !== '' && !(Math.round(Number(form.salaryRate) * 100) > 0)) found.salaryRate = 'Enter an amount more than 0, or leave it empty.';
    found.notes = lettersRequiredError(form.notes, NOTES_NUMBERS_ONLY, original?.notes);
    return Object.fromEntries(Object.entries(found).filter(([, v]) => v));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;

    const payload = {
      name: form.name.trim(),
      mobile: form.mobile.trim(),
      address: form.address.trim() || null,
      licenceNumber: form.licenceNumber.trim() || null,
      licenceType: form.licenceType.trim() || null,
      licenceExpiry: form.licenceExpiry || null,
      joiningDate: form.joiningDate,
      siteId: canPickSite ? Number(form.siteId) : undefined,
      salaryType: form.salaryType,
      ...(seesSalary ? { salaryRate: form.salaryRate === '' ? null : Number(form.salaryRate) } : {}),
      notes: form.notes.trim() || null,
    };

    setSubmitting(true);
    try {
      const { data } = isEdit ? await driversApi.update(id, payload) : await driversApi.create(payload);
      navigate(`/drivers/${data.id}`, { state: { message: isEdit ? 'Driver updated.' : `Driver added as ${data.driverCode}.` } });
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const backLink = isEdit ? <BackLink to={`/drivers/${id}`} label="Driver" /> : <BackLink to="/drivers" label="Drivers" />;

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl">
        <Alert tone="error">{loadError}</Alert>
        {backLink}
      </div>
    );
  }
  if (isEdit && !original) return <Spinner label="Loading driver" />;

  const text = (field, label, props = {}) => (
    <Field label={label} required={props.required} error={errors[field]} hint={props.hint}>
      {({ id: fieldId, invalid, describedBy }) => (
        <Input id={fieldId} invalid={invalid} describedBy={describedBy} value={form[field]} onChange={update(field)} {...props.input} />
      )}
    </Field>
  );

  // Sites a moved driver can go to: active ones, plus the driver's current site even if it was archived since.
  const siteOptions = isEdit && original && !sites.some((s) => s.id === original.siteId) ? [{ id: original.siteId, name: siteNames[original.siteId] ?? 'Current site' }, ...sites] : sites;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-3">
        {backLink}
        <PageTitle className="mt-1 text-xl font-semibold text-steel-900">{isEdit ? `Edit ${original.name}` : 'Add driver'}</PageTitle>
      </div>

      <Card>
        <form onSubmit={handleSubmit} noValidate>
          <Alert tone="error">{submitError}</Alert>

          <SectionTitle>Driver</SectionTitle>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {text('name', 'Full name', { required: true, input: { maxLength: 150, autoComplete: 'off' } })}
            {text('mobile', 'Mobile number', { required: true, input: { type: 'tel', inputMode: 'tel', maxLength: 32 } })}
            {canPickSite ? (
              <Field label="Site" required error={errors.siteId} hint={isEdit ? 'Assigning the driver to a vehicle or machine also moves them to its site.' : undefined}>
                {({ id: fieldId, invalid, describedBy }) => (
                  <Select id={fieldId} invalid={invalid} describedBy={describedBy} value={form.siteId} onChange={update('siteId')}>
                    <option value="">Choose a site…</option>
                    {siteOptions.map((s) => (
                      <option key={s.id} value={s.id} data-added={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : (
              <Field label="Site">{({ id: fieldId }) => <Input id={fieldId} value={siteNames[isEdit ? original.siteId : user?.siteId] ?? 'Your site'} disabled />}</Field>
            )}
            <Field label="Joining date" required error={errors.joiningDate}>
              {({ id: fieldId, invalid, describedBy }) => (
                <Input id={fieldId} type="date" max={todayDateOnly()} invalid={invalid} describedBy={describedBy} value={form.joiningDate} onChange={update('joiningDate')} />
              )}
            </Field>
          </div>
          <Field label="Address">
            {({ id: fieldId }) => <textarea id={fieldId} rows={2} maxLength={500} value={form.address} onChange={update('address')} className={textareaClasses} />}
          </Field>

          <SectionTitle>Driving licence</SectionTitle>
          <div className="grid gap-x-4 sm:grid-cols-3">
            {text('licenceNumber', 'Licence number', { input: { maxLength: 50, autoCapitalize: 'characters', className: 'uppercase' } })}
            {text('licenceType', 'Licence type', { hint: 'e.g. LMV, HMV, HGMV', input: { maxLength: 100 } })}
            <Field label="Valid till" error={errors.licenceExpiry}>
              {({ id: fieldId, invalid, describedBy }) => (
                <Input id={fieldId} type="date" invalid={invalid} describedBy={describedBy} value={form.licenceExpiry} onChange={update('licenceExpiry')} />
              )}
            </Field>
          </div>

          <SectionTitle>Salary</SectionTitle>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {isEdit && !seesSalary ? (
              // Only the Admin or a Site Manager may change how a driver is paid.
              <div className="mb-3">
                <p className="text-sm font-semibold text-steel-700">Salary type</p>
                <p className="mt-1.5 text-sm text-steel-900">{SALARY_TYPES.find((t) => t.value === form.salaryType)?.label ?? form.salaryType}</p>
              </div>
            ) : (
              <Field
                label="Salary type"
                required
                hint={form.salaryType === 'monthly' ? 'Paid for present, half day, leave, week off and holiday days; absent days are cut.' : 'Paid only for the days worked.'}
              >
                {({ id: fieldId, describedBy }) => (
                  <Select id={fieldId} describedBy={describedBy} value={form.salaryType} onChange={update('salaryType')}>
                    {SALARY_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {seesSalary ? (
              text('salaryRate', form.salaryType === 'daily' ? 'Daily wage (₹)' : 'Monthly salary (₹)', {
                hint: 'Leave empty if not decided yet.',
                input: { type: 'number', inputMode: 'decimal', min: 0, step: 'any' },
              })
            ) : (
              <p className="mb-3 self-end text-sm text-steel-500">The salary amount is set by the Admin or Site Manager.</p>
            )}
          </div>

          <Field label="Notes" error={errors.notes}>
            {({ id: fieldId, invalid, describedBy }) => (
              <textarea id={fieldId} rows={2} maxLength={1000} aria-invalid={invalid || undefined} aria-describedby={describedBy} value={form.notes} onChange={update('notes')} className={textareaClasses} />
            )}
          </Field>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {isEdit ? 'Save changes' : 'Add driver'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
