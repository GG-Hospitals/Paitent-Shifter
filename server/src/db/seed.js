// Fills an empty database with made-up sample data: two weeks of trips up to the current minute.
// Every name, number and place here is invented.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, query, queryOne } from '../config/database.js';
import { env } from '../config/env.js';
import { ALL_PRIVILEGES } from '../constants/privileges.js';
import { delayLevel, stageSeconds } from '../services/metricsService.js';
import { SLA_STAGES } from '../constants/trips.js';
import { DAY, MINUTE, dayRange, unitDate, unitHour, unitMoment } from '../utils/time.js';
import { migrate } from './migrate.js';

const DAYS = 14;
const TRIPS_PER_DAY = 150;

// Small seeded generator, so every run produces the same shape of data.
let state = 20_26;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (min, max) => min + random() * (max - min);
const insert = async (table, rows) => {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]);
  for (let i = 0; i < rows.length; i += 500) await pool.query('INSERT INTO ?? (??) VALUES ?', [table, keys, rows.slice(i, i + 500).map((r) => keys.map((k) => r[k]))]);
  return query('SELECT * FROM ?? ORDER BY id', [table]);
};

const FIRST = ['Asha', 'Binu', 'Chitra', 'Deepak', 'Esha', 'Farhan', 'Gita', 'Harish', 'Indu', 'Jithin', 'Kavya', 'Lijo', 'Meera', 'Naveen', 'Omana', 'Pranav', 'Rekha', 'Sajan', 'Tara', 'Uday', 'Vidya', 'Yusuf', 'Zara', 'Anil'];
const LAST = ['Varma', 'Joseph', 'Menon', 'Rao', 'Khan', 'Pillai', 'Das', 'Thomas'];
const FEMALE = new Set(['Asha', 'Chitra', 'Esha', 'Gita', 'Indu', 'Kavya', 'Meera', 'Omana', 'Rekha', 'Tara', 'Vidya', 'Zara']);

const PLACES = {
  'North Wing': { 'Ground Floor': ['Emergency', 'Reception', 'Porter Pool North*'], 'First Floor': ['Ward N1', 'Ward N2'], 'Second Floor': ['Surgical ICU', 'Operating Theatre 1', 'Theatre Pool*'] },
  'South Wing': { 'Ground Floor': ['Outpatient Desk', 'Pharmacy', 'Pharmacy Pool*'], 'First Floor': ['Ward S1', 'Ward S2'], 'Second Floor': ['Maternity Ward', 'Neonatal Unit'] },
  'Diagnostics Block': { 'Ground Floor': ['X-Ray', 'CT Scan', 'MRI'], 'First Floor': ['Central Laboratory', 'Sample Collection', 'Sample Pool*'] },
  'Care Block': { 'Ground Floor': ['Dialysis', 'Physiotherapy', 'Wheelchair Pool*'], 'First Floor': ['Cardiology Ward', 'Discharge Lounge'] },
  'Service Block': { 'Ground Floor': ['Sterile Supplies', 'Medical Records', 'Laundry'] },
};
const NOT_FOR_PATIENTS = ['Pharmacy', 'Central Laboratory', 'Sterile Supplies', 'Medical Records', 'Laundry'];

