import { query } from '../config/database.js';
import { STAGES } from '../constants/trips.js';
import { tripsBetween } from '../models/tripModel.js';
import { env } from '../config/env.js';
import { MINUTE, secondsBetween } from '../utils/time.js';
import { equipmentUtilisation } from './dashboardService.js';
import { performanceRows, summarise } from './metricsService.js';
import { getSla } from './settingsService.js';

const local = (date) => (date ? new Date(date.getTime() + env.unitOffsetMinutes * MINUTE).toISOString().slice(0, 19).replace('T', ' ') : '');
const clock = (s) => (s === null || s === undefined ? '' : [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':'));
const cols = (map) => Object.entries(map).map(([key, label]) => ({ key, label }));
const crewNames = (t) => t.transporters.map((c) => c.name).join('; ');

const tripColumns = (category) => ({
  id: 'Trip number', ...(category === 'patient' ? { patient_type: 'Type', patient_name: 'Patient', uhid: 'UHID' } : { task: 'Task' }),
  origin: 'Pickup', destination: 'Destination', equipment: 'Equipment', crew: 'Transporters', status: 'Status', booked_by_name: 'Booked by',
});
const tripRow = (t) => ({ ...t, crew: crewNames(t), ...Object.fromEntries(STAGES.map((s) => [s.column, local(t[s.column])])) });

const performanceOf = (category) => async (range) => ({
  columns: cols({ label: 'Stage', eta: 'ETA (min)', count: 'Trips', min: 'Minimum', max: 'Maximum', avg: 'Average', within: 'Within ETA', between: 'ETA to timeout', beyond: 'After timeout' }),
  rows: performanceRows(await tripsBetween({ category, ...range }), await getSla(category)).map((r) => ({ ...r, min: clock(r.min), max: clock(r.max), avg: clock(r.avg) })),
});
const bookingsOf = (category) => async (range) => ({
  columns: cols({ ...tripColumns(category), booked_at: 'Booked at', notes: 'Notes' }), rows: (await tripsBetween({ category, ...range })).map(tripRow),
});
const journeyOf = (category) => async (range) => ({
  columns: cols({ ...tripColumns(category), ...Object.fromEntries(STAGES.map((s) => [s.column, s.label])), total: 'Booked to complete' }),
  rows: (await tripsBetween({ category, ...range })).map((t) => ({ ...tripRow(t), total: clock(secondsBetween(t.booked_at, t.completed_at)) })),
});
const cancellationsOf = (category) => async (range) => ({
  columns: cols({ ...tripColumns(category), booked: 'Booked at', closed: 'Cancelled at', reason: 'Reason', closed_by: 'Cancelled by' }),
  rows: (await tripsBetween({ category, ...range })).filter((t) => t.status === 'cancelled').map((t) => ({ ...tripRow(t), booked: local(t.booked_at), closed: local(t.closed_at) })),
});

async function transporterPerformance(range) {
  const people = new Map();
  for (const trip of await tripsBetween(range)) for (const c of trip.transporters) people.set(c.id, [...(people.get(c.id) ?? []), { trip, name: c.name }]);
  return {
    columns: cols({ name: 'Transporter', trips: 'Trips', completed: 'Completed', accept: 'Average acceptance', attend: 'Average time to attend', complete: 'Average time to complete' }),
    rows: [...people.values()].map((list) => {
      const avg = (from, to) => clock(summarise(list.map(({ trip }) => secondsBetween(trip[from], trip[to]))).avg);
      return { name: list[0].name, trips: list.length, completed: list.filter(({ trip }) => trip.status === 'completed').length, accept: avg('assigned_at', 'accepted_at'), attend: avg('queued_at', 'pickup_at'), complete: avg('queued_at', 'completed_at') };
    }).sort((a, b) => b.trips - a.trips),
  };
}

const table = (columns, sql, map = (r) => r) => async ({ from, to }) => ({ columns: cols(columns), rows: (await query(sql, sql.includes('?') ? [from, to] : [])).map(map) });

