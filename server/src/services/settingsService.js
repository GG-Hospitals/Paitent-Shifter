import { z } from 'zod';
import { query, transaction } from '../config/database.js';
import { SLA_STAGES } from '../constants/trips.js';
import { badRequest, notFound } from '../utils/httpError.js';

const count = (min, max) => z.coerce.number().int().min(min).max(max);

// name -> [validation, default]
const DEFINITIONS = {
  breaks: [z.object({ perDay: count(0, 20), minutesPerDay: count(0, 480), autoApprove: z.boolean() }), { perDay: 2, minutesPerDay: 40, autoApprove: false }],
  allotment: [z.object({ patient: count(1, 10), generic: count(1, 10), emergency: count(1, 10) }), { patient: 5, generic: 1, emergency: 3 }],
  transportersPerTrip: [z.object({ max: count(1, 6) }), { max: 3 }],
  shiftAlerts: [z.object({ lateLoginMinutes: count(0, 240), earlyLogoutMinutes: count(0, 240) }), { lateLoginMinutes: 10, earlyLogoutMinutes: 10 }],
  automation: [z.object({ autoAssign: z.boolean(), appointmentWindowMinutes: count(0, 240) }), { autoAssign: true, appointmentWindowMinutes: 10 }],
  booking: [z.object({ patientEnabled: z.boolean(), genericEnabled: z.boolean(), allowSameFloor: z.boolean() }), { patientEnabled: true, genericEnabled: true, allowSameFloor: true }],
};

export async function getSettings() {
  const saved = Object.fromEntries((await query('SELECT name, value FROM settings')).map((r) => [r.name, r.value]));
  return Object.fromEntries(Object.entries(DEFINITIONS).map(([name, [, fallback]]) => [name, { ...fallback, ...saved[name] }]));
}

export async function saveSetting(name, value, userName) {
  if (!Object.hasOwn(DEFINITIONS, name)) throw notFound('Unknown setting');
  const data = JSON.stringify(DEFINITIONS[name][0].parse(value));
  await query('INSERT INTO settings (name, value, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = ?, updated_by = ?', [name, data, userName, data, userName]);
  return getSettings();
}

export async function setBooking(category, enabled, userName) {
  const { booking } = await getSettings();
  return saveSetting('booking', { ...booking, [`${category}Enabled`]: enabled }, userName);
}

/** Minutes allowed per stage: { assignment: { eta, esc1, esc2, esc3 }, ... } */
export async function getSla(category) {
  const rows = await query('SELECT stage, eta, esc1, esc2, esc3 FROM sla_rules WHERE category = ?', [category]);
  return Object.fromEntries(rows.map(({ stage, ...limits }) => [stage, limits]));
}

export async function describeSla(category) {
  const sla = await getSla(category);
  const matrix = await query(
    'SELECT m.level, m.role_id, r.name AS role FROM escalation_matrix m LEFT JOIN roles r ON r.id = m.role_id WHERE m.category = ? ORDER BY m.level', [category]);
  return { stages: SLA_STAGES.map((s) => ({ stage: s.key, label: s.label, ...sla[s.key] })), matrix };
}

const minutes = count(1, 1440);
const slaSchema = z.object({
  stages: z.array(z.object({ stage: z.enum(SLA_STAGES.map((s) => s.key)), eta: minutes, esc1: minutes, esc2: minutes, esc3: minutes })
    .refine((s) => s.eta < s.esc1 && s.esc1 < s.esc2 && s.esc2 < s.esc3, 'Each escalation must be later than the one before')).optional(),
  matrix: z.array(z.object({ level: count(1, 3), role_id: z.preprocess((v) => v || null, count(1, 1e9).nullable()) })).optional(),
});

export async function saveSla(category, body) {
  const { stages = [], matrix = [] } = slaSchema.parse(body);
  await transaction(async (conn) => {
    for (const { stage, ...limits } of stages) await conn.query('INSERT INTO sla_rules SET ? ON DUPLICATE KEY UPDATE ?', [{ category, stage, ...limits }, limits]);
    for (const { level, role_id } of matrix) await conn.query('INSERT INTO escalation_matrix SET ? ON DUPLICATE KEY UPDATE role_id = ?', [{ category, level, role_id }, role_id]);
  });
  return describeSla(category);
}

export const assertCategory = (value) => {
  if (value !== 'patient' && value !== 'generic') throw badRequest('Category must be patient or generic');
  return value;
};