async function reference() {
  await insert('units', [{ name: 'Main Campus' }]);
  const departments = await insert('departments', ['Porter Services', 'Nursing', 'Administration'].map((name) => ({ name })));

  const only = (...parts) => ALL_PRIVILEGES.filter((p) => parts.some((x) => p.startsWith(x)));
  const roles = await insert('roles', [
    { name: 'Administrator', privileges: ALL_PRIVILEGES },
    { name: 'Supervisor', privileges: only('dashboards', 'achievers', 'reports', 'patient_trips', 'generic_trips', 'booking_control', 'notifications', 'crew', 'shifts', 'breaks', 'rules:view') },
    { name: 'Booking Desk', privileges: [...only('patient_trips', 'generic_trips').filter((p) => !p.endsWith(':assign')), 'dashboards:view'] },
    { name: 'Viewer', privileges: ALL_PRIVILEGES.filter((p) => p.endsWith(':view') && !p.startsWith('users') && !p.startsWith('roles')) },
  ].map((r) => ({ ...r, privileges: JSON.stringify(r.privileges), updated_by: 'Sample data' })));

  let areaCode = 1000;
  const areaRows = [];
  for (const [index, [building, floors]] of Object.entries(PLACES).entries()) {
    const by = { created_by: 'Sample data', updated_by: 'Sample data' };
    const { insertId: building_id } = await query('INSERT INTO buildings SET ?', [{ name: building, code: `B${index + 1}`, ...by }]);
    for (const [level, [floor, areas]] of Object.entries(floors).entries()) {
      const { insertId: floor_id } = await query('INSERT INTO floors SET ?', [{ building_id, name: floor, code: `B${index + 1}F${level}`, ...by }]);
      for (const raw of areas) {
        const name = raw.replace('*', '');
        const pool_ = raw.endsWith('*');
        areaRows.push({ floor_id, name, code: `A${++areaCode}`, allow_patient: !pool_ && !NOT_FOR_PATIENTS.includes(name), allow_generic: !pool_, is_pool: pool_, min_available: pool_ ? 1 : 0, ...by });
      }
    }
  }
  const areas = await insert('areas', areaRows);
  const area = (name) => areas.find((a) => a.name === name).id;

  const types = await insert('equipment_types', [['Wheelchair', 1], ['Stretcher', 1], ['Trolley', 0], ['Oxygen cylinder cart', 0]].map(([name, for_patients]) => ({ name, for_patients })));
  const type = (name) => types.find((t) => t.name === name).id;
  await insert('equipment', [['Wheelchair', 'WC', 18, 'Wheelchair Pool'], ['Stretcher', 'ST', 9, 'Emergency'], ['Trolley', 'TR', 8, 'Sterile Supplies'], ['Oxygen cylinder cart', 'OX', 4, 'Emergency']].flatMap(([name, prefix, n, home]) =>
    Array.from({ length: n }, (_, i) => ({ code: `${prefix}-${String(i + 1).padStart(3, '0')}`, type_id: type(name), area_id: area(home), condition: i === n - 1 && n > 8 ? 'maintenance' : 'in_service' }))));

  const tasks = await insert('generic_tasks', [['Sample movement', 'high', 3, null], ['Medicine delivery', 'normal', 2, null], ['File movement', 'normal', 1, null], ['Sterile supplies', 'normal', 2, 'Trolley'], ['Equipment movement', 'normal', 1, 'Trolley'], ['Oxygen cylinder', 'high', 3, 'Oxygen cylinder cart'], ['Linen movement', 'normal', 1, 'Trolley']]
    .map(([name, priority, weightage, equipment]) => ({ name, priority, weightage, equipment_type_id: equipment && type(equipment), auto_assign: true, same_origin_destination: false, enabled: true })));

  const reasons = await insert('reasons', [
    ...['Booked by mistake', 'Patient not ready', 'Patient declined', 'Moved by ward staff', 'Equipment not available'].map((name) => ['cancel', name]),
    ...['Doctor on rounds', 'Procedure delayed', 'Attendant not present'].map((name) => ['postpone', name]),
    ...['Code blue', 'Urgent scan', 'Blood required'].map((name) => ['emergency', name]),
  ].map(([kind, name]) => ({ kind, name, for_desk: true, for_transporter: kind === 'cancel' })));

  for (const category of ['patient', 'generic']) {
    for (const { key } of SLA_STAGES) {
      const [eta, esc1] = { acceptance: [1, 5], transport: [10, 20] }[key] ?? [5, 10];
      await query('INSERT INTO sla_rules SET ?', [{ category, stage: key, eta, esc1, esc2: 30, esc3: 45 }]);
    }
    for (const level of [1, 2, 3]) await query('INSERT INTO escalation_matrix SET ?', [{ category, level, role_id: roles.find((r) => r.name === (level < 3 ? 'Supervisor' : 'Administrator')).id }]);
  }
  await insert('devices', [['Reader, Emergency', 'RD-01', 'Emergency', 'online'], ['Reader, CT Scan', 'RD-02', 'CT Scan', 'online'], ['Reader, Ward S1', 'RD-03', 'Ward S1', 'offline']].map(([name, code, at, status]) => ({ name, code, model: 'Demo reader', area_id: area(at), status })));
  await insert('transport_routes', [['Emergency', 'CT Scan', 6, 'Use the covered walkway'], ['Ward N1', 'X-Ray', 7, null], ['Ward S1', 'Dialysis', 8, null], ['Pharmacy', 'Ward S2', 5, null]].map(([o, d, minutes, instructions]) => ({ origin_area_id: area(o), destination_area_id: area(d), minutes, instructions, enabled: true })));
  const task = (name) => tasks.find((t) => t.name === name).id;
  await insert('schedules', [['Morning linen round', 'Linen movement', 'Laundry', 'Ward N1', '07:30'], ['Midday sample pickup', 'Sample movement', 'Sample Collection', 'Central Laboratory', '12:00'], ['Evening sterile restock', 'Sterile supplies', 'Sterile Supplies', 'Operating Theatre 1', '18:15']]
    .map(([name, t, o, d, run_time]) => ({ name, generic_task_id: task(t), origin_area_id: area(o), destination_area_id: area(d), run_time, days: '0,1,2,3,4,5,6', enabled: true, last_run_date: null })));
  return { departments, roles, areas, area, types, type, tasks, reasons };
}

