import { env } from '../config/env.js';
import { badRequest } from './httpError.js';

export const MINUTE = 60_000;
export const DAY = 24 * 60 * MINUTE;
const shift = env.unitOffsetMinutes * MINUTE;

/** The hospital's calendar date ("YYYY-MM-DD") for a moment in time. */
export const unitDate = (date = new Date()) => new Date(date.getTime() + shift).toISOString().slice(0, 10);
/** Hour of day (0-23) on the hospital's clock. */
export const unitHour = (date) => new Date(date.getTime() + shift).getUTCHours();
/** Day of week (0 = Sunday) on the hospital's clock. */
export const unitWeekday = (date = new Date()) => new Date(date.getTime() + shift).getUTCDay();
/** The moment a hospital date (and optional HH:MM time) happens. */
export const unitMoment = (dateText, time = '00:00') => {
  const value = new Date(`${dateText}T${time.slice(0, 5)}:00${env.unitOffset}`);
  if (Number.isNaN(value.getTime())) throw badRequest('Invalid date');
  return value;
};
export const dayRange = (dateText = unitDate()) => {
  const from = unitMoment(dateText);
  return { from, to: new Date(from.getTime() + DAY) };
};
export const monthRange = (month = unitDate().slice(0, 7)) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw badRequest('Month must look like 2026-01');
  const [year, number] = month.split('-').map(Number);
  const next = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
  return { from: unitMoment(`${month}-01`), to: unitMoment(`${next}-01`) };
};
/** Reads ?from and ?to (ISO timestamps); defaults to today so far. */
export const readRange = ({ from, to } = {}, maxDays = 92) => {
  const range = { from: from ? new Date(from) : dayRange().from, to: to ? new Date(to) : new Date() };
  if (Number.isNaN(range.from.getTime()) || Number.isNaN(range.to.getTime())) throw badRequest('Invalid date range');
  if (range.to < range.from) throw badRequest('"To" must be after "From"');
  if (range.to - range.from > maxDays * DAY) throw badRequest(`Choose a range of ${maxDays} days or less`);
  return range;
};
export const secondsBetween = (start, end) => (start && end ? Math.max(0, Math.round((end - start) / 1000)) : null);
