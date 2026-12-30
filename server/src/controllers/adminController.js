import bcrypt from 'bcryptjs';
import { query, queryOne } from '../config/database.js';
import { ALL_PRIVILEGES } from '../constants/privileges.js';
import { assertCan } from '../middleware/auth.js';
import * as crud from '../models/crudModel.js';
import { resources } from '../models/resources.js';
import { endSessions } from '../models/userModel.js';
import { badRequest, forbidden, notFound } from '../utils/httpError.js';

const resource = (req, action) => {
  const name = req.params.resource;
  if (!Object.hasOwn(resources, name)) throw notFound();
  const def = resources[name];
  if (action !== 'view' && def.readOnly) throw notFound();
  assertCan(req.user, `${def.privilege}:${action === 'delete' && def.noDeletePrivilege ? 'edit' : action}`);
  return { name, def };
};

// Nobody can hand out, change or remove access they do not hold themselves.
const assertWithin = (user, privileges) => {
  if (privileges.some((p) => !user.privileges.includes(p))) throw forbidden('That role has permissions you do not hold');
};
const rolePrivileges = async (roleId) => {
  const role = await queryOne('SELECT privileges FROM roles WHERE id = ?', [roleId]);
  if (!role) throw badRequest('That role no longer exists');
  return role.privileges;
};

const guards = {
  roles: {
    async save(req, data, existing) {
      if (existing) assertWithin(req.user, existing.privileges);
      const unknown = data.privileges.filter((p) => !ALL_PRIVILEGES.includes(p));
      if (unknown.length) throw badRequest(`Unknown permissions: ${unknown.join(', ')}`);
      assertWithin(req.user, data.privileges);
      return { ...data, privileges: [...new Set(data.privileges)], updated_by: req.user.name };
    },
    remove: (req, existing) => assertWithin(req.user, existing.privileges),
  },
  users: {
    async save(req, data, existing) {
      if (existing) assertWithin(req.user, await rolePrivileges(existing.role_id));
      assertWithin(req.user, await rolePrivileges(data.role_id));
      if (existing?.id === req.user.id && (!data.active || data.role_id !== existing.role_id)) throw badRequest('You cannot deactivate yourself or change your own role');
      const { password, ...rest } = data;
      if (!existing && !password) throw badRequest('Please check the highlighted fields', { password: 'Password is required' });
      return { ...rest, updated_by: req.user.name, ...(password && { password_hash: await bcrypt.hash(password, 12) }) };
    },
    async saved(data, existing) {
      if (existing && (data.password_hash || !data.active)) await endSessions(existing.id);
    },
    async remove(req, existing) {
      if (existing.id === req.user.id) throw badRequest('You cannot delete your own account');
      assertWithin(req.user, await rolePrivileges(existing.role_id));
    },
  },
  areas: {
    async save(_req, data, existing) {
      if (existing && data.parent_area_id === existing.id) throw badRequest('An area cannot be its own parent');
      return data;
    },
  },
};

export const list = async (req, res) => res.json(await crud.list(resource(req, 'view').def, req.query));

export async function create(req, res) {
  const { name, def } = resource(req, 'edit');
  let data = def.schema.parse(req.body);
  if (guards[name]?.save) data = await guards[name].save(req, data);
  if (def.audit) Object.assign(data, { created_by: req.user.name, updated_by: req.user.name });
  res.status(201).json(await crud.create(def, data));
}

export async function update(req, res) {
  const { name, def } = resource(req, 'edit');
  const existing = await crud.find(def, req.params.id);
  let data = def.schema.parse(req.body);
  if (guards[name]?.save) data = await guards[name].save(req, data, existing);
  if (def.audit) data.updated_by = req.user.name;
  const row = await crud.update(def, existing.id, data);
  await guards[name]?.saved?.(data, existing);
  res.json(row);
}

export async function remove(req, res) {
  const { name, def } = resource(req, 'delete');
  const existing = await crud.find(def, req.params.id);
  await guards[name]?.remove?.(req, existing);
  await crud.remove(def, existing.id);
  res.status(204).end();
}

/** Buildings > floors > areas, for the Infrastructure screen. */
export async function infrastructure(_req, res) {
  const [buildings, floors, areas] = await Promise.all([
    query('SELECT id, name, code FROM buildings ORDER BY name'),
    query('SELECT id, name, code, building_id FROM floors ORDER BY code'),
    query('SELECT id, name, code, floor_id, is_pool FROM areas ORDER BY name'),
  ]);
  res.json(buildings.map((b) => ({ ...b, floors: floors.filter((f) => f.building_id === b.id).map((f) => ({ ...f, areas: areas.filter((a) => a.floor_id === f.id) })) })));
}

/** Short option lists used to fill the dropdowns. */
export async function lookups(_req, res) {
  const [buildings, floors, areas, departments, roles, equipmentTypes, tasks, reasons, transporters, shifts, tags] = await Promise.all([
    query('SELECT id, name FROM buildings ORDER BY name'),
    query('SELECT id, name, building_id FROM floors ORDER BY code'),
    query(`SELECT a.id, a.name, a.floor_id, a.is_pool, a.allow_patient, a.allow_generic, CONCAT(b.name, ', ', f.name) AS place
      FROM areas a JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id ORDER BY a.name`),
    query('SELECT id, name FROM departments ORDER BY name'),
    query('SELECT id, name FROM roles ORDER BY name'),
    query('SELECT id, name, for_patients FROM equipment_types ORDER BY name'),
    query('SELECT id, name, equipment_type_id, same_origin_destination FROM generic_tasks WHERE enabled ORDER BY name'),
    query('SELECT id, kind, name, for_desk FROM reasons ORDER BY name'),
    query('SELECT id, name, code FROM transporters WHERE active ORDER BY name'),
    query(`SELECT id, name, TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time FROM shift_types ORDER BY start_time`),
    query('SELECT t.id, t.code AS name, tr.id AS transporter_id FROM tags t LEFT JOIN transporters tr ON tr.tag_id = t.id ORDER BY t.code'),
  ]);
  res.json({ buildings, floors, areas, departments, roles, equipmentTypes, tasks, reasons, transporters, shifts, tags });
}