async function people({ departments, roles, areas, area }) {
  const password = env.seedPassword || randomBytes(9).toString('base64url');
  const hash = await bcrypt.hash(password, 12);
  const role = (name) => roles.find((r) => r.name === name).id;
  const users = await insert('users', [
    ['Site Administrator', env.seedEmail, 'Administrator', null], ['Shift Supervisor', 'supervisor@example.com', 'Supervisor', null],
    ['Ward N1 Desk', 'ward.n1@example.com', 'Booking Desk', 'Ward N1'], ['Emergency Desk', 'emergency@example.com', 'Booking Desk', 'Emergency'], ['Quality Viewer', 'viewer@example.com', 'Viewer', null],
  ].map(([name, email, r, at]) => ({ name, email, password_hash: hash, role_id: role(r), department_id: departments[at ? 1 : 2].id, area_id: at && area(at), contact: null, updated_by: 'Sample data' })));

  const homes = areas.filter((a) => a.is_pool);
  const tags = await insert('tags', Array.from({ length: 28 }, (_, i) => ({ code: `TAG-${String(i + 1).padStart(2, '0')}`, mac_id: `02:00:00:00:00:${(i + 1).toString(16).padStart(2, '0').toUpperCase()}`, model: 'Demo tag', battery: Math.round(between(35, 100)), status: i < 24 ? 'in_use' : 'spare' })));
  const transporters = await insert('transporters', FIRST.map((first, i) => ({
    code: `P${String(i + 1).padStart(3, '0')}`, name: `${first} ${LAST[i % LAST.length]}`, gender: FEMALE.has(first) ? 'female' : 'male', home_area_id: homes[i % homes.length].id, department_id: departments[0].id,
    tag_id: tags[i].id, mobile: `00000 000${String(i + 1).padStart(2, '0')}`, handles_patient: i % 6 !== 5, handles_generic: i % 7 !== 6,
  })));
  const shifts = await insert('shift_types', [{ name: 'Morning', start_time: '06:00', end_time: '14:00' }, { name: 'Afternoon', start_time: '14:00', end_time: '22:00' }, { name: 'Night', start_time: '22:00', end_time: '06:00' }]);
  await insert('consents', [...transporters.slice(0, 18).map((t) => ['transporter', t.name]), ...users.slice(0, 3).map((u) => ['user', u.name])].map(([subject_type, subject_name], i) => ({ subject_type, subject_name, policy_version: 1, consented_at: new Date(Date.now() - (i + 1) * DAY * 0.9) })));
  return { users, transporters, shifts, password };
}

