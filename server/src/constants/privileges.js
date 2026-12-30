// Every permission a role can hold, grouped the way the Roles screen shows them.
const actions = (...list) => list;

export const PRIVILEGE_GROUPS = [
  { group: 'Dashboards', modules: [
    { key: 'dashboards', label: 'Dashboards', actions: actions('view') },
    { key: 'achievers', label: 'Achievers', actions: actions('view') },
    { key: 'reports', label: 'Reports and analytics', actions: actions('view') },
  ] },
  { group: 'Transport', modules: [
    { key: 'patient_trips', label: 'Patient transports', actions: actions('view', 'book', 'assign', 'update', 'postpone', 'cancel') },
    { key: 'generic_trips', label: 'Generic transports', actions: actions('view', 'book', 'assign', 'update', 'postpone', 'cancel') },
    { key: 'booking_control', label: 'Trip booking switch', actions: actions('update') },
    { key: 'notifications', label: 'Delay notifications', actions: actions('view', 'acknowledge') },
  ] },
  { group: 'Housekeeping', modules: [
    { key: 'cleaning', label: 'Room cleaning checklists', actions: actions('view', 'scan', 'manage') },
  ] },
  { group: 'Crew', modules: [
    { key: 'crew', label: 'Crew on duty', actions: actions('view', 'manage', 'phone') },
    { key: 'shifts', label: 'Shifts and roster', actions: actions('view', 'edit', 'delete') },
    { key: 'breaks', label: 'Breaks', actions: actions('view', 'approve', 'cancel') },
  ] },
  { group: 'Administration', modules: [
    { key: 'tasks', label: 'Generic tasks', actions: actions('view', 'edit', 'delete') },
    { key: 'schedules', label: 'Scheduler', actions: actions('view', 'edit', 'delete') },
    { key: 'equipment', label: 'Equipment', actions: actions('view', 'edit', 'delete') },
    { key: 'transporters', label: 'Transporters', actions: actions('view', 'edit', 'delete') },
    { key: 'rules', label: 'Rules and escalations', actions: actions('view', 'edit') },
    { key: 'routes', label: 'Routes', actions: actions('view', 'edit', 'delete') },
    { key: 'locations', label: 'Buildings, floors and areas', actions: actions('view', 'edit', 'delete') },
    { key: 'devices', label: 'Devices', actions: actions('view', 'edit', 'delete') },
    { key: 'tags', label: 'Tags', actions: actions('view', 'edit', 'delete') },
    { key: 'departments', label: 'Departments', actions: actions('view', 'edit', 'delete') },
    { key: 'roles', label: 'Roles', actions: actions('view', 'edit', 'delete') },
    { key: 'users', label: 'Users', actions: actions('view', 'edit', 'delete') },
    { key: 'consents', label: 'Consent records', actions: actions('view') },
  ] },
];

export const ALL_PRIVILEGES = PRIVILEGE_GROUPS.flatMap((g) => g.modules.flatMap((m) => m.actions.map((a) => `${m.key}:${a}`)));
