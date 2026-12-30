import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Empty } from '../components/ui/index.jsx';
import { visibleNavigation } from '../config/navigation.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AppLayout } from '../layouts/AppLayout.jsx';

// Each screen is loaded when it is first opened. [path, privileges, screen]
const SCREENS = [
  ['dashboards/live', ['dashboards:view'], lazy(() => import('../pages/dashboards/LiveDashboard.jsx'))],
  ['dashboards/status', ['dashboards:view'], lazy(() => import('../pages/dashboards/LiveStatus.jsx'))],
  ['dashboards/performance', ['dashboards:view'], lazy(() => import('../pages/dashboards/HospitalPerformance.jsx'))],
  ['dashboards/equipment', ['dashboards:view'], lazy(() => import('../pages/dashboards/EquipmentDashboard.jsx'))],
  ['dashboards/availability', ['dashboards:view'], lazy(() => import('../pages/dashboards/TransporterAvailability.jsx'))],
  ['dashboards/transporters', ['dashboards:view'], lazy(() => import('../pages/dashboards/TransporterPerformance.jsx'))],
  ['dashboards/desks', ['dashboards:view'], lazy(() => import('../pages/dashboards/DeskPerformance.jsx'))],
  ['achievers/transporters', ['achievers:view'], lazy(() => import('../pages/achievers/TransporterAchievers.jsx'))],
  ['achievers/desks', ['achievers:view'], lazy(() => import('../pages/achievers/DeskAchievers.jsx'))],
  ['notifications', ['notifications:view'], lazy(() => import('../pages/notifications/Movements.jsx'))],
  ['locations', ['crew:view'], lazy(() => import('../pages/crew/LocationInfo.jsx'))],
  ['transports/patient', ['patient_trips:view'], lazy(() => import('../pages/transports/PatientTransports.jsx'))],
  ['transports/generic', ['generic_trips:view'], lazy(() => import('../pages/transports/GenericTransports.jsx'))],
  ['crew', ['crew:view'], lazy(() => import('../pages/crew/CrewOnDuty.jsx'))],
  ['breaks', ['breaks:view'], lazy(() => import('../pages/crew/BreakManagement.jsx'))],
  ['analytics/cancellations', ['reports:view'], lazy(() => import('../pages/analytics/CancellationReasons.jsx'))],
  ['analytics/bookings', ['reports:view'], lazy(() => import('../pages/analytics/BookingPattern.jsx'))],
  ['reports', ['reports:view'], lazy(() => import('../pages/analytics/Reports.jsx'))],
  ['reports/:key', ['reports:view'], lazy(() => import('../pages/analytics/Report.jsx'))],
  ['cleaning/scan', ['cleaning:scan'], lazy(() => import('../pages/cleaning/ScanRoom.jsx'))],
  ['cleaning/records', ['cleaning:view'], lazy(() => import('../pages/cleaning/CleaningRecords.jsx'))],
  ['cleaning/qr', ['cleaning:manage'], lazy(() => import('../pages/administration/RoomQr.jsx'))],
  ['cleaning/checklist', ['cleaning:manage'], lazy(() => import('../pages/administration/CleaningChecklist.jsx'))],
  ['admin/rules', ['rules:view'], lazy(() => import('../pages/administration/Rules.jsx'))],
  ['admin/escalations', ['rules:view'], lazy(() => import('../pages/administration/Escalations.jsx'))],
  ['admin/infrastructure', ['locations:view'], lazy(() => import('../pages/administration/Infrastructure.jsx'))],
  ['admin/roles', ['roles:view'], lazy(() => import('../pages/administration/Roles.jsx'))],
  ['admin/tasks', ['tasks:view'], lazy(() => import('../pages/administration/GenericTasks.jsx'))],
  ['admin/schedules', ['schedules:view'], lazy(() => import('../pages/administration/Scheduler.jsx'))],
  ['admin/equipment', ['equipment:view'], lazy(() => import('../pages/administration/Equipment.jsx'))],
  ['admin/transporters', ['transporters:view'], lazy(() => import('../pages/administration/Transporters.jsx'))],
  ['admin/routes', ['routes:view'], lazy(() => import('../pages/administration/TransportRoutes.jsx'))],
  ['admin/buildings', ['locations:view'], lazy(() => import('../pages/administration/Buildings.jsx'))],
  ['admin/floors', ['locations:view'], lazy(() => import('../pages/administration/Floors.jsx'))],
  ['admin/areas', ['locations:view'], lazy(() => import('../pages/administration/Areas.jsx'))],
  ['admin/devices', ['devices:view'], lazy(() => import('../pages/administration/Devices.jsx'))],
  ['admin/tags', ['tags:view'], lazy(() => import('../pages/administration/Tags.jsx'))],
  ['admin/departments', ['departments:view'], lazy(() => import('../pages/administration/Departments.jsx'))],
  ['admin/users', ['users:view'], lazy(() => import('../pages/administration/Users.jsx'))],
  ['admin/consents', ['consents:view'], lazy(() => import('../pages/administration/ConsentRecords.jsx'))],
];

export function AppRoutes() {
  const { can } = useAuth();
  const first = visibleNavigation(can)[0];
  const home = first?.to ?? first?.items[0].to;
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={home ? <Navigate to={home} replace /> : <Empty title="No screens yet">Ask an administrator to give your role access.</Empty>} />
        {SCREENS.map(([path, needs, Screen]) => <Route key={path} path={path} element={can(...needs) ? <Screen /> : <Empty title="You do not have access to this screen" />} />)}
        <Route path="analytics/reports" element={<Navigate to="/reports" replace />} />
        <Route path="*" element={<Empty title="Page not found" />} />
      </Route>
    </Routes>
  );
}