async function rosterAndDuty({ transporters, shifts }, now) {
  const today = dayRange(unitDate(new Date(now))).from.getTime();
  const roster = [];
  const duty = [];
  for (let day = -DAYS - 1; day <= 6; day += 1) {
    const date = unitDate(new Date(today + day * DAY));
    const week = Math.floor((day + 700) / 7);
    transporters.forEach((t, i) => {
      if ((i + day + 700) % 8 === 0) return; // weekly day off
      const shift = shifts[[0, 0, 0, 1, 1, 2][(i + week) % 6]];
      roster.push({ transporter_id: t.id, shift_type_id: shift.id, work_date: date });
      const start = unitMoment(date, shift.start_time).getTime();
      const login = start + (random() < 0.1 ? between(12, 35) : between(-6, 6)) * MINUTE;
      if (login > now) return;
      const logout = start + 8 * 60 * MINUTE + (random() < 0.06 ? between(-40, -12) : between(-4, 4)) * MINUTE;
      duty.push({ transporter_id: t.id, date, login_at: new Date(login), logout_at: logout > now ? null : new Date(logout) });
    });
  }
  const ids = new Map((await insert('roster', roster)).map((r) => [`${r.transporter_id}|${r.work_date}`, r.id]));
  await insert('duty_sessions', duty.map(({ date, ...d }) => ({ ...d, roster_id: ids.get(`${d.transporter_id}|${date}`) })));

  const rests = duty.filter(() => random() < 0.75).map((d) => {
    const start = d.login_at.getTime() + between(150, 260) * MINUTE;
    return { transporter_id: d.transporter_id, start, end: start + between(10, 24) * MINUTE };
  }).filter((b) => b.start < now);
  await insert('breaks', rests.map((b) => ({ transporter_id: b.transporter_id, status: b.end > now ? 'active' : 'ended', requested_at: new Date(b.start - 3 * MINUTE), started_at: new Date(b.start), ended_at: b.end > now ? null : new Date(b.end) })));
  return { duty, rests };
}

// Relative demand for each hour of the day.
const DEMAND = [1, 1, 1, 1, 2, 3, 5, 7, 9, 10, 10, 9, 7, 7, 8, 8, 7, 6, 5, 4, 3, 2, 2, 1];

