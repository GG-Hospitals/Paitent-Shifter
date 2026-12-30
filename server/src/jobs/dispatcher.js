// Background work: resume postponed trips, run schedules, assign trips, raise delay alerts.
import { query } from '../config/database.js';
import { env } from '../config/env.js';
import { ACTIVE, CATEGORIES } from '../constants/trips.js';
import { listCrew } from '../models/crewModel.js';
import { currentStage, delayLevel } from '../services/metricsService.js';
import { getSettings, getSla } from '../services/settingsService.js';
import { assignTrip, bookTrip, resumeDueTrips } from '../services/tripService.js';
import { DAY, MINUTE, dayRange, unitDate, unitMoment, unitWeekday } from '../utils/time.js';

const SCHEDULE_GRACE = 30 * MINUTE;

async function runSchedules(now) {
  const today = unitDate(now);
  const due = await query('SELECT * FROM schedules WHERE enabled AND FIND_IN_SET(?, days) AND (last_run_date IS NULL OR last_run_date < ?)', [String(unitWeekday(now)), today]);
  for (const schedule of due) {
    const runAt = unitMoment(today, schedule.run_time);
    if (now < runAt || now - runAt > SCHEDULE_GRACE) continue;
    // Claim the run first, so two API processes never both book it.
    const { affectedRows } = await query('UPDATE schedules SET last_run_date = ? WHERE id = ? AND (last_run_date IS NULL OR last_run_date < ?)', [today, schedule.id, today]);
    if (affectedRows) await bookTrip('generic', { ...schedule, equipment_type_id: null, notes: `Scheduled: ${schedule.name}` }, null);
  }
}

/** Highest first: category weight and task weightage raise priority, and waiting longer always helps. */
export const tripScore = (trip, allotment, now) =>
  ((now - trip.queued_at) / MINUTE + 1) * allotment[trip.category] * (trip.weightage ?? 1) * (trip.emergency_reason_id || trip.priority === 'high' ? allotment.emergency : 1);

async function autoAssign(now, { allotment, automation }) {
  if (!automation.autoAssign) return;
  const waiting = await query(
    `SELECT t.*, g.priority, g.weightage, f.building_id FROM trips t LEFT JOIN generic_tasks g ON g.id = t.generic_task_id
     JOIN areas a ON a.id = t.origin_area_id JOIN floors f ON f.id = a.floor_id
     WHERE t.status = 'booked' AND t.queued_at <= ? AND (g.id IS NULL OR g.auto_assign)`, [now]);
  if (!waiting.length) return;
  waiting.sort((a, b) => tripScore(b, allotment, now) - tripScore(a, allotment, now));
  let free = (await listCrew({ onDuty: true })).filter((c) => c.state === 'available');
  const { from } = dayRange(unitDate(now));
  const load = new Map((await query('SELECT tt.transporter_id AS id, COUNT(*) AS trips FROM trip_transporters tt JOIN trips t ON t.id = tt.trip_id WHERE t.booked_at >= ? GROUP BY tt.transporter_id', [from])).map((r) => [r.id, r.trips]));
  for (const trip of waiting) {
    const chosen = free
      .filter((c) => c[`handles_${trip.category}`])
      .sort((a, b) => (b.building_id === trip.building_id) - (a.building_id === trip.building_id) || (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))
      .slice(0, trip.transporters_needed);
    if (chosen.length < trip.transporters_needed) continue;
    try {
      await assignTrip(trip.id, chosen.map((c) => c.id));
      free = free.filter((c) => !chosen.includes(c));
    } catch (error) {
      if (error.status !== 409) throw error; // 409: someone at a desk got there first
    }
  }
}

async function raiseDelays(now) {
  const trips = await query("SELECT * FROM trips WHERE status IN (?) AND queued_at <= ? AND booked_at >= ?", [['booked', ...ACTIVE], now, new Date(now - 2 * DAY)]);
  const sla = Object.fromEntries(await Promise.all(CATEGORIES.map(async (c) => [c, await getSla(c)])));
  const alerts = [];
  for (const trip of trips) {
    const running = currentStage(trip, now);
    const level = running && delayLevel(running.seconds, sla[trip.category][running.stage.key]);
    if (level !== null) alerts.push([trip.id, running.stage.key, level, running.stage.delay, now]);
  }
  if (alerts.length) await query('INSERT IGNORE INTO notifications (trip_id, stage, level, message, created_at) VALUES ?', [alerts]);
}

export async function tick(now = new Date()) {
  const settings = await getSettings();
  await resumeDueTrips(now, settings.automation.appointmentWindowMinutes);
  await runSchedules(now);
  await autoAssign(new Date(), settings);
  await raiseDelays(new Date());
}

export function startDispatcher() {
  let stopped = false;
  let timer;
  const loop = async () => {
    try {
      await tick();
    } catch (error) {
      console.error('Background job failed:', error.message);
    }
    if (!stopped) timer = setTimeout(loop, env.jobIntervalSeconds * 1000);
  };
  loop();
  return () => { stopped = true; clearTimeout(timer); };
}
