import { query } from '../config/database.js';

/** Groups ranked rows so equal values share a place; keeps the best three places. */
export function topThree(rows) {
  const places = [];
  for (const { name, value } of rows) {
    const last = places.at(-1);
    if (last && last.value === value) last.names.push(name);
    else if (places.length < 3) places.push({ value, names: [name] });
    else break;
  }
  return places;
}

const byTransporter = (measure, order, extra = '') => ({ from, to }) => query(
  `SELECT p.name, ${measure} AS value FROM trips t JOIN trip_transporters x ON x.trip_id = t.id JOIN transporters p ON p.id = x.transporter_id
   WHERE t.booked_at >= ? AND t.booked_at < ? ${extra} GROUP BY p.id HAVING value IS NOT NULL ORDER BY value ${order}, p.name`, [from, to]);

const byArea = (column, measure, order, extra = '') => ({ from, to }) => query(
  `SELECT a.name, ${measure} AS value FROM trips t JOIN areas a ON a.id = t.${column} WHERE t.booked_at >= ? AND t.booked_at < ? ${extra} GROUP BY a.id HAVING value IS NOT NULL ORDER BY value ${order}, a.name`, [from, to]);

const breakTime = ({ from, to }) => query(
  `SELECT p.name, ROUND(SUM(TIMESTAMPDIFF(SECOND, b.started_at, b.ended_at))) AS value FROM breaks b JOIN transporters p ON p.id = b.transporter_id
   WHERE b.status = 'ended' AND b.started_at >= ? AND b.started_at < ? GROUP BY p.id ORDER BY value, p.name`, [from, to]);

const BOARDS = {
  transporters: [
    ['acceptance', 'Fastest acceptance', 'duration', byTransporter('ROUND(AVG(TIMESTAMPDIFF(SECOND, t.assigned_at, t.accepted_at)))', 'ASC')],
    ['trip_time', 'Most time on trips', 'duration', byTransporter('ROUND(SUM(TIMESTAMPDIFF(SECOND, t.accepted_at, t.completed_at)))', 'DESC')],
    ['trips', 'Most trips completed', 'number', byTransporter('COUNT(*)', 'DESC', "AND t.status = 'completed'")],
    ['break_time', 'Least time on break', 'duration', breakTime],
  ],
  desk: [
    ['wait_origin', 'Shortest wait at pickup', 'duration', byArea('origin_area_id', 'ROUND(AVG(TIMESTAMPDIFF(SECOND, t.pickup_at, t.started_at)))', 'ASC')],
    ['wait_destination', 'Shortest wait at destination', 'duration', byArea('destination_area_id', 'ROUND(AVG(TIMESTAMPDIFF(SECOND, t.arrived_at, t.completed_at)))', 'ASC')],
    ['cancellations', 'Fewest cancellations', 'number', byArea('origin_area_id', "SUM(t.status = 'cancelled')", 'ASC')],
    ['rating', 'Best transporter rating', 'rating', byArea('origin_area_id', 'ROUND(AVG(t.rating_origin), 1)', 'DESC')],
  ],
};

export const achievers = (kind, range) =>
  Promise.all(BOARDS[kind].map(async ([key, title, unit, load]) => ({ key, title, unit, places: topThree(await load(range)) })));