async function trips(ref, crew, { duty, rests }, now) {
  const { areas, area, type, tasks, reasons } = ref;
  const patientAreas = areas.filter((a) => a.allow_patient);
  const genericAreas = areas.filter((a) => a.allow_generic);
  const clinical = ['X-Ray', 'CT Scan', 'MRI', 'Dialysis', 'Physiotherapy', 'Operating Theatre 1'].map(area);
  const kind = (k) => reasons.filter((r) => r.kind === k);
  const busy = new Map(crew.transporters.map((t) => [t.id, 0]));
  const start = dayRange(unitDate(new Date(now - DAYS * DAY))).from.getTime();
  const rows = [];
  const links = [];
  const demandTotal = DEMAND.reduce((a, b) => a + b, 0);
  for (let minute = start; minute < now - MINUTE; minute += MINUTE) {
    if (random() > (DEMAND[unitHour(new Date(minute))] / demandTotal) * (TRIPS_PER_DAY / 60)) continue;
    const clock = minute + random() * MINUTE;
    const patient = random() < 0.42;
    const emergency = random() < 0.04;
    const origin = patient ? pick(patientAreas).id : pick(genericAreas).id;
    let destination = origin;
    while (destination === origin) destination = patient && random() < 0.6 ? pick(clinical) : pick(patient ? patientAreas : genericAreas).id;
    const task = pick(tasks);
    const equipment = patient ? (random() < 0.75 ? type(random() < 0.7 ? 'Wheelchair' : 'Stretcher') : null) : task.equipment_type_id;
    const id = rows.length + 1;
    const booked = Math.floor(clock / 1000) * 1000;
    const trip = {
      id, category: patient ? 'patient' : 'generic', status: 'booked', patient_type: patient ? (random() < 0.8 ? 'IP' : 'OP') : null, patient_name: patient ? `Sample Patient ${String(1000 + id)}` : null, uhid: patient ? `DEMO${String(id).padStart(5, '0')}` : null,
      generic_task_id: patient ? null : task.id, origin_area_id: origin, destination_area_id: destination, equipment_type_id: equipment, emergency_reason_id: emergency ? pick(kind('emergency')).id : null,
      booked_by: pick(crew.users.slice(1, 4)).id, booked_at: new Date(booked), queued_at: new Date(booked), assigned_at: null, accepted_at: null, equipment_at: null, pickup_at: null, started_at: null, arrived_at: null, completed_at: null,
      closed_at: null, reason_id: null, closed_by: null, rating_origin: null, rating_destination: null,
    };
    // Take whoever on duty is free soonest and does not have a break coming up.
    const eligible = crew.transporters.filter((t) => t[patient ? 'handles_patient' : 'handles_generic'] && duty.some((d) => d.transporter_id === t.id && d.login_at <= booked && (!d.logout_at || d.logout_at - booked > 45 * MINUTE)) &&
      !rests.some((r) => r.transporter_id === t.id && r.start < booked + 40 * MINUTE && r.end > booked));
    const chosen = eligible.sort((a, b) => Math.max(busy.get(a.id), booked) - Math.max(busy.get(b.id), booked) || busy.get(a.id) - busy.get(b.id))[0];
    // Nobody free: leave recent trips waiting, and drop older ones so no trip waits for days.
    if (!chosen && booked < now - 15 * MINUTE) continue;
    rows.push(trip);
    if (!chosen) continue;
    // Most stages finish quickly; a few run long, which is what creates delays.
    const step = (typical) => (random() < 0.08 ? between(1.6, 3.4) : between(0.35, 1.25)) * typical * MINUTE;
    let at = Math.max(booked, busy.get(chosen.id)) + between(4, 70) * 1000;
    const reach = (column, status, duration) => {
      at += duration;
      if (at > now) return false;
      trip[column] = new Date(Math.floor(at / 1000) * 1000);
      trip.status = status;
      return true;
    };
    const cancelAfter = random() < 0.055 ? Math.floor(between(0, 4)) : null;
    const plan = [['assigned_at', 'assigned', 0], ['accepted_at', 'accepted', step(0.8)], ...(equipment ? [['equipment_at', 'equipment_collected', step(3.5)]] : []), ['pickup_at', 'at_pickup', step(4)], ['started_at', 'in_transit', step(3)], ['arrived_at', 'at_destination', step(7)], ['completed_at', 'completed', step(2.6)]];
    for (const [index, [column, status, duration]] of plan.entries()) {
      if (cancelAfter === index) {
        at += step(2);
        if (at <= now) Object.assign(trip, { status: 'cancelled', closed_at: new Date(at), reason_id: pick(kind('cancel')).id, closed_by: random() < 0.7 ? 'desk' : 'transporter' });
        break;
      }
      if (!reach(column, status, duration)) break;
    }
    if (trip.assigned_at) links.push({ trip_id: id, transporter_id: chosen.id });
    busy.set(chosen.id, at + between(1, 4) * MINUTE);
    if (trip.status === 'completed') {
      if (random() < 0.3) trip.rating_origin = Math.ceil(between(2, 5));
      if (random() < 0.2) trip.rating_destination = Math.ceil(between(2, 5));
    }
  }
  await insert('trips', rows);
  for (let i = 0; i < links.length; i += 500) await pool.query('INSERT INTO trip_transporters (trip_id, transporter_id) VALUES ?', [links.slice(i, i + 500).map(Object.values)]);
  return rows;
}

async function notifications(rows, users) {
  const alerts = [];
  for (const trip of rows) {
    for (const stage of SLA_STAGES) {
      const seconds = stageSeconds(trip, stage);
      if (seconds === null) continue;
      const limits = { acceptance: { eta: 1, esc1: 5 }, transport: { eta: 10, esc1: 20 } }[stage.key] ?? { eta: 5, esc1: 10 };
      const level = delayLevel(seconds, { ...limits, esc2: 30, esc3: 45 });
      if (level === null || (level === 0 && random() < 0.6)) continue;
      const done = random() < 0.8;
      alerts.push({ trip_id: trip.id, stage: stage.key, level, message: stage.delay, created_at: trip[stage.to], acknowledged_by: done ? users[1].id : null, acknowledged_at: done ? new Date(+trip[stage.to] + 4 * MINUTE) : null, remarks: null });
    }
  }
  await insert('notifications', alerts.map((a) => (a.acknowledged_at > new Date() ? { ...a, acknowledged_at: null, acknowledged_by: null } : a)));
}

