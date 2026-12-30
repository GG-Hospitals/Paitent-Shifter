// Runs against a real MySQL database, which it WIPES. Set TEST_DB_NAME to enable:
//   TEST_DB_NAME=porterdesk_test npm test
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const enabled = Boolean(process.env.TEST_DB_NAME);
let base, server, pool, query, tick;

const session = async (email) => {
  const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'test-password-1' }) });
  assert.equal(res.status, 200);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const text = await r.text();
    return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
  };
};

before(async () => {
  if (!enabled) return;
  // Read .env without loading src/config/env.js, which would lock in the real database name.
  dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });
  if (process.env.DB_NAME === process.env.TEST_DB_NAME) throw new Error('TEST_DB_NAME must differ from DB_NAME, because this database is wiped');
  Object.assign(process.env, { DB_NAME: process.env.TEST_DB_NAME, SEED_ADMIN_EMAIL: 'admin@example.com', SEED_ADMIN_PASSWORD: 'test-password-1', JOBS_ENABLED: 'false', NODE_ENV: 'test' });
  const { migrate } = await import('../src/db/migrate.js');
  const { seed } = await import('../src/db/seed.js');
  ({ pool, query } = await import('../src/config/database.js'));
  ({ tick } = await import('../src/jobs/dispatcher.js'));
  const { name } = (await query('SELECT DATABASE() AS name'))[0];
  assert.equal(name, process.env.TEST_DB_NAME);
  await migrate({ fresh: true });
  await seed(new Date());
  const { app } = await import('../src/app.js');
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => { server?.close(); await pool?.end(); });

const it = (name, fn) => test(name, { skip: !enabled && 'set TEST_DB_NAME to run' }, fn);
const areaIds = async (...names) => Promise.all(names.map(async (n) => (await query('SELECT id FROM areas WHERE name = ?', [n]))[0].id));

it('rejects anonymous and wrong-password requests', async () => {
  assert.equal((await fetch(`${base}/trips?category=patient`)).status, 401);
  const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.com', password: 'nope' }) });
  assert.equal(res.status, 401);
});

it('every screen loads for an administrator', async () => {
  const api = await session('admin@example.com');
  const [ward] = await areaIds('Ward N1');
  const paths = ['/auth/me', '/lookups', '/dashboard/live?category=patient', '/dashboard/bookings', '/dashboard/status', '/dashboard/status?category=generic', '/dashboard/performance?category=patient', '/dashboard/performance?category=generic&transporterId=1',
    '/dashboard/availability', '/dashboard/availability?homeAreaId=3', '/dashboard/equipment', '/dashboard/equipment/utilization', `/dashboard/desk?category=patient&areaId=${ward}`, '/achievers/transporters', '/achievers/desk',
    '/trips?category=patient', '/trips?category=generic&view=incoming&group=completed&search=1', '/notifications?category=patient', '/crew', '/crew/overview', '/crew/sessions', '/crew/roster', '/breaks', '/analytics/cancellations',
    '/reports', '/settings', '/sla/patient', '/privileges', '/infrastructure',
    ...['departments', 'buildings', 'floors', 'areas', 'devices', 'tags', 'transporters', 'equipment-types', 'equipment', 'tasks', 'reasons', 'routes', 'schedules', 'shifts', 'consents', 'users', 'roles'].map((r) => `/admin/${r}?search=a&sort=name&order=desc`)];
  for (const path of paths) assert.equal((await api('GET', path)).status, 200, path);
  for (const { key } of (await api('GET', '/reports')).body) {
    assert.equal((await api('GET', `/reports/${key}`)).status, 200, key);
    assert.equal((await api('GET', `/reports/${key}?format=csv`)).status, 200, key);
  }
});

it('a trip goes from booking to completion', async () => {
  const api = await session('admin@example.com');
  await query("UPDATE trips SET status = 'completed' WHERE status NOT IN ('completed', 'cancelled')");
  await query('INSERT INTO duty_sessions (transporter_id, login_at) SELECT id, UTC_TIMESTAMP() FROM transporters WHERE id NOT IN (SELECT transporter_id FROM (SELECT transporter_id FROM duty_sessions WHERE logout_at IS NULL) x)');
  await query("UPDATE breaks SET status = 'ended', ended_at = UTC_TIMESTAMP() WHERE status = 'active'");
  const [from, to] = await areaIds('Ward N1', 'CT Scan');
  const booking = { category: 'patient', patient_type: 'IP', patient_name: 'Test Person', origin_area_id: from, destination_area_id: to, equipment_type_id: 1 };
  assert.equal((await api('POST', '/trips', { ...booking, patient_name: '' })).status, 400);
  assert.equal((await api('POST', '/trips', { ...booking, destination_area_id: from })).status, 400);
  const { body: trip, status } = await api('POST', '/trips', booking);
  assert.equal(status, 201);

  await tick();
  const assigned = (await api('GET', `/trips/${trip.id}`)).body;
  assert.equal(assigned.status, 'assigned');
  assert.equal(assigned.transporters.length, 1);

  // The same transporter cannot take a second trip.
  const { body: second } = await api('POST', '/trips', { ...booking, patient_name: 'Second Person' });
  assert.equal((await api('POST', `/trips/${second.id}/assign`, { transporter_ids: [assigned.transporters[0].id] })).status, 409);
  assert.equal((await api('DELETE', `/crew/${assigned.transporters[0].id}/duty`)).status, 409);

  for (const expected of ['accepted', 'equipment_collected', 'at_pickup', 'in_transit', 'at_destination', 'completed']) assert.equal((await api('POST', `/trips/${trip.id}/advance`)).body.status, expected);
  assert.equal((await api('POST', `/trips/${trip.id}/advance`)).status, 409);
  assert.equal((await api('POST', `/trips/${trip.id}/rating`, { side: 'origin', rating: 5 })).body.rating_origin, 5);

  const [{ id: reason }] = await query("SELECT id FROM reasons WHERE kind = 'postpone' LIMIT 1");
  const later = new Date(Date.now() + 3_600_000).toISOString();
  assert.equal((await api('POST', `/trips/${second.id}/postpone`, { reason_id: reason, until: later })).body.status, 'postponed');
  assert.equal((await api('POST', `/trips/${second.id}/resume`)).body.status, 'booked');
  assert.equal((await api('POST', `/trips/${second.id}/advance`, { from: 'assigned' })).status, 409);
});

