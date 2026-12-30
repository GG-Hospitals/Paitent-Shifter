// Turnaround-time calculations. Pure functions, covered by tests/metrics.test.js.
import { SLA_STAGES } from '../constants/trips.js';
import { secondsBetween } from '../utils/time.js';

const startOf = (trip, stage) => stage.from.split('|').map((c) => trip[c]).find(Boolean) ?? null;

/** Seconds spent in one service-level stage, or null if it has not finished. */
export const stageSeconds = (trip, stage) => {
  if (stage.equipmentOnly && !trip.equipment_type_id) return null;
  return secondsBetween(startOf(trip, stage), trip[stage.to]);
};

export const summarise = (values) => {
  const list = values.filter((v) => v !== null && v !== undefined);
  if (!list.length) return { count: 0, min: null, max: null, avg: null };
  return { count: list.length, min: Math.min(...list), max: Math.max(...list), avg: Math.round(list.reduce((a, b) => a + b, 0) / list.length) };
};

export const rate = (seconds, etaMinutes, timeoutMinutes) =>
  seconds === null ? null : seconds <= etaMinutes * 60 ? 'good' : seconds <= timeoutMinutes * 60 ? 'warning' : 'critical';

const ATTEND = ['assignment', 'acceptance', 'reach_pickup'];
const COMPLETE = [...ATTEND, 'wait_pickup', 'transport', 'wait_destination'];

/** All rows of the TAT and Performance tables, with limits taken from the SLA rules. */
export function performanceRows(trips, sla) {
  const limit = (keys, field) => keys.reduce((sum, key) => sum + (sla[key]?.[field] ?? 0), 0);
  const row = (key, label, eta, timeout, measured) => {
    const values = measured.map((m) => m.seconds);
    const stats = summarise(values);
    const at = (target) => measured.find((m) => m.seconds === target && target !== null)?.id ?? null;
    return {
      key, label, eta, timeout, ...stats, minTrip: at(stats.min), maxTrip: at(stats.max), rating: rate(stats.avg, eta, timeout),
      within: values.filter((v) => rate(v, eta, timeout) === 'good').length,
      between: values.filter((v) => rate(v, eta, timeout) === 'warning').length,
      beyond: values.filter((v) => rate(v, eta, timeout) === 'critical').length,
    };
  };
  const measure = (list, fn) => list.map((t) => ({ id: t.id, seconds: fn(t) })).filter((m) => m.seconds !== null);
  const rows = SLA_STAGES.map((s) => row(s.key, s.label, limit([s.key], 'eta'), limit([s.key], 'esc1'), measure(trips, (t) => stageSeconds(t, s))));
  for (const [withEquipment, suffix] of [[false, 'without equipment'], [true, 'with equipment']]) {
    const list = trips.filter((t) => Boolean(t.equipment_type_id) === withEquipment);
    const extra = withEquipment ? ['equipment'] : [];
    rows.push(row(`attend_${withEquipment}`, `Time to attend, ${suffix}`, limit([...ATTEND, ...extra], 'eta'), limit([...ATTEND, ...extra], 'esc1'), measure(list, (t) => secondsBetween(t.queued_at, t.pickup_at))));
    rows.push(row(`complete_${withEquipment}`, `Time to complete, ${suffix}`, limit([...COMPLETE, ...extra], 'eta'), limit([...COMPLETE, ...extra], 'esc1'), measure(list, (t) => secondsBetween(t.queued_at, t.completed_at))));
  }
  return rows;
}

/** Running stage of an open trip: which SLA stage it is in and for how long. */
export function currentStage(trip, now) {
  const stage = SLA_STAGES.find((s) => s.waiting.includes(trip.status) && (s.key === 'equipment' ? trip.equipment_type_id : true) && !trip[s.to]);
  if (!stage) return null;
  return { stage, seconds: secondsBetween(startOf(trip, stage), now) ?? 0 };
}

/** 0 = past ETA, 1-3 = escalation level, null = on time. */
export const delayLevel = (seconds, limits) => {
  if (!limits) return null;
  const minutes = seconds / 60;
  const reached = ['eta', 'esc1', 'esc2', 'esc3'].filter((k) => minutes > limits[k]).length;
  return reached ? reached - 1 : null;
};
