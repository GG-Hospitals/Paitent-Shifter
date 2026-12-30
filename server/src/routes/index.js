import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import * as admin from '../controllers/adminController.js';
import * as analytics from '../controllers/analyticsController.js';
import * as auth from '../controllers/authController.js';
import * as crew from '../controllers/crewController.js';
import * as dashboard from '../controllers/dashboardController.js';
import * as cleaning from '../controllers/cleaningController.js';
import * as notifications from '../controllers/notificationController.js';
import * as settings from '../controllers/settingsController.js';
import * as trips from '../controllers/tripController.js';
import { allow, requireAuth } from '../middleware/auth.js';

export const api = Router();

const signInLimit = rateLimit({ windowMs: 15 * 60_000, limit: 20, skipSuccessfulRequests: true, message: { message: 'Too many attempts. Try again in 15 minutes' } });

api.get('/health', (_req, res) => res.json({ ok: true }));
api.post('/auth/login', signInLimit, auth.login);

api.use(requireAuth);

api.get('/auth/me', auth.me);
api.post('/auth/logout', auth.logout);
api.post('/auth/password', signInLimit, auth.changePassword);
api.get('/lookups', admin.lookups);

// Dashboards
api.get('/dashboard/live', allow('dashboards:view'), dashboard.live);
api.get('/dashboard/bookings', allow('dashboards:view', 'reports:view'), dashboard.bookings);
api.get('/dashboard/status', allow('dashboards:view'), dashboard.status);
api.get('/dashboard/performance', allow('dashboards:view'), dashboard.performance);
api.get('/dashboard/availability', allow('dashboards:view'), dashboard.availability);
api.get('/dashboard/equipment', allow('dashboards:view'), dashboard.equipment);
api.get('/dashboard/equipment/utilization', allow('dashboards:view'), dashboard.utilisation);
api.get('/dashboard/desk', allow('dashboards:view'), dashboard.desk);
api.get('/achievers/:kind', allow('achievers:view'), dashboard.achieverBoards);

// Trips (each handler checks the patient or generic privilege)
api.get('/trips', trips.list);
api.post('/trips', trips.create);
api.put('/trips/booking/:category', allow('booking_control:update'), trips.toggleBooking);
api.get('/trips/:id', trips.show);
api.post('/trips/:id/assign', trips.assign);
api.post('/trips/:id/advance', trips.advance);
api.post('/trips/:id/cancel', trips.cancel);
api.post('/trips/:id/postpone', trips.postpone);
api.post('/trips/:id/resume', trips.resume);
api.put('/trips/:id/notes', trips.annotate);
api.post('/trips/:id/rating', trips.rate);

api.get('/notifications', allow('notifications:view'), notifications.list);
api.post('/notifications/:id/acknowledge', allow('notifications:acknowledge'), notifications.acknowledge);

// Crew, shifts and breaks
api.get('/crew', allow('crew:view', 'patient_trips:assign', 'generic_trips:assign', 'dashboards:view'), crew.list);
api.get('/crew/overview', allow('crew:view'), crew.overview);
api.get('/crew/sessions', allow('shifts:view'), crew.sessions);
api.get('/crew/roster', allow('shifts:view'), crew.roster);
api.put('/crew/roster', allow('shifts:edit'), crew.setRoster);
api.post('/crew/:id/duty', allow('crew:manage'), crew.startDuty);
api.delete('/crew/:id/duty', allow('crew:manage'), crew.endDuty);
api.get('/breaks', allow('breaks:view'), crew.listBreaks);
api.post('/breaks', allow('breaks:approve'), crew.requestBreak);
api.post('/breaks/:id/approve', allow('breaks:approve'), crew.approveBreak);
api.post('/breaks/:id/end', allow('breaks:approve'), crew.endBreak);
api.post('/breaks/:id/cancel', allow('breaks:cancel'), crew.cancelBreak);

// Room cleaning checklists
api.get('/cleaning/rooms', allow('cleaning:manage'), cleaning.rooms);
api.post('/cleaning/rooms/:areaId/qr', allow('cleaning:manage'), cleaning.createQr);
api.delete('/cleaning/rooms/:areaId/qr', allow('cleaning:manage'), cleaning.deleteQr);
api.put('/cleaning/rooms/:areaId/location', allow('cleaning:manage'), cleaning.setLocation);
api.get('/cleaning/items', allow('cleaning:manage', 'cleaning:scan'), cleaning.items);
api.put('/cleaning/items', allow('cleaning:manage'), cleaning.saveItems);
api.post('/cleaning/scan', allow('cleaning:scan'), cleaning.scan);
api.post('/cleaning/checks', allow('cleaning:scan'), cleaning.submit);
api.get('/cleaning/checks', allow('cleaning:view'), cleaning.checks);
api.get('/cleaning/checks/:id', allow('cleaning:view'), cleaning.checkDetail);

// Analytics
api.get('/analytics/cancellations', allow('reports:view'), analytics.cancellations);
api.get('/reports', allow('reports:view'), analytics.reportList);
api.get('/reports/:key', allow('reports:view'), analytics.report);

// Administration
api.get('/settings', allow('rules:view'), settings.show);
api.put('/settings/:name', allow('rules:edit'), settings.save);
api.get('/sla/:category', allow('rules:view'), settings.showSla);
api.put('/sla/:category', allow('rules:edit'), settings.saveSla);
api.get('/privileges', allow('roles:view'), settings.privileges);
api.get('/infrastructure', allow('locations:view'), admin.infrastructure);
api.get('/admin/:resource', admin.list);
api.post('/admin/:resource', admin.create);
api.put('/admin/:resource/:id', admin.update);
api.delete('/admin/:resource/:id', admin.remove);