// Reports in the order the screen shows them. `needs` lists extra privileges beyond reports:view.
export const REPORTS = [
  { key: 'performance-patient', group: 'Performance', title: 'Patient trips', run: performanceOf('patient') },
  { key: 'performance-generic', group: 'Performance', title: 'Generic trips', run: performanceOf('generic') },
  { key: 'performance-transporters', group: 'Performance', title: 'Transporters', run: transporterPerformance },
  { key: 'crew-shifts', group: 'Transporters', title: 'Shifts', run: table({ name: 'Transporter', code: 'Code', login: 'Login', logout: 'Logout', hours: 'Hours' },
    'SELECT t.name, t.code, d.login_at, d.logout_at FROM duty_sessions d JOIN transporters t ON t.id = d.transporter_id WHERE d.login_at >= ? AND d.login_at < ? ORDER BY d.login_at',
    (r) => ({ ...r, login: local(r.login_at), logout: local(r.logout_at), hours: clock(secondsBetween(r.login_at, r.logout_at)) })) },
  { key: 'crew-breaks', group: 'Transporters', title: 'Breaks', run: table({ name: 'Transporter', status: 'Status', started: 'Started', ended: 'Ended', duration: 'Duration' },
    'SELECT t.name, b.status, b.started_at, b.ended_at FROM breaks b JOIN transporters t ON t.id = b.transporter_id WHERE b.requested_at >= ? AND b.requested_at < ? ORDER BY b.requested_at',
    (r) => ({ ...r, started: local(r.started_at), ended: local(r.ended_at), duration: clock(secondsBetween(r.started_at, r.ended_at)) })) },
  { key: 'bookings-patient', group: 'Bookings', title: 'Patient transport', needs: 'patient_trips:view', run: bookingsOf('patient') },
  { key: 'bookings-generic', group: 'Bookings', title: 'Generic transport', needs: 'generic_trips:view', run: bookingsOf('generic') },
  { key: 'journey-patient', group: 'Bookings', title: 'Patient booking to complete', needs: 'patient_trips:view', run: journeyOf('patient') },
  { key: 'journey-generic', group: 'Bookings', title: 'Generic booking to complete', needs: 'generic_trips:view', run: journeyOf('generic') },
  { key: 'cancellations-patient', group: 'Cancellations', title: 'Patient trips', needs: 'patient_trips:view', run: cancellationsOf('patient') },
  { key: 'cancellations-generic', group: 'Cancellations', title: 'Generic trips', needs: 'generic_trips:view', run: cancellationsOf('generic') },
  { key: 'equipment-utilisation', group: 'Equipment', title: 'Utilization', run: async (range) => ({ columns: cols({ name: 'Equipment', trips: 'Trips', hours: 'Hours in use' }), rows: await equipmentUtilisation(range) }) },
  { key: 'list-users', group: 'Lists', title: 'Users', needs: 'users:view', noDates: true, run: table({ name: 'Name', email: 'Email', role: 'Role', department: 'Department', active: 'Active' },
    'SELECT u.name, u.email, r.name AS role, d.name AS department, IF(u.active, "Yes", "No") AS active FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN departments d ON d.id = u.department_id ORDER BY u.name') },
  { key: 'cleaning-checklists', group: 'Housekeeping', title: 'Cleaning checklists', needs: 'cleaning:view', run: async ({ from, to }) => ({
    columns: cols({ room: 'Room', place: 'Location', cleaner: 'Cleaner', scanned: 'Scanned at', submitted: 'Submitted at', result: 'Items done', item: 'Checklist item', done: 'Done', remarks: 'Remarks', notes: 'Notes' }),
    rows: (await query(`SELECT a.name AS room, CONCAT(b.name, ', ', f.name) AS place, u.name AS cleaner, c.scanned_at, c.submitted_at, c.notes, i.label AS item, i.done, i.remarks,
        (SELECT CONCAT(SUM(x.done), ' of ', COUNT(*)) FROM cleaning_check_items x WHERE x.check_id = c.id) AS result
      FROM cleaning_checks c JOIN areas a ON a.id = c.area_id JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id JOIN users u ON u.id = c.user_id
      JOIN cleaning_check_items i ON i.check_id = c.id WHERE c.submitted_at >= ? AND c.submitted_at < ? ORDER BY c.submitted_at DESC, i.id`, [from, to]))
      .map((r) => ({ ...r, scanned: local(r.scanned_at), submitted: local(r.submitted_at), done: r.done ? 'Yes' : 'No' })),
  }) },
  { key: 'list-transporters', group: 'Lists', title: 'Transporters', needs: 'transporters:view', noDates: true, run: table({ code: 'Code', name: 'Name', gender: 'Gender', home: 'Home location', active: 'Active' },
    'SELECT t.code, t.name, t.gender, a.name AS home, IF(t.active, "Yes", "No") AS active FROM transporters t JOIN areas a ON a.id = t.home_area_id ORDER BY t.name') },
  { key: 'list-equipment', group: 'Lists', title: 'Equipment', needs: 'equipment:view', noDates: true, run: table({ code: 'Code', type: 'Type', area: 'Area', state: 'Condition' },
    'SELECT e.code, y.name AS type, a.name AS area, e.`condition` AS state FROM equipment e JOIN equipment_types y ON y.id = e.type_id LEFT JOIN areas a ON a.id = e.area_id ORDER BY e.code') },
];
