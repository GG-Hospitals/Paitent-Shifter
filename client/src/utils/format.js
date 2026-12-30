// Dates are shown on the hospital's clock, whatever the viewer's own time zone is.
let offsetMinutes = 330;
export const setUnitOffset = (minutes) => { offsetMinutes = minutes; };

const shifted = (value) => new Date(new Date(value).getTime() + offsetMinutes * 60_000);
const formatter = (options) => {
  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
  return (value) => (value ? format.format(shifted(value)) : '–');
};
export const formatTime = formatter({ hour: '2-digit', minute: '2-digit', hour12: false });
export const formatDate = formatter({ day: 'numeric', month: 'short', year: 'numeric' });
export const formatDateTime = formatter({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
/** For plain "YYYY-MM-DD" dates, which have no time zone. */
export const formatDay = (date, options = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export const today = () => shifted(Date.now()).toISOString().slice(0, 10);
export const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** "2026-01-31T09:30" typed on the hospital's clock, to an ISO moment. */
export const inputToIso = (local) => (local ? new Date(Date.parse(`${local.length === 10 ? `${local}T00:00` : local}:00Z`) - offsetMinutes * 60_000).toISOString() : '');
export const isoToInput = (value) => (value ? shifted(value).toISOString().slice(0, 16) : '');

const pad = (n) => String(n).padStart(2, '0');
/** 3725 -> "1h 02m", 65 -> "1m 05s" */
export const formatDuration = (seconds) => {
  if (seconds === null || seconds === undefined) return '–';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${pad(s % 60)}s`;
  return `${Math.floor(s / 3600)}h ${pad(Math.floor((s % 3600) / 60))}m`;
};
export const hourLabel = (hour) => `${pad(hour)}:00`;
export const titleCase = (text) => (text ? text.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) : '–');
