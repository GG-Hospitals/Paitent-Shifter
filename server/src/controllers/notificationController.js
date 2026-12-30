import { z } from 'zod';
import { query } from '../config/database.js';
import { assertCategory } from '../services/settingsService.js';
import { conflict } from '../utils/httpError.js';
import { readRange } from '../utils/time.js';

export async function list(req, res) {
  const category = assertCategory(req.query.category);
  const { from, to } = readRange(req.query);
  const state = { open: 'AND n.acknowledged_at IS NULL', done: 'AND n.acknowledged_at IS NOT NULL' }[req.query.state] ?? '';
  res.json(await query(
    `SELECT n.id, n.trip_id, n.stage, n.level, n.message, n.created_at, n.acknowledged_at, n.remarks, u.name AS acknowledged_by, r.name AS escalated_to, o.name AS origin, d.name AS destination
     FROM notifications n JOIN trips t ON t.id = n.trip_id JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id
     LEFT JOIN users u ON u.id = n.acknowledged_by LEFT JOIN escalation_matrix m ON m.category = t.category AND m.level = n.level LEFT JOIN roles r ON r.id = m.role_id
     WHERE t.category = ? AND n.created_at >= ? AND n.created_at <= ? ${state} ORDER BY n.created_at DESC, n.id DESC LIMIT 200`, [category, from, to]));
}

export async function acknowledge(req, res) {
  const { remarks } = z.object({ remarks: z.string().trim().max(300).nullish() }).parse(req.body ?? {});
  const { affectedRows } = await query('UPDATE notifications SET acknowledged_by = ?, acknowledged_at = ?, remarks = ? WHERE id = ? AND acknowledged_at IS NULL', [req.user.id, new Date(), remarks || null, req.params.id]);
  if (!affectedRows) throw conflict('This notification was already acknowledged');
  res.status(204).end();
}
