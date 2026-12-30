import { z } from 'zod';
import { query, queryOne, transaction } from '../config/database.js';
import { ACTIVE, STAGES } from '../constants/trips.js';
import { listCrew } from '../models/crewModel.js';
import { getTrip } from '../models/tripModel.js';
import { badRequest, conflict, notFound } from '../utils/httpError.js';
import { MINUTE } from '../utils/time.js';
import { getSettings } from './settingsService.js';

const id = z.coerce.number({ error: 'Choose a value' }).int().positive('Choose a value');
const optionalId = z.preprocess((v) => v || null, id.nullable());
const optionalText = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);
const optionalDate = z.preprocess((v) => v || null, z.coerce.date().nullable());

const common = {
  origin_area_id: id, destination_area_id: id, equipment_type_id: optionalId, emergency_reason_id: optionalId,
  transporters_needed: z.coerce.number().int().min(1).max(6).default(1), appointment_at: optionalDate, notes: optionalText(500),
};
const bookingSchema = {
  patient: z.object({ ...common, patient_type: z.enum(['IP', 'OP']), patient_name: z.string().trim().min(1, 'Patient name is required').max(120), uhid: optionalText(40) }),
  generic: z.object({ ...common, generic_task_id: id }),
};

export async function bookTrip(category, body, userId) {
  const data = bookingSchema[category].parse(body);
  const { booking, transportersPerTrip, automation } = await getSettings();
  if (!booking[`${category}Enabled`]) throw conflict('Trip booking is switched off at the moment');
  if (data.transporters_needed > transportersPerTrip.max) throw badRequest(`A trip can have at most ${transportersPerTrip.max} transporters`);

  const areas = await query('SELECT id, floor_id, allow_patient, allow_generic FROM areas WHERE id IN (?)', [[data.origin_area_id, data.destination_area_id]]);
  const origin = areas.find((a) => a.id === data.origin_area_id);
  const destination = areas.find((a) => a.id === data.destination_area_id);
  if (!origin || !destination) throw badRequest('Choose a pickup and a destination');
  if (!origin[`allow_${category}`] || !destination[`allow_${category}`]) throw badRequest(`One of these areas does not accept ${category} transport`);
  if (!booking.allowSameFloor && origin.floor_id === destination.floor_id) throw badRequest('Booking between areas on the same floor is not allowed');

  let task = null;
  if (category === 'generic') {
    task = await queryOne('SELECT equipment_type_id, same_origin_destination FROM generic_tasks WHERE id = ? AND enabled', [data.generic_task_id]);
    if (!task) throw badRequest('Choose a task');
    data.equipment_type_id ??= task.equipment_type_id;
  }
  if (origin.id === destination.id && !task?.same_origin_destination) throw badRequest('Pickup and destination must be different');

  const now = new Date();
  if (data.appointment_at && data.appointment_at < now) throw badRequest('Please check the highlighted fields', { appointment_at: 'Choose a time in the future' });
  const due = data.appointment_at ? new Date(data.appointment_at - automation.appointmentWindowMinutes * MINUTE) : now;
  const { insertId } = await query('INSERT INTO trips SET ?', [{ ...data, category, booked_by: userId, booked_at: now, queued_at: due > now ? due : now }]);
  return getTrip(insertId);
}

const lockTrip = async (tripId, conn) => {
  const trip = await queryOne('SELECT * FROM trips WHERE id = ? FOR UPDATE', [tripId], conn);
  if (!trip) throw notFound('This trip no longer exists');
  return trip;
};

