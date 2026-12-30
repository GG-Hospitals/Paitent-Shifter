import { query } from '../config/database.js';
import { can } from '../middleware/auth.js';
import { REPORTS } from '../services/reportService.js';
import { toCsv } from '../utils/csv.js';
import { forbidden, notFound } from '../utils/httpError.js';
import { readRange, unitDate } from '../utils/time.js';

/** Cancelled trips by pickup area, each with its breakdown of reasons. */
export async function cancellations(req, res) {
  const { from, to } = readRange(req.query);
  const rows = await query(
    `SELECT a.id, a.name, CONCAT(b.name, ', ', f.name) AS place, p.name AS parent, COALESCE(r.name, 'No reason given') AS reason, t.closed_by, COUNT(*) AS count
     FROM trips t JOIN areas a ON a.id = t.origin_area_id JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id
     LEFT JOIN areas p ON p.id = a.parent_area_id LEFT JOIN reasons r ON r.id = t.reason_id
     WHERE t.status = 'cancelled' AND t.booked_at >= ? AND t.booked_at < ? GROUP BY a.id, reason, t.closed_by ORDER BY a.name, count DESC`, [from, to]);
  res.json([...Map.groupBy(rows, (r) => r.id).values()].map((list) => {
    const count = (who) => list.filter((r) => !who || r.closed_by === who).reduce((n, r) => n + r.count, 0);
    const { id, name, place, parent } = list[0];
    return { id, name, place, parent, desk: count('desk'), transporter: count('transporter'), total: count(), reasons: list.map(({ reason, closed_by, count: n }) => ({ reason, closed_by, count: n })) };
  }));
}

const allowed = (user, report) => !report.needs || can(user, report.needs);
export const reportList = (req, res) => res.json(REPORTS.filter((r) => allowed(req.user, r)).map(({ key, group, title, noDates }) => ({ key, group, title, noDates: Boolean(noDates) })));

export async function report(req, res) {
  const found = REPORTS.find((r) => r.key === req.params.key);
  if (!found) throw notFound('Unknown report');
  if (!allowed(req.user, found)) throw forbidden();
  const { columns, rows } = await found.run(readRange(req.query));
  if (req.query.format === 'csv') return res.type('text/csv').attachment(`${found.key}-${unitDate()}.csv`).send(toCsv(columns, rows));
  return res.json({ columns, total: rows.length, rows: rows.slice(0, 50).map((r) => Object.fromEntries(columns.map((c) => [c.key, r[c.key] ?? null]))) });
}
