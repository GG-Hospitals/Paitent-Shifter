export const STAGES = [
  { status: 'booked', column: 'booked_at', label: 'Booked' },
  { status: 'assigned', column: 'assigned_at', label: 'Assigned' },
  { status: 'accepted', column: 'accepted_at', label: 'Accepted', action: 'Mark accepted' },
  { status: 'equipment_collected', column: 'equipment_at', label: 'Equipment', action: 'Mark equipment collected' },
  { status: 'at_pickup', column: 'pickup_at', label: 'At pickup', action: 'Mark at pickup' },
  { status: 'in_transit', column: 'started_at', label: 'On the way', action: 'Start transport' },
  { status: 'at_destination', column: 'arrived_at', label: 'Arrived', action: 'Mark arrived' },
  { status: 'completed', column: 'completed_at', label: 'Completed', action: 'Complete trip' },
];
export const stagesFor = (trip) => STAGES.filter((s) => s.status !== 'equipment_collected' || trip.equipment_type_id);
export function nextStage(trip) {
  const list = stagesFor(trip);
  const index = list.findIndex((s) => s.status === trip.status);
  return index > 0 ? list[index + 1] ?? null : null;
}
const OPEN = STAGES.slice(1, 7).map((s) => s.status);
export const allowed = {
  assign: (t) => ['booked', 'assigned', 'accepted', 'equipment_collected'].includes(t.status),
  postpone: (t) => ['booked', 'assigned', 'accepted', 'equipment_collected', 'at_pickup'].includes(t.status),
  cancel: (t) => ['booked', 'postponed', ...OPEN].includes(t.status),
};
export const STATUS_TONE = { booked: 'warning', completed: 'good', cancelled: 'critical', postponed: 'violet' };
export const statusLabel = (t) => STAGES.find((s) => s.status === t.status)?.label ?? { cancelled: 'Cancelled', postponed: 'Postponed' }[t.status];
