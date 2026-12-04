// Display helpers for large amounts (₹ crores), so a long number never overflows a card or overlaps its neighbour.

const ZERO_WIDTH_SPACE = '​';

// Lets a formatted number wrap only after a digit-group comma ("₹9,99,99,|99,999.99") when its card is too narrow,
// instead of spilling out of the card. Other values (JSX, numbers, '—') are returned unchanged.
export function breakable(value) {
  return typeof value === 'string' ? value.replace(/,/g, `,${ZERO_WIDTH_SPACE}`) : value;
}

const oneDecimal = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

// Short rupee label for tight spaces such as chart bars: ₹950, ₹12.5K, ₹45.6L, ₹12.3Cr, ₹1,250Cr.
// Intl's compact notation turns ₹1,000 crore into "₹1KCr"; this keeps counting in crores.
export function formatRupeesShort(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const scaled = (divisor, suffix) => {
    const n = abs / divisor;
    return `${sign}₹${(n >= 100 ? whole : oneDecimal).format(n)}${suffix}`;
  };
  if (abs >= 1e7) return scaled(1e7, 'Cr');
  if (abs >= 1e5) return scaled(1e5, 'L');
  if (abs >= 1e3) return scaled(1e3, 'K');
  return `${sign}₹${whole.format(abs)}`;
}
