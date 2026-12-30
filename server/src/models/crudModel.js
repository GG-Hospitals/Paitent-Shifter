import { query, queryOne } from '../config/database.js';
import { notFound } from '../utils/httpError.js';

const present = (def, row) => {
  if (row) for (const key of def.booleans ?? []) row[key] = Boolean(row[key]);
  return row;
};

export async function list(def, params) {
  const where = [];
  const values = [];
  if (params.search) {
    where.push(`(${def.search.map((c) => `${c} LIKE ?`).join(' OR ')})`);
    const term = `%${String(params.search).replace(/[\\%_]/g, '\\$&')}%`;
    values.push(...def.search.map(() => term));
  }
  for (const [param, column] of Object.entries(def.filters ?? {})) {
    const value = params[param];
    if (value === undefined || value === '') continue;
    where.push(`${column} = ?`);
    values.push(value === 'true' ? 1 : value === 'false' ? 0 : String(value));
  }
  const from = `FROM ${def.table} t ${def.joins ?? ''} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`;
  const sort = Object.hasOwn(def.sort, params.sort ?? '') ? `${def.sort[params.sort]} ${params.order === 'desc' ? 'DESC' : 'ASC'}` : def.defaultSort ?? Object.values(def.sort)[0];
  const size = Math.min(100, Math.max(1, Number.parseInt(params.size, 10) || 25));
  const page = Math.max(1, Number.parseInt(params.page, 10) || 1);
  const [{ total }, rows] = await Promise.all([
    queryOne(`SELECT COUNT(*) AS total ${from}`, values),
    query(`SELECT ${def.select} ${from} ORDER BY ${sort}, t.id LIMIT ? OFFSET ?`, [...values, size, (page - 1) * size]),
  ]);
  return { rows: rows.map((r) => present(def, r)), total, page, size };
}

export async function find(def, id) {
  const row = await queryOne(`SELECT ${def.select} FROM ${def.table} t ${def.joins ?? ''} WHERE t.id = ?`, [id]);
  if (!row) throw notFound('This record no longer exists');
  return present(def, row);
}

// `data` always comes from the resource's zod schema, which drops unknown keys.
const serialise = (data) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : v]));

export async function create(def, data) {
  const { insertId } = await query(`INSERT INTO ${def.table} SET ?`, [serialise(data)]);
  return find(def, insertId);
}
export async function update(def, id, data) {
  await find(def, id);
  await query(`UPDATE ${def.table} SET ? WHERE id = ?`, [serialise(data), id]);
  return find(def, id);
}
export async function remove(def, id) {
  const { affectedRows } = await query(`DELETE FROM ${def.table} WHERE id = ?`, [id]);
  if (!affectedRows) throw notFound('This record no longer exists');
}
