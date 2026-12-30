import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query, queryOne, transaction } from '../config/database.js';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { readRange } from '../utils/time.js';

export const QR_PREFIX = 'PORTERDESK-ROOM:';
const TICKET_MINUTES = 60;

const metres = (a, b) => {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};
const position = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(100000).nullish() });
const wifiList = z.array(z.object({ bssid: z.string().min(11).max(20), rssi: z.number().min(-120).max(0) })).max(80);
const normal = (list) => {
  const best = new Map();
  for (const { bssid, rssi } of list) { const id = bssid.toLowerCase(); if (!best.has(id) || best.get(id) < rssi) best.set(id, rssi); }
  return [...best].map(([bssid, rssi]) => ({ bssid, rssi })).sort((a, b) => b.rssi - a.rssi);
};
/** Same floor and room: most of the strongest access points seen when the room was set are strongest here too. */
const sameWifi = (saved, seen) => {
  const strongest = saved.slice(0, 5).map((a) => a.bssid);
  const nearby = new Set(seen.map((a) => a.bssid));
  const top = seen.slice(0, 4).map((a) => a.bssid);
  return strongest.filter((b) => nearby.has(b)).length >= Math.min(3, strongest.length) && top.includes(saved[0].bssid);
};

const roomBy = (where, params) => queryOne(
  `SELECT a.id, a.name, a.code, CONCAT(b.name, ', ', f.name) AS place FROM areas a JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id WHERE ${where}`, params);
const activeItems = () => query('SELECT id, label FROM cleaning_items WHERE active = TRUE ORDER BY sort_order, id');

// ---- Managing QR codes and the checklist
export async function rooms(_req, res) {
  const rows = await query(
    `SELECT a.id, a.name, a.code, CONCAT(b.name, ', ', f.name) AS place, q.token, q.created_at AS qr_created_at, l.set_at AS location_set_at, (w.area_id IS NOT NULL) AS has_wifi
     FROM areas a JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id LEFT JOIN room_qr q ON q.area_id = a.id LEFT JOIN room_location l ON l.area_id = a.id LEFT JOIN room_wifi w ON w.area_id = a.id
     WHERE a.is_pool = FALSE ORDER BY b.name, f.name, a.name`);
  res.json(rows.map(({ token, ...r }) => ({ ...r, payload: token ? QR_PREFIX + token : null })));
}

/** Creates the QR for one room, or replaces it (the old printed code stops working). */
export async function createQr(req, res) {
  const room = await roomBy('a.id = ?', [req.params.areaId]);
  if (!room) throw notFound('Room not found');
  const token = randomBytes(15).toString('base64url');
  await query('INSERT INTO room_qr (area_id, token, created_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE token = VALUES(token), created_by = VALUES(created_by), created_at = CURRENT_TIMESTAMP', [room.id, token, req.user.name]);
  res.status(201).json({ ...room, payload: QR_PREFIX + token });
}

export async function deleteQr(req, res) {
  await query('DELETE FROM room_qr WHERE area_id = ?', [req.params.areaId]);
  res.status(204).end();
}

/** An administrator standing in the room saves its position. */
export async function setLocation(req, res) {
  const p = position.parse(req.body);
  if (p.accuracy == null || p.accuracy > 20) throw badRequest(`The GPS signal is not exact enough (${Math.round(p.accuracy ?? 0)} m). Wait a moment, move near a window and try again`);
  const room = await roomBy('a.id = ?', [req.params.areaId]);
  if (!room) throw notFound('Room not found');
  await query('INSERT INTO room_location (area_id, latitude, longitude, accuracy_m, set_by) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE latitude = VALUES(latitude), longitude = VALUES(longitude), accuracy_m = VALUES(accuracy_m), set_by = VALUES(set_by), set_at = CURRENT_TIMESTAMP', [room.id, p.lat, p.lng, p.accuracy, req.user.name]);
  await query('DELETE FROM room_wifi WHERE area_id = ?', [room.id]);
  res.json({ ok: true });
}

export const items = async (_req, res) => res.json(await activeItems());

export async function saveItems(req, res) {
  const { labels } = z.object({ labels: z.array(z.string().trim().min(1).max(200)).min(1).max(60) }).parse(req.body);
  await transaction(async (conn) => {
    await query('UPDATE cleaning_items SET active = FALSE', [], conn);
    for (const [index, label] of labels.entries()) await query('INSERT INTO cleaning_items (label, sort_order) VALUES (?, ?)', [label, index], conn);
  });
  res.json(await activeItems());
}

