import { z } from 'zod';
import { query, queryOne, transaction } from '../config/database.js';
import { can } from '../middleware/auth.js';
import { countStates, listCrew } from '../models/crewModel.js';
import { getSettings } from '../services/settingsService.js';
import { badRequest, conflict, notFound } from '../utils/httpError.js';
import { DAY, MINUTE, dayRange, readRange, secondsBetween, unitDate, unitMoment } from '../utils/time.js';

const dateText = z.string().regex(/^\d{4}-\d\d-\d\d$/, 'Choose a date');

export async function list(req, res) {
  const { homeAreaId, search, onDuty, category } = req.query;
  const crew = await listCrew({ homeAreaId, search, category: ['patient', 'generic'].includes(category) ? category : undefined, onDuty: onDuty !== 'false' });
  res.json(can(req.user, 'crew:phone') ? crew : crew.map(({ mobile: _, ...c }) => c));
}

export async function overview(_req, res) {
  const crew = await listCrew({ onDuty: true });
  res.json({
    total: countStates(crew),
    patient: countStates(crew.filter((c) => c.handles_patient)),
    generic: countStates(crew.filter((c) => c.handles_generic)),
  });
}

/** Start and end of a rostered shift; a shift that ends "earlier" than it starts runs past midnight. */
const shiftTimes = ({ work_date, start_time, end_time }) => {
  const start = unitMoment(work_date, start_time);
  const end = unitMoment(work_date, end_time);
  return { start, end: end > start ? end : new Date(end.getTime() + DAY) };
};

const lockTransporter = async (id, conn) => {
  const row = await queryOne('SELECT id, name FROM transporters WHERE id = ? AND active FOR UPDATE', [id], conn);
  if (!row) throw notFound('This transporter no longer exists');
  return (await listCrew({ ids: [row.id] }, conn))[0];
};

export async function startDuty(req, res) {
  await transaction(async (conn) => {
    const person = await lockTransporter(req.params.id, conn);
    if (person.duty_id) throw conflict(`${person.name} is already on duty`);
    const now = new Date();
    const rows = await query('SELECT r.id, r.work_date, s.start_time, s.end_time FROM roster r JOIN shift_types s ON s.id = r.shift_type_id WHERE r.transporter_id = ? AND r.work_date IN (?)',
      [person.id, [unitDate(now), unitDate(new Date(now - DAY))]], conn);
    const current = rows.find((r) => { const { start, end } = shiftTimes(r); return now >= start - 120 * MINUTE && now < end; });
    await conn.query('INSERT INTO duty_sessions SET ?', [{ transporter_id: person.id, roster_id: current?.id ?? null, login_at: now }]);
  });
  res.status(204).end();
}

export async function endDuty(req, res) {
  await transaction(async (conn) => {
    const person = await lockTransporter(req.params.id, conn);
    if (!person.duty_id) throw conflict(`${person.name} is not on duty`);
    if (person.state === 'on_trip') throw conflict(`${person.name} is on a trip. Complete or reassign it first`);
    const now = new Date();
    await conn.query("UPDATE breaks SET status = 'ended', ended_at = ? WHERE transporter_id = ? AND status = 'active'", [now, person.id]);
    await conn.query("UPDATE breaks SET status = 'cancelled' WHERE transporter_id = ? AND status = 'requested'", [person.id]);
    await conn.query('UPDATE duty_sessions SET logout_at = ? WHERE transporter_id = ? AND logout_at IS NULL', [now, person.id]);
  });
  res.status(204).end();
}

/** Duty sessions of a day compared with the roster: normal, late login or early logout. */
export async function sessions(req, res) {
  const { from, to } = dayRange(req.query.date ? dateText.parse(req.query.date) : undefined);
  const { shiftAlerts } = await getSettings();
  const rows = await query(
    `SELECT d.id, d.login_at, d.logout_at, t.name, t.code, a.name AS home, s.name AS shift, s.start_time, s.end_time, r.work_date
     FROM duty_sessions d JOIN transporters t ON t.id = d.transporter_id JOIN areas a ON a.id = t.home_area_id
     LEFT JOIN roster r ON r.id = d.roster_id LEFT JOIN shift_types s ON s.id = r.shift_type_id
     WHERE d.login_at < ? AND (d.logout_at IS NULL OR d.logout_at > ?) ORDER BY d.login_at DESC`, [to, from]);
  res.json(rows.map(({ start_time, end_time, work_date, ...row }) => {
    let flag = 'normal';
    if (row.shift) {
      const { start, end } = shiftTimes({ work_date, start_time, end_time });
      if (row.login_at - start > shiftAlerts.lateLoginMinutes * MINUTE) flag = 'late';
      else if (row.logout_at && end - row.logout_at > shiftAlerts.earlyLogoutMinutes * MINUTE) flag = 'early';
    }
    return { ...row, flag };
  }));
}

