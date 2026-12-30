import assert from 'node:assert/strict';
import test from 'node:test';

process.env.DB_USER ??= 'x';
process.env.DB_NAME ??= 'x';
process.env.JWT_SECRET ??= 'unit-test-secret';
const { currentStage, delayLevel, performanceRows, rate, summarise } = await import('../src/services/metricsService.js');
const { topThree } = await import('../src/services/achieverService.js');
const { nextStage } = await import('../src/services/tripService.js');
const { toCsv } = await import('../src/utils/csv.js');

const at = (minutes) => new Date(Date.UTC(2026, 0, 1, 0, minutes));
const sla = Object.fromEntries(['assignment', 'acceptance', 'equipment', 'reach_pickup', 'wait_pickup', 'transport', 'wait_destination'].map((k) => [k, { eta: 5, esc1: 10, esc2: 20, esc3: 30 }]));
Object.assign(sla.acceptance, { eta: 1, esc1: 5 });
Object.assign(sla.transport, { eta: 10, esc1: 20 });
const trip = { id: 7, equipment_type_id: 2, queued_at: at(0), assigned_at: at(4), accepted_at: at(5), equipment_at: at(12), pickup_at: at(15), started_at: at(18), arrived_at: at(40), completed_at: at(42) };

test('stage times, limits and ratings', () => {
  const rows = Object.fromEntries(performanceRows([trip], sla).map((r) => [r.key, r]));
  assert.equal(rows.assignment.avg, 240);
  assert.equal(rows.assignment.rating, 'good');
  assert.equal(rows.equipment.rating, 'warning');
  assert.equal(rows.transport.rating, 'critical');
  assert.equal(rows.attend_true.eta, 16);
  assert.equal(rows.complete_true.timeout, 75);
  assert.equal(rows.complete_true.avg, 42 * 60);
  assert.equal(rows.complete_true.maxTrip, 7);
  assert.equal(rows.complete_false.count, 0);
  assert.equal(rows.complete_false.avg, null);
});

test('unfinished stages are ignored, not counted as zero', () => {
  assert.deepEqual(summarise([null, 10, 20]), { count: 2, min: 10, max: 20, avg: 15 });
  assert.equal(rate(null, 5, 10), null);
});

test('running stage and escalation level', () => {
  const open = { ...trip, status: 'accepted', equipment_at: null, pickup_at: null, started_at: null, arrived_at: null, completed_at: null };
  assert.equal(currentStage(open, at(20)).stage.key, 'equipment');
  assert.equal(currentStage({ ...open, equipment_type_id: null }, at(20)).stage.key, 'reach_pickup');
  assert.equal(delayLevel(4 * 60, sla.assignment), null);
  assert.equal(delayLevel(6 * 60, sla.assignment), 0);
  assert.equal(delayLevel(40 * 60, sla.assignment), 3);
});

test('stage order skips equipment when none is needed', () => {
  assert.equal(nextStage('accepted', true).status, 'equipment_collected');
  assert.equal(nextStage('accepted', false).status, 'at_pickup');
  assert.equal(nextStage('booked', true), null);
  assert.equal(nextStage('completed', true), null);
});

test('ties share a place', () => {
  assert.deepEqual(topThree([['A', 1], ['B', 1], ['C', 2], ['D', 3], ['E', 4]].map(([name, value]) => ({ name, value }))).map((p) => p.names.length), [2, 1, 1]);
});

test('CSV quoting and formula protection', () => {
  assert.equal(toCsv([{ key: 'a', label: 'A' }], [{ a: 'x,"y"' }, { a: '=SUM(1)' }, { a: -5 }]), '\uFEFFA\r\n"x,""y"""\r\n\'=SUM(1)\r\n-5');
});
