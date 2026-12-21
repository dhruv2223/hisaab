// Money is integer paise everywhere (1 rupee = 100 paise). Rupees only appear
// as text: formatted for display, or typed by the user and parsed straight back
// to paise without ever going through a floating-point multiply.

export const MAX_AMOUNT_PAISE = 1_000_000_000; // the server's limit: ₹1,00,00,000

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 123456 -> "₹1,234.56" (Indian digit grouping: ₹1,00,000.00). */
export function formatPaise(paise) {
  return rupees.format(paise / 100);
}

// Short forms in the Indian system: thousand (k), lakh (L), crore (Cr).
// Intl's compact en-IN output uses "T" for thousand, which reads as trillion.
const COMPACT_UNITS = [
  [10_000_000, 'Cr'],
  [100_000, 'L'],
  [1_000, 'k'],
];

/** 1250000 paise (₹12,500) -> "₹12.5k"; ₹2,50,000 -> "₹2.5L". For chart axes and labels. */
export function formatPaiseCompact(paise) {
  const rupeesValue = paise / 100;
  for (const [size, suffix] of COMPACT_UNITS) {
    if (Math.abs(Math.round(rupeesValue)) >= size) return `₹${Math.round((rupeesValue / size) * 10) / 10}${suffix}`;
  }
  return `₹${Math.round(rupeesValue)}`;
}

/**
 * Parses what a user typed as rupees into paise: "1,234.5" -> 123450.
 * Accepts an optional ₹, spaces and commas, and at most 2 decimal places.
 * Returns null for anything else (letters, negative, 3 decimals, empty).
 */
export function parseRupees(text) {
  const cleaned = String(text ?? '').replace(/[₹,\s]/g, '');
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const [, whole, fraction = ''] = match;
  if (whole.length > 9) return null; // far beyond the limit; keeps the integer exact
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** 123450 -> "1234.50", the form an amount input is filled with when editing. */
export function paiseToInput(paise) {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

/**
 * The equal split the server will make: everyone gets floor(amount / n) and the
 * leftover paise go one each to the first people. Used only for the preview;
 * the server computes the stored split.
 */
export function previewEqualShares(amountPaise, count) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || count <= 0) return [];
  const base = Math.floor(amountPaise / count);
  const leftover = amountPaise % count;
  return Array.from({ length: count }, (_, i) => (i < leftover ? base + 1 : base));
}

/**
 * Parses a typed percent ("33.33") into basis points (3333), or null. At most
 * 2 decimal places, 0 to 100: the server's rule.
 */
export function parsePercent(text) {
  const cleaned = String(text ?? '').trim();
  const match = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const basisPoints = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return basisPoints <= 10_000 ? basisPoints : null;
}