it('two desks assigning the same transporter at once cannot both win', async () => {
  const api = await session('admin@example.com');
  const [from, to] = await areaIds('Ward N2', 'MRI');
  const booking = { category: 'patient', patient_type: 'IP', patient_name: 'Race', origin_area_id: from, destination_area_id: to };
  const [a, b] = [(await api('POST', '/trips', booking)).body, (await api('POST', '/trips', booking)).body];
  const free = (await api('GET', '/crew')).body.find((c) => c.state === 'available' && c.handles_patient);
  const results = await Promise.all([a, b].map((t) => api('POST', `/trips/${t.id}/assign`, { transporter_ids: [free.id] })));
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
});

it('late trips raise one alert per level', async () => {
  const api = await session('admin@example.com');
  const [from, to] = await areaIds('Ward S1', 'MRI');
  await api('PUT', '/settings/automation', { autoAssign: false, appointmentWindowMinutes: 10 });
  const { body: trip } = await api('POST', '/trips', { category: 'patient', patient_type: 'IP', patient_name: 'Late', origin_area_id: from, destination_area_id: to });
  await query('UPDATE trips SET queued_at = queued_at - INTERVAL 12 MINUTE, booked_at = booked_at - INTERVAL 12 MINUTE WHERE id = ?', [trip.id]);
  await tick();
  await tick();
  const alerts = await query('SELECT * FROM notifications WHERE trip_id = ?', [trip.id]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].level, 1);
  assert.equal((await api('POST', `/notifications/${alerts[0].id}/acknowledge`, { remarks: 'Called' })).status, 204);
  assert.equal((await api('POST', `/notifications/${alerts[0].id}/acknowledge`)).status, 409);
});

it('roles are enforced', async () => {
  const viewer = await session('viewer@example.com');
  assert.equal((await viewer('GET', '/trips?category=patient')).status, 200);
  assert.equal((await viewer('POST', '/trips', { category: 'patient' })).status, 403);
  assert.equal((await viewer('GET', '/admin/users')).status, 403);
  assert.equal((await viewer('DELETE', '/admin/departments/1')).status, 403);
  assert.equal((await viewer('GET', '/admin/constructor')).status, 404);
  const desk = await session('ward.n1@example.com');
  const [ward] = await areaIds('Ward N1');
  const mine = (await desk('GET', `/trips?category=patient&from=${new Date(Date.now() - 10 * 864e5).toISOString()}&size=100`)).body.rows;
  assert.ok(mine.length && mine.every((t) => t.origin_area_id === ward));
  assert.ok(mine.every((t) => t.transporters.every((c) => !('mobile' in c))));
  const [{ id: other }] = await query("SELECT id FROM trips WHERE category = 'patient' AND origin_area_id <> ? AND destination_area_id <> ? LIMIT 1", [ward, ward]);
  assert.equal((await desk('GET', `/trips/${other}`)).status, 404);
});

it('nobody can grant access they do not have', async () => {
  const admin = await session('admin@example.com');
  const { body: role } = await admin('POST', '/admin/roles', { name: 'User manager', privileges: ['users:view', 'users:edit', 'users:delete', 'roles:view', 'roles:edit'] });
  await admin('POST', '/admin/users', { name: 'Manager', email: 'manager@example.com', role_id: role.id, active: true, password: 'test-password-1' });
  const manager = await session('manager@example.com');
  const user = { name: 'New', email: 'new@example.com', active: true, password: 'long-enough-1' };
  assert.equal((await manager('POST', '/admin/users', { ...user, role_id: 1 })).status, 403);
  assert.equal((await manager('PUT', '/admin/users/1', { ...user, role_id: role.id })).status, 403);
  assert.equal((await manager('PUT', `/admin/roles/${role.id}`, { name: 'User manager', privileges: ['rules:edit'] })).status, 403);
  assert.equal((await manager('POST', '/admin/users', { ...user, role_id: role.id })).status, 201);
  assert.ok(!('password_hash' in (await manager('GET', '/admin/users')).body.rows[0]));
});

it('clear errors for duplicates and records in use', async () => {
  const api = await session('admin@example.com');
  assert.equal((await api('POST', '/admin/departments', { name: 'Nursing' })).status, 409);
  assert.equal((await api('DELETE', '/admin/departments/1')).status, 409);
  assert.equal((await api('PUT', '/sla/patient', { stages: [{ stage: 'transport', eta: 20, esc1: 10, esc2: 30, esc3: 40 }] })).status, 400);
});

it('signing out ends the session', async () => {
  const api = await session('supervisor@example.com');
  assert.equal((await api('POST', '/auth/logout')).status, 204);
  assert.equal((await api('GET', '/auth/me')).status, 401);
});