export async function roster(req, res) {
  const from = req.query.from ? dateText.parse(req.query.from) : unitDate();
  const dates = Array.from({ length: 7 }, (_, i) => unitDate(new Date(unitMoment(from).getTime() + i * DAY)));
  const [people, entries] = await Promise.all([
    query('SELECT t.id, t.name, a.name AS home FROM transporters t JOIN areas a ON a.id = t.home_area_id WHERE t.active ORDER BY t.name'),
    query('SELECT transporter_id, shift_type_id, work_date FROM roster WHERE work_date IN (?)', [dates]),
  ]);
  const byPerson = Map.groupBy(entries, (e) => e.transporter_id);
  res.json({ dates, people: people.map((p) => ({ ...p, shifts: Object.fromEntries((byPerson.get(p.id) ?? []).map((e) => [e.work_date, e.shift_type_id])) })) });
}

export async function setRoster(req, res) {
  const { transporter_id, work_date, shift_type_id } = z.object({ transporter_id: z.number().int(), work_date: dateText, shift_type_id: z.number().int().nullable() }).parse(req.body);
  if (work_date < unitDate()) throw badRequest('Past days cannot be changed');
  if (shift_type_id) await query('INSERT INTO roster SET ? ON DUPLICATE KEY UPDATE shift_type_id = ?', [{ transporter_id, work_date, shift_type_id }, shift_type_id]);
  else await query('DELETE FROM roster WHERE transporter_id = ? AND work_date = ?', [transporter_id, work_date]);
  res.status(204).end();
}

export async function listBreaks(req, res) {
  const { from, to } = readRange(req.query);
  const [rows, settings, crew] = await Promise.all([
    query(`SELECT b.*, t.name, t.code, a.name AS home FROM breaks b JOIN transporters t ON t.id = b.transporter_id JOIN areas a ON a.id = t.home_area_id
      WHERE b.requested_at >= ? AND b.requested_at < ? ORDER BY b.requested_at DESC LIMIT 500`, [from, to]),
    getSettings(), listCrew({ onDuty: true })]);
  const states = new Map(crew.map((c) => [c.id, c.state]));
  res.json({ rules: settings.breaks, rows: rows.map((b) => ({ ...b, seconds: secondsBetween(b.started_at, b.ended_at ?? (b.status === 'active' ? new Date() : null)), state: states.get(b.transporter_id) ?? 'off_duty' })) });
}

export async function requestBreak(req, res) {
  const { transporter_id } = z.object({ transporter_id: z.coerce.number({ error: 'Choose a transporter' }).int().positive('Choose a transporter') }).parse(req.body);
  const { breaks } = await getSettings();
  await transaction(async (conn) => {
    const person = await lockTransporter(transporter_id, conn);
    if (!person.duty_id) throw conflict(`${person.name} is not on duty`);
    const today = await query("SELECT status FROM breaks WHERE transporter_id = ? AND requested_at >= ? AND status <> 'cancelled'", [person.id, dayRange().from], conn);
    if (today.some((b) => b.status !== 'ended')) throw conflict(`${person.name} already has an open break`);
    if (today.length >= breaks.perDay) throw conflict(`${person.name} has used all ${breaks.perDay} breaks for today`);
    const now = new Date();
    const start = breaks.autoApprove && person.state === 'available';
    await conn.query('INSERT INTO breaks SET ?', [{ transporter_id: person.id, requested_at: now, status: start ? 'active' : 'requested', started_at: start ? now : null }]);
  });
  res.status(204).end();
}

const breakAction = (from, change) => async (req, res) => {
  await transaction(async (conn) => {
    const row = await queryOne('SELECT * FROM breaks WHERE id = ? FOR UPDATE', [req.params.id], conn);
    if (!row || !from.includes(row.status)) throw conflict('This break has already changed');
    if (change === 'active') {
      const person = await lockTransporter(row.transporter_id, conn);
      if (person.state !== 'available') throw conflict(`${person.name} is not free to start a break`);
    }
    const now = new Date();
    await conn.query('UPDATE breaks SET ? WHERE id = ?', [{ status: change, ...(change === 'active' && { started_at: now }), ...(change === 'ended' && { ended_at: now }) }, row.id]);
  });
  res.status(204).end();
};
export const approveBreak = breakAction(['requested'], 'active');
export const cancelBreak = breakAction(['requested'], 'cancelled');
export const endBreak = breakAction(['active'], 'ended');
