import { Bell, BriefcaseMedical, ChartColumn, ChartLine, Coffee, FileText, SprayCan, MapPin, Package, Settings, Star, Users } from 'lucide-react';

// The sidebar. `needs` lists privileges; any one of them shows the item.
export const NAVIGATION = [
  { label: 'Dashboards', icon: ChartLine, needs: ['dashboards:view'], items: [
    { to: '/dashboards/live', label: 'Live dashboard' }, { to: '/dashboards/status', label: 'Live status' }, { to: '/dashboards/performance', label: 'Hospital performance' }, { to: '/dashboards/equipment', label: 'Equipment' },
    { to: '/dashboards/availability', label: 'Transporter availability' }, { to: '/dashboards/transporters', label: 'Transporter performance' }, { to: '/dashboards/desks', label: 'Desk performance' },
  ] },
  { label: 'Achievers', icon: Star, needs: ['achievers:view'], items: [{ to: '/achievers/transporters', label: 'Transporters' }, { to: '/achievers/desks', label: 'Desks' }] },
  { label: 'Notifications', icon: Bell, needs: ['notifications:view'], to: '/notifications' },
  { label: 'Location info', icon: MapPin, needs: ['crew:view'], to: '/locations' },
  { label: 'Patient transports', icon: BriefcaseMedical, needs: ['patient_trips:view'], to: '/transports/patient' },
  { label: 'Generic transports', icon: Package, needs: ['generic_trips:view'], to: '/transports/generic' },
  { label: 'Crew on duty', icon: Users, needs: ['crew:view'], to: '/crew' },
  { label: 'Break management', icon: Coffee, needs: ['breaks:view'], to: '/breaks' },
  { label: 'Analytics', icon: ChartColumn, needs: ['reports:view'], items: [{ to: '/analytics/cancellations', label: 'Cancellation reasons' }, { to: '/analytics/bookings', label: 'Booking pattern' }] },
  { label: 'Cleaning', icon: SprayCan, needs: ['cleaning:scan', 'cleaning:view', 'cleaning:manage'], items: [
    { to: '/cleaning/scan', label: 'Scan room QR', needs: ['cleaning:scan'] }, { to: '/cleaning/records', label: 'Checklist records', needs: ['cleaning:view'] },
    { to: '/cleaning/qr', label: 'Room QR codes', needs: ['cleaning:manage'] }, { to: '/cleaning/checklist', label: 'Checklist items', needs: ['cleaning:manage'] },
  ] },
  { label: 'Reports', icon: FileText, needs: ['reports:view'], dynamic: 'reports', items: [] },
  { label: 'Administration', icon: Settings, items: [
    { to: '/admin/tasks', label: 'Generic tasks', needs: ['tasks:view'] }, { to: '/admin/schedules', label: 'Scheduler', needs: ['schedules:view'] }, { to: '/admin/equipment', label: 'Equipment', needs: ['equipment:view'] },
    { to: '/admin/transporters', label: 'Transporters', needs: ['transporters:view'] }, { to: '/admin/rules', label: 'Rules', needs: ['rules:view'] }, { to: '/admin/escalations', label: 'Escalations', needs: ['rules:view'] },
    { to: '/admin/routes', label: 'Routes', needs: ['routes:view'] }, { to: '/admin/infrastructure', label: 'Infrastructure', needs: ['locations:view'] }, { to: '/admin/buildings', label: 'Buildings', needs: ['locations:view'] },
    { to: '/admin/floors', label: 'Floors', needs: ['locations:view'] }, { to: '/admin/areas', label: 'Areas', needs: ['locations:view'] }, { to: '/admin/devices', label: 'Devices', needs: ['devices:view'] }, { to: '/admin/tags', label: 'Tags', needs: ['tags:view'] },
    { to: '/admin/departments', label: 'Departments', needs: ['departments:view'] }, { to: '/admin/roles', label: 'Roles', needs: ['roles:view'] }, { to: '/admin/users', label: 'Users', needs: ['users:view'] }, { to: '/admin/consents', label: 'Consent records', needs: ['consents:view'] },
  ] },
];

/** The Reports group lists every report from the server, under its heading. */
const reportItems = (reports) => [
  ...[...Map.groupBy(reports, (r) => r.group)].flatMap(([group, list]) => [{ heading: group }, ...list.map((r) => ({ to: `/reports/${r.key}`, label: r.title }))]),
];

/** The menu a user may see; groups with nothing left are dropped. */
export const visibleNavigation = (can, reports = []) => NAVIGATION
  .filter((n) => !n.needs || can(...n.needs))
  .map((n) => (n.dynamic === 'reports' ? { ...n, items: reportItems(reports) } : n))
  .map((n) => (n.items ? { ...n, items: n.items.filter((i) => !i.needs || can(...i.needs)) } : n))
  .filter((n) => n.to || n.items.length);
