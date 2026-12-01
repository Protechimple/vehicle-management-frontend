// The Dashboard's period: a start month and an end month ("YYYY-MM"), both included, up to a year at once.

export const MAX_MONTHS = 12;

const pad = (n) => String(n).padStart(2, '0');

export function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

export function addMonths(key, count) {
  const [year, month] = key.split('-').map(Number);
  const date = new Date(year, month - 1 + count, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

export function monthsBetween(from, to) {
  const months = [];
  for (let key = from; key <= to; key = addMonths(key, 1)) months.push(key);
  return months;
}

export function monthName(key, style = 'short') {
  const [year, month] = key.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  if (style === 'long') return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  if (style === 'month') return date.toLocaleDateString('en-IN', { month: 'long' });
  if (style === 'shortYear') return date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  return date.toLocaleDateString('en-US', { month: 'short' });
}

// "November 2026", "Jun – Nov 2026", "Dec 2025 – Feb 2026".
export function periodLabel({ from, to }) {
  if (from === to) return monthName(from, 'long');
  if (from.slice(0, 4) === to.slice(0, 4)) return `${monthName(from)} – ${monthName(to, 'shortYear')}`;
  return `${monthName(from, 'shortYear')} – ${monthName(to, 'shortYear')}`;
}

// Shorter, for card titles: a single month of this year is just its name ("September").
export function shortPeriodLabel(range) {
  if (range.from === range.to && range.from.slice(0, 4) === currentMonth().slice(0, 4)) return monthName(range.from, 'month');
  return periodLabel(range);
}

// The heading over "what happened" figures: "This month · November", or the period.
export function periodHeading(range) {
  const now = currentMonth();
  return range.from === now && range.to === now ? `This month · ${monthName(now, 'month')}` : periodLabel(range);
}

export const isSameRange = (a, b) => a.from === b.from && a.to === b.to;
