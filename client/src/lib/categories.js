// The server's EXPENSE_CATEGORIES, with labels for the UI.
export const CATEGORIES = [
  { value: 'food', label: 'Food' },
  { value: 'groceries', label: 'Groceries' },
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'travel', label: 'Travel' },
  { value: 'entertainment', label: 'Entertainment' },
  { value: 'other', label: 'Other' },
];

const LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label]));

export const categoryLabel = (value) => LABELS[value] ?? value;