// ---- Scanning
/** A scan only counts when the phone is at the room, so a photo of the QR scanned elsewhere is refused. */
async function assertAtRoom(room, here) {
  if (!env.cleaningRequireLocation) return;
  const saved = await queryOne('SELECT latitude, longitude FROM room_location WHERE area_id = ?', [room.id]);
  if (!saved) throw badRequest(`The location of room ${room.name} has not been set. Ask an administrator to set it`);
  if (!here) throw badRequest('Turn on your phone location and allow it for Patient Shifter, then scan again');
  const away = metres({ lat: saved.latitude, lng: saved.longitude }, here);
  if ((here.accuracy ?? 999) > 40) throw badRequest('Your location is not exact enough yet. Wait a few seconds and scan again');
  if (away - (here.accuracy ?? 0) / 2 > env.cleaningRadiusMeters) throw badRequest(`You are not at room ${room.name}. Scan the QR code on the room itself`);
}

/** The phone sends what the camera read. We answer with the room, its checklist and a short-lived ticket. */
export async function scan(req, res) {
  const { payload, position: here } = z.object({ payload: z.string().trim().min(1).max(200), position: position.nullish() }).parse(req.body);
  if (!payload.startsWith(QR_PREFIX)) throw badRequest('This is not a Patient Shifter room QR code');
  const found = await queryOne('SELECT area_id FROM room_qr WHERE token = ?', [payload.slice(QR_PREFIX.length)]);
  if (!found) throw badRequest('This QR code is no longer valid. Ask for a new one');
  const room = await roomBy('a.id = ?', [found.area_id]);
  await assertAtRoom(room, here);
  const list = await activeItems();
  if (!list.length) throw badRequest('No checklist has been set up yet');
  const ticket = jwt.sign({ a: room.id, u: req.user.id, t: Date.now() }, env.jwtSecret, { expiresIn: `${TICKET_MINUTES}m` });
  res.json({ room, items: list, ticket });
}

export async function submit(req, res) {
  const body = z.object({
    ticket: z.string(), notes: z.string().trim().max(500).nullish(),
    items: z.array(z.object({ id: z.number().int(), done: z.boolean(), remarks: z.string().trim().max(300).nullish() })).min(1),
  }).parse(req.body);
  let claims;
  try { claims = jwt.verify(body.ticket, env.jwtSecret); } catch { throw badRequest('This scan has expired. Scan the room QR code again'); }
  if (claims.u !== req.user.id) throw badRequest('This scan belongs to another user');
  const template = await activeItems();
  const answers = new Map(body.items.map((i) => [i.id, i]));
  if (template.some((t) => !answers.has(t.id))) throw badRequest('Answer every checklist item');
  const id = await transaction(async (conn) => {
    const { insertId } = await query('INSERT INTO cleaning_checks (area_id, user_id, scanned_at, submitted_at, notes) VALUES (?, ?, ?, ?, ?)', [claims.a, req.user.id, new Date(claims.t), new Date(), body.notes || null], conn);
    await conn.query('INSERT INTO cleaning_check_items (check_id, label, done, remarks) VALUES ?', [template.map((t) => [insertId, t.label, answers.get(t.id).done, answers.get(t.id).remarks || null])]);
    return insertId;
  });
  res.status(201).json({ id });
}

// ---- Records
export async function checks(req, res) {
  const { from, to } = readRange(req.query);
  const rows = await query(
    `SELECT c.id, c.submitted_at, c.scanned_at, c.notes, a.name AS room, CONCAT(b.name, ', ', f.name) AS place, u.name AS cleaner,
       SUM(i.done) AS done, COUNT(i.id) AS total
     FROM cleaning_checks c JOIN areas a ON a.id = c.area_id JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id JOIN users u ON u.id = c.user_id
     JOIN cleaning_check_items i ON i.check_id = c.id WHERE c.submitted_at >= ? AND c.submitted_at <= ? GROUP BY c.id ORDER BY c.submitted_at DESC LIMIT 300`, [from, to]);
  res.json(rows.map((r) => ({ ...r, done: Number(r.done), total: Number(r.total) })));
}

export async function checkDetail(req, res) {
  const check = await queryOne('SELECT c.id, c.submitted_at, c.notes, a.name AS room, u.name AS cleaner FROM cleaning_checks c JOIN areas a ON a.id = c.area_id JOIN users u ON u.id = c.user_id WHERE c.id = ?', [req.params.id]);
  if (!check) throw notFound('Record not found');
  res.json({ ...check, items: (await query('SELECT label, done, remarks FROM cleaning_check_items WHERE check_id = ? ORDER BY id', [check.id])).map((i) => ({ ...i, done: Boolean(i.done) })) });
}
