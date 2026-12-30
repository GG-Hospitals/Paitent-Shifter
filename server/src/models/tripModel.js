import { query, queryOne } from '../config/database.js';
import { STATUS_GROUPS } from '../constants/trips.js';

// Straight-line distance between the two rooms' saved GPS positions; used only when the route has no distance of its own.
const GPS_METRES = 'ROUND(2 * 6371000 * ASIN(SQRT(POW(SIN(RADIANS(ld.latitude - lo.latitude) / 2), 2) + COS(RADIANS(lo.latitude)) * COS(RADIANS(ld.latitude)) * POW(SIN(RADIANS(ld.longitude - lo.longitude) / 2), 2))))';
const SELECT = `SELECT t.*, o.name AS origin, CONCAT(ob.name, ', ', oflr.name) AS origin_place, d.name AS destination, CONCAT(db.name, ', ', dflr.name) AS destination_place,
    e.name AS equipment, g.name AS task, u.name AS booked_by_name, r.name AS reason, er.name AS emergency_reason,
    rt.minutes AS route_minutes, COALESCE(rt.distance_m, ${GPS_METRES}) AS route_distance_m, (rt.distance_m IS NULL AND ${GPS_METRES} IS NOT NULL) AS distance_estimated`;
const FROM = `FROM trips t
  JOIN areas o ON o.id = t.origin_area_id JOIN floors oflr ON oflr.id = o.floor_id JOIN buildings ob ON ob.id = oflr.building_id
  JOIN areas d ON d.id = t.destination_area_id JOIN floors dflr ON dflr.id = d.floor_id JOIN buildings db ON db.id = dflr.building_id
  LEFT JOIN equipment_types e ON e.id = t.equipment_type_id LEFT JOIN generic_tasks g ON g.id = t.generic_task_id
  LEFT JOIN users u ON u.id = t.booked_by LEFT JOIN reasons r ON r.id = t.reason_id LEFT JOIN reasons er ON er.id = t.emergency_reason_id
  LEFT JOIN transport_routes rt ON rt.origin_area_id = t.origin_area_id AND rt.destination_area_id = t.destination_area_id AND rt.enabled
  LEFT JOIN room_location lo ON lo.area_id = t.origin_area_id LEFT JOIN room_location ld ON ld.area_id = t.destination_area_id`;

function conditions(f) {
  const where = ['t.booked_at >= ?', 't.booked_at < ?'];
  const params = [f.from, f.to];
  const add = (sql, value) => { if (value) { where.push(sql); params.push(value); } };
  add('t.category = ?', f.category);
  add('t.patient_type = ?', f.patientType);
  add('t.origin_area_id = ?', f.originAreaId);
  add('t.destination_area_id = ?', f.destinationAreaId);
  add('t.equipment_type_id = ?', f.equipmentTypeId);
  add('t.generic_task_id = ?', f.taskId);
  add('EXISTS (SELECT 1 FROM trip_transporters x WHERE x.trip_id = t.id AND x.transporter_id = ?)', f.transporterId);
  if (f.search) {
    const number = Number.parseInt(f.search, 10);
    where.push('(t.id = ? OR t.patient_name LIKE ? OR t.uhid = ?)');
    params.push(Number.isNaN(number) ? 0 : number, `%${f.search}%`, f.search);
  }
  return { where, params };
}

async function withTransporters(trips, conn) {
  if (!trips.length) return trips;
  const crew = await query(
    `SELECT x.trip_id, t.id, t.name, t.mobile, t.gender FROM trip_transporters x JOIN transporters t ON t.id = x.transporter_id WHERE x.trip_id IN (?) ORDER BY t.name`,
    [trips.map((t) => t.id)], conn);
  const byTrip = Map.groupBy(crew, (c) => c.trip_id);
  return trips.map((trip) => ({ ...trip, transporters: (byTrip.get(trip.id) ?? []).map(({ trip_id: _, ...c }) => c) }));
}

export async function listTrips(filters, { group, page = 1, size = 20 } = {}) {
  const { where, params } = conditions(filters);
  const counted = await query(`SELECT t.status, COUNT(*) AS count FROM trips t WHERE ${where.join(' AND ')} GROUP BY t.status`, params);
  const counts = Object.fromEntries(Object.entries(STATUS_GROUPS).map(([key, statuses]) => [key, counted.filter((c) => statuses.includes(c.status)).reduce((n, c) => n + c.count, 0)]));
  counts.all = counted.reduce((n, c) => n + c.count, 0);
  if (group) { where.push('t.status IN (?)'); params.push(STATUS_GROUPS[group]); }
  const rows = await query(`${SELECT} ${FROM} WHERE ${where.join(' AND ')} ORDER BY t.booked_at DESC, t.id DESC LIMIT ? OFFSET ?`, [...params, size, (page - 1) * size]);
  return { rows: await withTransporters(rows), counts, total: group ? counts[group] : counts.all, page, size };
}

export async function getTrip(id, conn) {
  const trip = await queryOne(`${SELECT} ${FROM} WHERE t.id = ?`, [id], conn);
  return trip ? (await withTransporters([trip], conn))[0] : null;
}

/** Every trip in a period, with names, for reports and calculations. */
export async function tripsBetween(filters) {
  const { where, params } = conditions(filters);
  return withTransporters(await query(`${SELECT} ${FROM} WHERE ${where.join(' AND ')} ORDER BY t.booked_at`, params));
}
