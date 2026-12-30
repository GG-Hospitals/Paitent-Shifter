import { query } from '../config/database.js';
import { ACTIVE } from '../constants/trips.js';
import { countStates, listCrew } from '../models/crewModel.js';
import { listTrips, tripsBetween } from '../models/tripModel.js';
import { DAY, MINUTE, dayRange, secondsBetween, unitDate, unitHour } from '../utils/time.js';
import { performanceRows, summarise } from './metricsService.js';
import { getSla } from './settingsService.js';

const QUARTER = 15 * MINUTE;

export async function live(category) {
  const range = dayRange();
  const [crew, { counts }, trips, alerts] = await Promise.all([
    listCrew({ onDuty: true, category }),
    listTrips({ category, ...range }, { size: 1 }),
    tripsBetween({ category, ...range }),
    query(`SELECT n.id, n.trip_id, n.level, n.message, n.created_at FROM notifications n JOIN trips t ON t.id = n.trip_id
      WHERE t.category = ? AND n.created_at >= ? AND n.acknowledged_at IS NULL ORDER BY n.created_at DESC LIMIT 30`, [category, range.from]),
  ]);
  const average = (from, to) => summarise(trips.map((t) => secondsBetween(t[from], t[to]))).avg;
  return {
    crew: countStates(crew), counts, alerts,
    averages: { assignment: average('queued_at', 'assigned_at'), acceptance: average('assigned_at', 'accepted_at'), transport: average('started_at', 'arrived_at'), endToEnd: average('queued_at', 'completed_at') },
  };
}

/** Bookings per 15 minutes through one day, split by type, with running totals. */
export async function bookings(date = unitDate(), category) {
  const { from, to } = dayRange(date);
  const rows = await query(
    `SELECT FLOOR(TIMESTAMPDIFF(MINUTE, ?, booked_at) / 15) AS slot, category, patient_type, COUNT(*) AS trips
     FROM trips WHERE booked_at >= ? AND booked_at < ? ${category ? 'AND category = ?' : ''} GROUP BY slot, category, patient_type`,
    category ? [from, from, to, category] : [from, from, to]);
  const now = new Date();
  const total = { ip: 0, op: 0, generic: 0 };
  return Array.from({ length: DAY / QUARTER }, (_, slot) => {
    const at = new Date(from.getTime() + slot * QUARTER);
    const point = { at, ip: 0, op: 0, generic: 0 };
    for (const r of rows) if (r.slot === slot) point[r.category === 'generic' ? 'generic' : r.patient_type === 'OP' ? 'op' : 'ip'] += r.trips;
    for (const key of Object.keys(total)) total[key] += point[key];
    // Nothing is plotted for the part of today that has not happened yet.
    const past = at <= now;
    return { ...point, totalIp: past ? total.ip : null, totalOp: past ? total.op : null, totalGeneric: past ? total.generic : null, total: past ? total.ip + total.op + total.generic : null };
  });
}

export async function status(category) {
  const range = dayRange();
  const [crew, { counts }, demand, assigned] = await Promise.all([
    listCrew({ category }),
    listTrips({ category, ...range }, { size: 1 }),
    query(`SELECT a.id FROM areas a WHERE a.is_pool ORDER BY a.name`),
    query(`SELECT COUNT(*) AS n FROM trips WHERE booked_at >= ? AND status = 'assigned' ${category ? 'AND category = ?' : ''}`, category ? [range.from, category] : [range.from]),
  ]);
  const pools = await query('SELECT id, name, min_available FROM areas WHERE id IN (?) ORDER BY name', [demand.length ? demand.map((d) => d.id) : [0]]);
  return {
    transporters: countStates(crew), counts, awaitingAcceptance: assigned[0].n,
    pools: pools.map((p) => ({ id: p.id, name: p.name, min_available: p.min_available, ...countStates(crew.filter((c) => c.home_area_id === p.id)) })),
  };
}

async function hourlyAnalysis(trips, { from, to }) {
  const duty = await query('SELECT login_at, logout_at FROM duty_sessions WHERE login_at < ? AND (logout_at IS NULL OR logout_at > ?)', [to, from]);
  const end = Math.min(to, Date.now());
  const staffing = Array.from({ length: 24 }, () => []);
  for (let at = from.getTime(); at < end; at += QUARTER) staffing[unitHour(new Date(at))].push(duty.filter((d) => d.login_at <= at && (!d.logout_at || d.logout_at > at)).length);
  return staffing.map((counts, hour) => {
    const list = trips.filter((t) => unitHour(t.booked_at) === hour);
    return {
      hour, trips: list.length, minCrew: counts.length ? Math.min(...counts) : null, maxCrew: counts.length ? Math.max(...counts) : null,
      attend: summarise(list.map((t) => secondsBetween(t.queued_at, t.pickup_at))).avg, complete: summarise(list.map((t) => secondsBetween(t.queued_at, t.completed_at))).avg,
    };
  });
}

