import { formatCurrency, formatDateOnly, todayDateOnly } from './fuel';

export { formatCurrency, formatDateOnly, formatNumber, todayDateOnly, assetDisplayName, machineryLabel } from './fuel';

export const SALARY_TYPES = [
  { value: 'monthly', label: 'Monthly salary', short: 'Monthly' },
  { value: 'daily', label: 'Daily wage', short: 'Daily' },
];

export function salaryTypeLabel(type, { short = false } = {}) {
  const found = SALARY_TYPES.find((t) => t.value === type);
  return found ? (short ? found.short : found.label) : type;
}

export function rateLabel(type) {
  return type === 'daily' ? 'per day' : 'per month';
}

// Attendance: what each mark means and how it shows. `code` is the short mark in the monthly register. Leave, week off
// and holiday are paid for a monthly driver and unpaid for a daily-wage driver.
export const ATTENDANCE = [
  { value: 'present', label: 'Present', code: 'P', tone: 'success', cell: 'bg-success-50 text-success-600', marker: 'bg-success-600' },
  { value: 'half_day', label: 'Half day', code: 'H', tone: 'warning', cell: 'bg-warning-50 text-warning-600', marker: 'bg-warning-600' },
  { value: 'leave', label: 'Leave', code: 'L', tone: 'brand', cell: 'bg-brand-50 text-brand-700', marker: 'bg-brand-600' },
  { value: 'week_off', label: 'Week off', code: 'WO', tone: 'neutral', cell: 'bg-steel-100 text-steel-600', marker: 'bg-steel-500' },
  { value: 'holiday', label: 'Holiday', code: 'HO', tone: 'brand', cell: 'bg-brand-100 text-brand-900', marker: 'bg-brand-900' },
  { value: 'absent', label: 'Absent', code: 'A', tone: 'danger', cell: 'bg-danger-50 text-danger-600', marker: 'bg-danger-600' },
];

// One line of day counts, e.g. "P 20 · H 2 · L 1 · WO 4 · A 3". Week off and holiday show only when there are any.
export function attendanceLine(c) {
  return ATTENDANCE.filter((a) => !['week_off', 'holiday'].includes(a.value) || Number(c[a.value] ?? 0) > 0)
    .map((a) => `${a.code} ${Number(c[a.value] ?? 0)}`)
    .join(' · ');
}

export const ATTENDANCE_BY_VALUE = Object.fromEntries(ATTENDANCE.map((a) => [a.value, a]));

export const PAYMENT_MODES = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank', label: 'Bank transfer' },
  { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
];

export function paymentModeLabel(mode) {
  return PAYMENT_MODES.find((m) => m.value === mode)?.label ?? mode;
}

// How an advance is recovered: all from the next salary, or a fixed EMI every month until it is recovered.
export const REPAYMENTS = [
  { value: 'one_time', label: 'One time — from the next salary' },
  { value: 'emi', label: 'Monthly EMI' },
];
export const MAX_EMI_MONTHS = 60;

// The same as the server: whole rupees, rounded up, so the advance is recovered in the months chosen (the last EMI is
// smaller); rounded up to the paisa instead when whole rupees would finish a month early.
export function emiAmountFor(amount, months) {
  const a = Number(amount);
  const m = Number(months);
  if (!(a > 0) || !Number.isInteger(m) || m < 2 || a < m) return null;
  const rupees = Math.ceil(a / m);
  if (rupees * (m - 1) < a) return rupees;
  return Math.ceil(Math.round(((a * 100) / m) * 100) / 100) / 100;
}

// The month of the last EMI if every salary can take a full EMI.
export function lastEmiMonth(amount, emiAmount, startMonth) {
  if (!emiAmount || !startMonth) return null;
  return addMonths(startMonth, Math.ceil(Number(amount) / emiAmount) - 1);
}

export function repaymentLabel(advance) {
  if (advance.repayment !== 'emi') return 'One time';
  return `EMI ${formatCurrency(advance.emiAmount)} × ${advance.emiMonths} months`;
}

// Licence expiry shown as a status: expired, expiring within 30 days, or fine.
export const LICENCE_WARNING_DAYS = 30;

function daysUntil(dateOnly) {
  const [y, m, d] = dateOnly.split('-').map(Number);
  const [ty, tm, td] = todayDateOnly().split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function licenceStatus(expiry) {
  if (!expiry) return null;
  const days = daysUntil(expiry);
  if (days < 0) return { tone: 'danger', label: 'Expired', detail: `Expired ${formatDateOnly(expiry)}` };
  if (days <= LICENCE_WARNING_DAYS) {
    return { tone: 'warning', label: days === 0 ? 'Expires today' : `Expires in ${days} day${days === 1 ? '' : 's'}`, detail: formatDateOnly(expiry) };
  }
  return { tone: 'success', label: 'Valid', detail: formatDateOnly(expiry) };
}

// Months as 'YYYY-MM'.
export function currentMonth() {
  return todayDateOnly().slice(0, 7);
}

export function addMonths(key, count) {
  const [y, m] = key.split('-').map(Number);
  const date = new Date(y, m - 1 + count, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonth(key) {
  if (!key) return '—';
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

// The current month and the ones before it, newest first, for a month picker.
export function recentMonths(count = 24) {
  const now = currentMonth();
  return Array.from({ length: count }, (_, i) => addMonths(now, -i));
}

export function formatDays(value) {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function assetTypeLabel(type) {
  return type === 'MACHINERY' ? 'Machine' : 'Vehicle';
}

export function assetPath(assetType, assetId) {
  return assetType === 'MACHINERY' ? `/machinery/${assetId}` : `/vehicles/${assetId}`;
}