/** Gives a trip to transporters. Locks both sides so nobody ends up on two trips. */
export async function assignTrip(tripId, transporterIds) {
  const ids = [...new Set(transporterIds)];
  const { transportersPerTrip } = await getSettings();
  if (!ids.length || ids.length > transportersPerTrip.max) throw badRequest(`Choose between 1 and ${transportersPerTrip.max} transporters`);
  await transaction(async (conn) => {
    const trip = await lockTrip(tripId, conn);
    if (!['booked', 'assigned', 'accepted', 'equipment_collected'].includes(trip.status)) throw conflict('This trip can no longer be reassigned');
    await conn.query('SELECT id FROM transporters WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]);
    const crew = await listCrew({ ids }, conn);
    if (crew.length !== ids.length) throw badRequest('One of the transporters is not available');
    for (const person of crew) {
      if (person.state !== 'available' && person.trip_id !== trip.id) throw conflict(`${person.name} is no longer available`);
      if (!person[`handles_${trip.category}`]) throw badRequest(`${person.name} does not handle ${trip.category} transport`);
    }
    await conn.query('DELETE FROM trip_transporters WHERE trip_id = ?', [trip.id]);
    await conn.query('INSERT INTO trip_transporters (trip_id, transporter_id) VALUES ?', [ids.map((t) => [trip.id, t])]);
    await conn.query("UPDATE trips SET status = 'assigned', assigned_at = ?, accepted_at = NULL, equipment_at = NULL WHERE id = ?", [new Date(), trip.id]);
  });
  return getTrip(tripId);
}

/** The stage after `status`; trips without equipment skip that stage. */
export function nextStage(status, needsEquipment) {
  const index = STAGES.findIndex((s) => s.status === status);
  if (index < 1 || index === STAGES.length - 1) return null;
  const next = STAGES[index + 1];
  return next.status === 'equipment_collected' && !needsEquipment ? STAGES[index + 2] : next;
}

/** Moves a trip one stage forward. `expected` guards against double clicks and stale screens. */
export async function advanceTrip(tripId, expected) {
  await transaction(async (conn) => {
    const trip = await lockTrip(tripId, conn);
    if (expected && expected !== trip.status) throw conflict('This trip has already moved on. The list has been refreshed');
    const next = nextStage(trip.status, Boolean(trip.equipment_type_id));
    if (!next) throw conflict('This trip cannot be moved forward');
    await conn.query('UPDATE trips SET status = ?, ?? = ? WHERE id = ?', [next.status, next.column, new Date(), trip.id]);
  });
  return getTrip(tripId);
}

async function assertReason(kind, reasonId) {
  if (!(await queryOne('SELECT id FROM reasons WHERE id = ? AND kind = ?', [reasonId, kind]))) throw badRequest('Choose a reason');
}

export async function cancelTrip(tripId, body) {
  const { reason_id } = z.object({ reason_id: id }).parse(body);
  await assertReason('cancel', reason_id);
  await transaction(async (conn) => {
    const trip = await lockTrip(tripId, conn);
    if (!['booked', 'postponed', ...ACTIVE].includes(trip.status)) throw conflict('This trip is already closed');
    await conn.query("UPDATE trips SET status = 'cancelled', closed_at = ?, reason_id = ?, closed_by = 'desk' WHERE id = ?", [new Date(), reason_id, trip.id]);
  });
  return getTrip(tripId);
}

export async function postponeTrip(tripId, body) {
  const { reason_id, until } = z.object({ reason_id: id, until: z.coerce.date({ error: 'Choose a new time' }) }).parse(body);
  await assertReason('postpone', reason_id);
  if (until <= new Date()) throw badRequest('Please check the highlighted fields', { until: 'Choose a time in the future' });
  await transaction(async (conn) => {
    const trip = await lockTrip(tripId, conn);
    if (!['booked', 'assigned', 'accepted', 'equipment_collected', 'at_pickup'].includes(trip.status)) throw conflict('This trip can no longer be postponed');
    await conn.query('DELETE FROM trip_transporters WHERE trip_id = ?', [trip.id]);
    await conn.query(
      `UPDATE trips SET status = 'postponed', closed_at = ?, reason_id = ?, closed_by = 'desk', appointment_at = ?,
        assigned_at = NULL, accepted_at = NULL, equipment_at = NULL, pickup_at = NULL WHERE id = ?`, [new Date(), reason_id, until, trip.id]);
  });
  return getTrip(tripId);
}

const REOPEN = "UPDATE trips SET status = 'booked', queued_at = ?, closed_at = NULL, reason_id = NULL, closed_by = NULL WHERE status = 'postponed'";

export async function resumeTrip(tripId) {
  const { affectedRows } = await query(`${REOPEN} AND id = ?`, [new Date(), tripId]);
  if (!affectedRows) throw conflict('Only postponed trips can be resumed');
  return getTrip(tripId);
}
export const resumeDueTrips = async (now, windowMinutes) => query(`${REOPEN} AND appointment_at <= ?`, [now, new Date(now.getTime() + windowMinutes * MINUTE)]);

export async function annotateTrip(tripId, body) {
  const data = z.object({ notes: optionalText(500) }).parse(body);
  await query('UPDATE trips SET notes = ? WHERE id = ?', [data.notes, tripId]);
  return getTrip(tripId);
}

export async function rateTrip(tripId, body) {
  const { side, rating } = z.object({ side: z.enum(['origin', 'destination']), rating: z.coerce.number().int().min(1).max(5) }).parse(body);
  const { affectedRows } = await query("UPDATE trips SET ?? = ? WHERE id = ? AND status = 'completed'", [`rating_${side}`, rating, tripId]);
  if (!affectedRows) throw conflict('Only completed trips can be rated');
  return getTrip(tripId);
}
