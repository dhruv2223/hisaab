// en-CA formats dates as YYYY-MM-DD, the value an <input type="date"> uses.
const isoDate = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });
const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const monthName = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });
const monthAndYear = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Today in the user's time zone, as YYYY-MM-DD. */
export const todayInput = () => isoDate.format(new Date());

/** A stored date (ISO string) as the YYYY-MM-DD the user picked. */
export const toDateInput = (iso) => isoDate.format(new Date(iso));

/** "18 Dec 2026" */
export const formatDate = (iso) => shortDate.format(new Date(iso));

const monthDate = (yearMonth) => {
  const [year, month] = yearMonth.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 15));
};

/** "2026-12" -> "Dec" */
export const formatMonthShort = (yearMonth) => monthName.format(monthDate(yearMonth));

/** "2026-12" -> "December 2026" */
export const formatMonthLong = (yearMonth) => monthAndYear.format(monthDate(yearMonth));

/** The user's IANA time zone, e.g. "Asia/Kolkata", for month totals. */
export const userTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
