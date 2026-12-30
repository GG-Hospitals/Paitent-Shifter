export const CATEGORIES = ['patient', 'generic'];

// The journey of a trip. `column` is the timestamp set when a stage is reached.
export const STAGES = [
  { status: 'booked', column: 'booked_at', label: 'Booked' },
  { status: 'assigned', column: 'assigned_at', label: 'Transporter assigned' },
  { status: 'accepted', column: 'accepted_at', label: 'Accepted' },
  { status: 'equipment_collected', column: 'equipment_at', label: 'Equipment collected' },
  { status: 'at_pickup', column: 'pickup_at', label: 'Reached pickup' },
  { status: 'in_transit', column: 'started_at', label: 'Transport started' },
  { status: 'at_destination', column: 'arrived_at', label: 'Reached destination' },
  { status: 'completed', column: 'completed_at', label: 'Completed' },
];
export const ACTIVE = ['assigned', 'accepted', 'equipment_collected', 'at_pickup', 'in_transit', 'at_destination'];

export const STATUS_GROUPS = {
  pending: ['booked'],
  in_progress: ACTIVE,
  completed: ['completed'],
  cancelled: ['cancelled'],
  postponed: ['postponed'],
};

// Service-level stages: what is timed, between which columns, and which status is waiting on it.
export const SLA_STAGES = [
  { key: 'assignment', label: 'Assignment', from: 'queued_at', to: 'assigned_at', waiting: ['booked'], delay: 'Delay in assigning a transporter' },
  { key: 'acceptance', label: 'Acceptance', from: 'assigned_at', to: 'accepted_at', waiting: ['assigned'], delay: 'Delay in accepting the trip' },
  { key: 'equipment', label: 'Equipment collection', from: 'accepted_at', to: 'equipment_at', waiting: ['accepted'], equipmentOnly: true, delay: 'Delay in collecting equipment' },
  { key: 'reach_pickup', label: 'Reaching pickup', from: 'equipment_at|accepted_at', to: 'pickup_at', waiting: ['accepted', 'equipment_collected'], delay: 'Delay in reaching pickup' },
  { key: 'wait_pickup', label: 'Waiting at pickup', from: 'pickup_at', to: 'started_at', waiting: ['at_pickup'], delay: 'Delay at pickup' },
  { key: 'transport', label: 'Transport time', from: 'started_at', to: 'arrived_at', waiting: ['in_transit'], delay: 'Transport is taking too long' },
  { key: 'wait_destination', label: 'Waiting at destination', from: 'arrived_at', to: 'completed_at', waiting: ['at_destination'], delay: 'Delay at destination' },
];
