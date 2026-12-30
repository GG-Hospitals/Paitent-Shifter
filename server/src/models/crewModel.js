import { query } from '../config/database.js';
import { ACTIVE } from '../constants/trips.js';

/**
 * Transporters with their live state: off_duty, on_break, on_trip or available.
 * Filters: onDuty, homeAreaId, category, ids, search.
 */
export async function listCrew({ onDuty, homeAreaId, category, ids, search } = {}, conn) {
  const where = ['t.active'];
  const params = [ACTIVE];
  if (onDuty) where.push('d.id IS NOT NULL');
  if (homeAreaId) { where.push('t.home_area_id = ?'); params.push(homeAreaId); }
  if (category) where.push(category === 'patient' ? 't.handles_patient' : 't.handles_generic');
  if (ids) { where.push('t.id IN (?)'); params.push(ids.length ? ids : [0]); }
  if (search) { where.push('(t.name LIKE ? OR t.code LIKE ?)'); params.push(`%${search}%`, `%${search}%`); }
  const rows = await query(
    `SELECT t.id, t.code, t.name, t.gender, t.mobile, t.handles_patient, t.handles_generic, t.home_area_id, h.name AS home,
       CONCAT(b.name, ', ', f.name) AS home_place, f.building_id, d.id AS duty_id, d.login_at, k.id AS break_id, k.started_at AS break_started_at,
       x.trip_id
     FROM transporters t
     JOIN areas h ON h.id = t.home_area_id JOIN floors f ON f.id = h.floor_id JOIN buildings b ON b.id = f.building_id
     LEFT JOIN (SELECT transporter_id, MAX(id) AS id, MAX(login_at) AS login_at FROM duty_sessions WHERE logout_at IS NULL GROUP BY transporter_id) d ON d.transporter_id = t.id
     LEFT JOIN (SELECT transporter_id, MAX(id) AS id, MAX(started_at) AS started_at FROM breaks WHERE status = 'active' GROUP BY transporter_id) k ON k.transporter_id = t.id
     LEFT JOIN (SELECT tt.transporter_id, MAX(tr.id) AS trip_id FROM trips tr JOIN trip_transporters tt ON tt.trip_id = tr.id WHERE tr.status IN (?) GROUP BY tt.transporter_id) x ON x.transporter_id = t.id
     WHERE ${where.join(' AND ')} ORDER BY t.name`, params, conn);
  return rows.map((r) => ({
    ...r,
    handles_patient: Boolean(r.handles_patient),
    handles_generic: Boolean(r.handles_generic),
    state: !r.duty_id ? 'off_duty' : r.trip_id ? 'on_trip' : r.break_id ? 'on_break' : 'available',
  }));
}

export const countStates = (crew) => {
  const counts = { total: 0, available: 0, on_trip: 0, on_break: 0, off_duty: 0 };
  for (const { state } of crew) {
    counts[state] += 1;
    if (state !== 'off_duty') counts.total += 1;
  }
  return counts;
};
