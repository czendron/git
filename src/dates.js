// Calendar days in the café's time zone, as "YYYY-MM-DD".
export function dayKeys(timeZone) {
  const format = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (time = Date.now()) => format.format(time);
}

const toUtc = (day) => Date.parse(`${day}T00:00:00Z`);
const fromUtc = (time) => new Date(time).toISOString().slice(0, 10);

export const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && fromUtc(toUtc(value) || 0) === value;

export const addDays = (day, count) => fromUtc(toUtc(day) + count * 24 * 60 * 60 * 1000);

export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / (24 * 60 * 60 * 1000));

// Same day of a later month; 31 January + 1 month is the last day of February.
export function addMonths(day, count) {
  const [year, month, date] = day.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1 + count + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(year, month - 1 + count, Math.min(date, last)));
}