export async function performance({ category, patientType, transporterId, from, to }) {
  const [trips, sla] = await Promise.all([tripsBetween({ category, patientType, transporterId, from, to }), getSla(category)]);
  const cancelled = trips.filter((t) => t.status === 'cancelled');
  const reasons = Map.groupBy(cancelled, (t) => t.reason ?? 'No reason given');
  return {
    rows: performanceRows(trips, sla),
    bookings: { cancelled: cancelled.length, completed: trips.filter((t) => t.status === 'completed').length, inProgress: trips.filter((t) => ACTIVE.includes(t.status)).length },
    cancellations: [...reasons].map(([reason, list]) => ({ reason, count: list.length })).sort((a, b) => b.count - a.count),
    secondsLost: cancelled.reduce((sum, t) => sum + (secondsBetween(t.assigned_at, t.closed_at) ?? 0), 0),
    hourly: transporterId ? null : await hourlyAnalysis(trips, { from, to }),
  };
}

/** Crew and open trips every 15 minutes through a day, rebuilt from the recorded times. */
export async function availability(date = unitDate(), homeAreaId) {
  const { from, to } = dayRange(date);
  const home = homeAreaId ? 'AND t.home_area_id = ?' : '';
  const extra = homeAreaId ? [homeAreaId] : [];
  const [duty, breaks, busy, booked] = await Promise.all([
    query(`SELECT x.transporter_id AS id, x.login_at AS start, x.logout_at AS end FROM duty_sessions x JOIN transporters t ON t.id = x.transporter_id WHERE x.login_at < ? AND (x.logout_at IS NULL OR x.logout_at > ?) ${home}`, [to, from, ...extra]),
    query(`SELECT x.transporter_id AS id, x.started_at AS start, x.ended_at AS end FROM breaks x JOIN transporters t ON t.id = x.transporter_id WHERE x.started_at < ? AND (x.ended_at IS NULL OR x.ended_at > ?) ${home}`, [to, from, ...extra]),
    query(`SELECT x.transporter_id AS id, r.assigned_at AS start, COALESCE(r.completed_at, r.closed_at) AS end FROM trips r JOIN trip_transporters x ON x.trip_id = r.id JOIN transporters t ON t.id = x.transporter_id
      WHERE r.assigned_at < ? AND r.booked_at >= ? ${home}`, [to, new Date(from.getTime() - DAY), ...extra]),
    query('SELECT booked_at FROM trips WHERE booked_at >= ? AND booked_at < ?', [from, to]),
  ]);
  const now = Date.now();
  const at = (list, moment) => new Set(list.filter((x) => x.start <= moment && (!x.end || x.end > moment)).map((x) => x.id));
  const points = [];
  for (let moment = from.getTime(); moment < Math.min(to, now); moment += QUARTER) {
    const onDuty = at(duty, moment);
    const trip = at(busy, moment);
    const resting = at(breaks, moment);
    const onTrip = [...onDuty].filter((id) => trip.has(id)).length;
    const onBreak = [...onDuty].filter((id) => resting.has(id) && !trip.has(id)).length;
    points.push({ at: new Date(moment), total: onDuty.size, onTrip, onBreak, available: onDuty.size - onTrip - onBreak, booked: booked.filter((b) => b.booked_at <= moment).length });
  }
  return points;
}

export async function equipmentStatus() {
  const rows = await query(
    `SELECT y.id, y.name, (SELECT COUNT(*) FROM equipment e WHERE e.type_id = y.id AND e.\`condition\` = 'in_service') AS total,
      (SELECT COUNT(*) FROM trips t WHERE t.equipment_type_id = y.id AND t.status IN (?)) AS on_trip,
      (SELECT COUNT(*) FROM trips t WHERE t.equipment_type_id = y.id AND t.status = 'booked' AND t.queued_at <= ?) AS on_demand
     FROM equipment_types y ORDER BY y.name`, [ACTIVE.filter((s) => s !== 'assigned'), new Date()]);
  return rows.map((r) => {
    const free = Math.max(0, r.total - r.on_trip);
    return { ...r, available: Math.max(0, free - r.on_demand), shortage: Math.max(0, r.on_demand - free) };
  });
}

export const equipmentUtilisation = ({ from, to }) => query(
  `SELECT y.name, COUNT(t.id) AS trips, ROUND(COALESCE(SUM(TIMESTAMPDIFF(SECOND, COALESCE(t.equipment_at, t.accepted_at), t.completed_at)), 0) / 3600, 1) AS hours
   FROM equipment_types y LEFT JOIN trips t ON t.equipment_type_id = y.id AND t.status = 'completed' AND t.booked_at >= ? AND t.booked_at < ? GROUP BY y.id ORDER BY trips DESC, y.name`, [from, to]);

export async function desk({ areaId, category, patientType, from, to }) {
  const [asOrigin, asDestination] = await Promise.all([
    tripsBetween({ originAreaId: areaId, category, patientType, from, to }), tripsBetween({ destinationAreaId: areaId, category, patientType, from, to })]);
  const average = (list, key) => {
    const values = list.map((t) => t[key]).filter(Boolean);
    return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
  };
  return {
    ratings: { origin: average(asOrigin, 'rating_origin'), destination: average(asDestination, 'rating_destination') },
    trips: { booked: asOrigin.length, cancelled: asOrigin.filter((t) => t.status === 'cancelled').length, postponed: asOrigin.filter((t) => t.status === 'postponed').length },
    waiting: { origin: summarise(asOrigin.map((t) => secondsBetween(t.pickup_at, t.started_at))).avg, destination: summarise(asDestination.map((t) => secondsBetween(t.arrived_at, t.completed_at))).avg },
  };
}
