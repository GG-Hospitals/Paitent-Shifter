import { STATUS_GROUPS } from '../constants/trips.js';
import { assertCan, can } from '../middleware/auth.js';
import { getTrip, listTrips } from '../models/tripModel.js';
import { assertCategory, getSettings, setBooking } from '../services/settingsService.js';
import * as trips from '../services/tripService.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { readRange } from '../utils/time.js';

const hidePhones = (user, trip) => (can(user, 'crew:phone') ? trip : { ...trip, transporters: trip.transporters.map(({ mobile: _, ...c }) => c) });

export async function list(req, res) {
  const q = req.query;
  const category = assertCategory(q.category);
  assertCan(req.user, `${category}_trips:view`);
  if (q.group && !Object.hasOwn(STATUS_GROUPS, q.group)) throw badRequest('Unknown status');
  const incoming = q.view === 'incoming';
  const result = await listTrips({
    category, ...readRange(q), search: q.search, patientType: q.patientType, transporterId: q.transporterId, equipmentTypeId: q.equipmentTypeId, taskId: q.taskId,
    // Desk users see trips leaving their area under Requested and arriving under Incoming.
    originAreaId: incoming ? q.originAreaId : req.user.area_id ?? q.originAreaId,
    destinationAreaId: incoming ? req.user.area_id ?? q.destinationAreaId : q.destinationAreaId,
  }, { group: q.group, page: Math.max(1, Number.parseInt(q.page, 10) || 1), size: Math.min(100, Math.max(1, Number.parseInt(q.size, 10) || 20)) });
  const { booking, transportersPerTrip } = await getSettings();
  res.json({ ...result, rows: result.rows.map((t) => hidePhones(req.user, t)), bookingEnabled: booking[`${category}Enabled`], maxTransporters: transportersPerTrip.max });
}

export async function create(req, res) {
  const category = assertCategory(req.body?.category);
  assertCan(req.user, `${category}_trips:book`);
  res.status(201).json(hidePhones(req.user, await trips.bookTrip(category, req.body, req.user.id)));
}

/** Checks the trip exists and the user may do `action` to it, including the desk-area limit. */
const onTrip = (action, run) => async (req, res) => {
  const trip = await getTrip(req.params.id);
  if (!trip) throw notFound('This trip no longer exists');
  assertCan(req.user, `${trip.category}_trips:${action}`);
  if (req.user.area_id && ![trip.origin_area_id, trip.destination_area_id].includes(req.user.area_id)) throw notFound('This trip no longer exists');
  res.json(hidePhones(req.user, run ? await run(trip.id, req.body ?? {}) : trip));
};

export const show = onTrip('view');
export const assign = onTrip('assign', (id, body) => trips.assignTrip(id, (Array.isArray(body.transporter_ids) ? body.transporter_ids : []).map(Number)));
export const advance = onTrip('update', (id, body) => trips.advanceTrip(id, body.from));
export const cancel = onTrip('cancel', trips.cancelTrip);
export const postpone = onTrip('postpone', trips.postponeTrip);
export const resume = onTrip('postpone', trips.resumeTrip);
export const annotate = onTrip('update', trips.annotateTrip);
export const rate = onTrip('update', trips.rateTrip);

export async function toggleBooking(req, res) {
  const { booking } = await setBooking(assertCategory(req.params.category), Boolean(req.body?.enabled), req.user.name);
  res.json(booking);
}