// Empty system: one unit, the standard roles, default delay rules, cancel/postpone/emergency reasons and the admin sign-in.
export async function seedBaseline() {
  await insert('units', [{ name: 'Main Campus' }]);
  const departments = await insert('departments', ['Administration'].map((name) => ({ name })));
  const only = (...parts) => ALL_PRIVILEGES.filter((p) => parts.some((x) => p.startsWith(x)));
  const roles = await insert('roles', [
    { name: 'Administrator', privileges: ALL_PRIVILEGES },
    { name: 'Supervisor', privileges: only('dashboards', 'achievers', 'reports', 'patient_trips', 'generic_trips', 'booking_control', 'notifications', 'crew', 'shifts', 'breaks', 'rules:view') },
    { name: 'Booking Desk', privileges: [...only('patient_trips', 'generic_trips').filter((p) => !p.endsWith(':assign')), 'dashboards:view'] },
    { name: 'Viewer', privileges: ALL_PRIVILEGES.filter((p) => p.endsWith(':view') && !p.startsWith('users') && !p.startsWith('roles')) },
  ].map((r) => ({ ...r, privileges: JSON.stringify(r.privileges), updated_by: 'System' })));
  await insert('reasons', [
    ...['Booked by mistake', 'Patient not ready', 'Patient declined', 'Moved by ward staff', 'Equipment not available'].map((name) => ['cancel', name]),
    ...['Doctor on rounds', 'Procedure delayed', 'Attendant not present'].map((name) => ['postpone', name]),
    ...['Code blue', 'Urgent scan', 'Blood required'].map((name) => ['emergency', name]),
  ].map(([kind, name]) => ({ kind, name, for_desk: true, for_transporter: kind === 'cancel' })));
  for (const category of ['patient', 'generic']) {
    for (const { key } of SLA_STAGES) {
      const [eta, esc1] = { acceptance: [1, 5], transport: [10, 20] }[key] ?? [5, 10];
      await query('INSERT INTO sla_rules SET ?', [{ category, stage: key, eta, esc1, esc2: 30, esc3: 45 }]);
    }
    for (const level of [1, 2, 3]) await query('INSERT INTO escalation_matrix SET ?', [{ category, level, role_id: roles.find((r) => r.name === (level < 3 ? 'Supervisor' : 'Administrator')).id }]);
  }
  const password = env.seedPassword || randomBytes(9).toString('base64url');
  await insert('users', [{ name: 'Site Administrator', email: env.seedEmail, password_hash: await bcrypt.hash(password, 12), role_id: roles[0].id, department_id: departments[0].id, area_id: null, contact: null, updated_by: 'System' }]);
  return { password };
}

