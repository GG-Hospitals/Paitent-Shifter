import * as dashboards from '../services/dashboardService.js';
import { achievers } from '../services/achieverService.js';
import { assertCategory } from '../services/settingsService.js';
import { badRequest } from '../utils/httpError.js';
import { monthRange, readRange, unitDate } from '../utils/time.js';

const optionalCategory = (value) => (value ? assertCategory(value) : undefined);
const day = (value) => {
  if (value && !/^\d{4}-\d\d-\d\d$/.test(value)) throw badRequest('Date must look like 2026-01-31');
  return value || unitDate();
};
const patientType = (value) => (['IP', 'OP'].includes(value) ? value : undefined);

export const live = async (req, res) => res.json(await dashboards.live(assertCategory(req.query.category)));
export const bookings = async (req, res) => res.json(await dashboards.bookings(day(req.query.date), optionalCategory(req.query.category)));
export const status = async (req, res) => res.json(await dashboards.status(optionalCategory(req.query.category)));
export const availability = async (req, res) => res.json(await dashboards.availability(day(req.query.date), req.query.homeAreaId));
export const equipment = async (_req, res) => res.json(await dashboards.equipmentStatus());
export const utilisation = async (req, res) => res.json(await dashboards.equipmentUtilisation(readRange(req.query)));
export const performance = async (req, res) =>
  res.json(await dashboards.performance({ category: assertCategory(req.query.category), patientType: patientType(req.query.patientType), transporterId: req.query.transporterId, ...readRange(req.query) }));
export async function desk(req, res) {
  if (!req.query.areaId) throw badRequest('Choose an area');
  res.json(await dashboards.desk({ areaId: req.query.areaId, category: assertCategory(req.query.category), patientType: patientType(req.query.patientType), ...readRange(req.query) }));
}
export async function achieverBoards(req, res) {
  if (!['transporters', 'desk'].includes(req.params.kind)) throw badRequest('Unknown board');
  res.json(await achievers(req.params.kind, monthRange(req.query.month || undefined)));
}