// Master data only, added to an existing system: departments, locations, equipment, tasks, shifts and routes.
// No users, transporters or trips.
export async function seedMaster() {
  const have = new Set((await query('SELECT name FROM departments')).map((d) => d.name));
  await insert('departments', ['Porter Services', 'Nursing', 'Administration'].filter((n) => !have.has(n)).map((name) => ({ name })));
  let areaCode = 1000;
  const areaRows = [];
  for (const [index, [building, floors]] of Object.entries(PLACES).entries()) {
    const by = { created_by: 'Master data', updated_by: 'Master data' };
    const { insertId: building_id } = await query('INSERT INTO buildings SET ?', [{ name: building, code: `B${index + 1}`, ...by }]);
    for (const [level, [floor, areas]] of Object.entries(floors).entries()) {
      const { insertId: floor_id } = await query('INSERT INTO floors SET ?', [{ building_id, name: floor, code: `B${index + 1}F${level}`, ...by }]);
      for (const raw of areas) {
        const name = raw.replace('*', '');
        const pool_ = raw.endsWith('*');
        areaRows.push({ floor_id, name, code: `A${++areaCode}`, allow_patient: !pool_ && !NOT_FOR_PATIENTS.includes(name), allow_generic: !pool_, is_pool: pool_, min_available: pool_ ? 1 : 0, ...by });
      }
    }
  }
  const areas = await insert('areas', areaRows);
  const area = (name) => areas.find((a) => a.name === name).id;
  const types = await insert('equipment_types', [['Wheelchair', 1], ['Stretcher', 1], ['Trolley', 0], ['Oxygen cylinder cart', 0]].map(([name, for_patients]) => ({ name, for_patients })));
  const type = (name) => types.find((t) => t.name === name).id;
  await insert('equipment', [['Wheelchair', 'WC', 18, 'Wheelchair Pool'], ['Stretcher', 'ST', 9, 'Emergency'], ['Trolley', 'TR', 8, 'Sterile Supplies'], ['Oxygen cylinder cart', 'OX', 4, 'Emergency']].flatMap(([name, prefix, n, home]) =>
    Array.from({ length: n }, (_, i) => ({ code: `${prefix}-${String(i + 1).padStart(3, '0')}`, type_id: type(name), area_id: area(home), condition: i === n - 1 && n > 8 ? 'maintenance' : 'in_service' }))));
  await insert('generic_tasks', [['Sample movement', 'high', 3, null], ['Medicine delivery', 'normal', 2, null], ['File movement', 'normal', 1, null], ['Sterile supplies', 'normal', 2, 'Trolley'], ['Equipment movement', 'normal', 1, 'Trolley'], ['Oxygen cylinder', 'high', 3, 'Oxygen cylinder cart'], ['Linen movement', 'normal', 1, 'Trolley']]
    .map(([name, priority, weightage, equipment]) => ({ name, priority, weightage, equipment_type_id: equipment && type(equipment), auto_assign: true, same_origin_destination: false, enabled: true })));
  await insert('shift_types', [{ name: 'Morning', start_time: '06:00', end_time: '14:00' }, { name: 'Afternoon', start_time: '14:00', end_time: '22:00' }, { name: 'Night', start_time: '22:00', end_time: '06:00' }]);
  await insert('transport_routes', [['Emergency', 'CT Scan', 6, 'Use the covered walkway'], ['Ward N1', 'X-Ray', 7, null], ['Ward S1', 'Dialysis', 8, null], ['Pharmacy', 'Ward S2', 5, null]].map(([o, d, minutes, instructions]) => ({ origin_area_id: area(o), destination_area_id: area(d), minutes, instructions, enabled: true })));
  return { areas: areas.length };
}

export async function seed(now = new Date()) {
  const ref = await reference();
  const crew = await people(ref);
  const work = await rosterAndDuty(crew, now.getTime());
  const rows = await trips(ref, crew, work, now.getTime());
  await notifications(rows, crew.users);
  return { trips: rows.length, password: crew.password };
}

if (process.argv[1]?.endsWith('seed.js') && process.argv.includes('--master')) {
  if (await queryOne('SELECT id FROM areas LIMIT 1')) {
    console.error('Locations already exist; master data not added.');
    process.exitCode = 1;
  } else {
    const result = await seedMaster();
    console.log(`Master data added (${result.areas} areas, equipment, tasks, shifts, routes).`);
  }
  await pool.end();
} else if (process.argv[1]?.endsWith('seed.js')) {
  await migrate();
  if (await queryOne('SELECT id FROM users LIMIT 1')) {
    console.error('The database already has data. To start again (this deletes everything): npm run db:migrate -- --fresh && npm run db:seed');
    process.exitCode = 1;
  } else {
    if (process.argv.includes('--demo')) {
      const result = await seed();
      console.log(`Added ${result.trips} sample trips.`);
      console.log(`Sign in with ${env.seedEmail} / ${result.password}`);
      console.log('The other sample users share this password. Change it, or delete them, before real use.');
    } else {
      const result = await seedBaseline();
      console.log('Created an empty system (no sample data). Use "npm run db:seed -- --demo" for sample data.');
      console.log(`Sign in with ${env.seedEmail} / ${result.password}`);
    }
  }
  await pool.end();
}
