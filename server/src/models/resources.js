// Describes every simple list managed on the Administration screens.
// models/crudModel.js turns each entry into list / create / update / delete.
import { z } from 'zod';

const text = (max, label = 'This field') => z.string().trim().min(1, `${label} is required`).max(max);
const optionalText = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);
const id = z.coerce.number({ error: 'Choose a value' }).int().positive('Choose a value');
const optionalId = z.preprocess((v) => (v === '' || v === undefined ? null : v), id.nullable());
const flag = (value) => z.boolean().default(value);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$/, 'Use HH:MM');

const PLACE = `CONCAT_WS(', ', b.name, f.name)`;

export const resources = {
  departments: {
    table: 'departments', privilege: 'departments',
    select: 't.id, t.name', search: ['t.name'], sort: { name: 't.name' },
    schema: z.object({ name: text(100, 'Name') }),
  },
  buildings: {
    table: 'buildings', privilege: 'locations', audit: true,
    select: 't.id, t.name, t.code, t.created_by, t.updated_by', search: ['t.name', 't.code'], sort: { name: 't.name', code: 't.code' },
    schema: z.object({ name: text(100, 'Name'), code: text(30, 'Code') }),
  },
  floors: {
    table: 'floors', privilege: 'locations', audit: true,
    select: 't.id, t.name, t.code, t.building_id, b.name AS building, t.created_by, t.updated_by',
    joins: 'JOIN buildings b ON b.id = t.building_id',
    search: ['t.name', 't.code'], filters: { building_id: 't.building_id' }, sort: { name: 't.name', code: 't.code', building: 'b.name' },
    schema: z.object({ building_id: id, name: text(100, 'Name'), code: text(30, 'Code') }),
  },
  areas: {
    table: 'areas', privilege: 'locations', audit: true,
    select: `t.id, t.name, t.code, t.floor_id, f.name AS floor, f.building_id, b.name AS building, t.parent_area_id, p.name AS parent,
      t.allow_patient, t.allow_generic, t.is_pool, t.min_available, t.notes`,
    joins: 'JOIN floors f ON f.id = t.floor_id JOIN buildings b ON b.id = f.building_id LEFT JOIN areas p ON p.id = t.parent_area_id',
    search: ['t.name', 't.code'], filters: { building_id: 'f.building_id', floor_id: 't.floor_id' },
    sort: { name: 't.name', code: 't.code', building: 'b.name', floor: 'f.name' },
    booleans: ['allow_patient', 'allow_generic', 'is_pool'],
    schema: z.object({
      floor_id: id, name: text(120, 'Name'), code: text(30, 'Code'), parent_area_id: optionalId,
      allow_patient: flag(true), allow_generic: flag(true), is_pool: flag(false),
      min_available: z.coerce.number().int().min(0).max(500).default(0), notes: optionalText(500),
    }),
  },
  devices: {
    table: 'devices', privilege: 'devices',
    select: `t.id, t.name, t.code, t.model, t.status, t.area_id, a.name AS area`,
    joins: 'LEFT JOIN areas a ON a.id = t.area_id',
    search: ['t.name', 't.code'], filters: { status: 't.status' }, sort: { name: 't.name', code: 't.code', status: 't.status' },
    schema: z.object({ name: text(100, 'Name'), code: text(50, 'Code'), model: optionalText(80), area_id: optionalId, status: z.enum(['online', 'offline']).default('offline') }),
  },
  tags: {
    table: 'tags', privilege: 'tags',
    select: 't.id, t.code, t.mac_id, t.model, t.battery, t.status, tr.name AS assigned_to',
    joins: 'LEFT JOIN transporters tr ON tr.tag_id = t.id',
    search: ['t.code', 't.mac_id'], filters: { status: 't.status' }, sort: { code: 't.code', status: 't.status', battery: 't.battery' },
    schema: z.object({
      code: text(50, 'Tag code'), mac_id: text(50, 'MAC ID'), model: optionalText(80),
      battery: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(0).max(100).nullable()),
      status: z.enum(['in_use', 'spare', 'faulty']).default('spare'),
    }),
  },
  transporters: {
    table: 'transporters', privilege: 'transporters',
    select: `t.id, t.code, t.name, t.gender, t.mobile, t.home_area_id, a.name AS home, ${PLACE} AS home_place, t.department_id, d.name AS department,
      t.tag_id, g.code AS tag, t.handles_patient, t.handles_generic, t.active`,
    joins: `JOIN areas a ON a.id = t.home_area_id JOIN floors f ON f.id = a.floor_id JOIN buildings b ON b.id = f.building_id
      LEFT JOIN departments d ON d.id = t.department_id LEFT JOIN tags g ON g.id = t.tag_id`,
    search: ['t.name', 't.code'], filters: { home_area_id: 't.home_area_id', gender: 't.gender', active: 't.active' },
    sort: { name: 't.name', code: 't.code', home: 'a.name' }, booleans: ['handles_patient', 'handles_generic', 'active'],
    schema: z.object({
      code: text(30, 'Code'), name: text(100, 'Name'), gender: z.enum(['male', 'female', 'other'], { error: 'Choose a gender' }),
      home_area_id: id, department_id: optionalId, tag_id: optionalId, mobile: optionalText(30),
      handles_patient: flag(true), handles_generic: flag(true), active: flag(true),
    }).refine((t) => t.handles_patient || t.handles_generic, { path: ['handles_patient'], message: 'Choose at least one type of transport' }),
  },
  'equipment-types': {
    table: 'equipment_types', privilege: 'equipment',
    select: 't.id, t.name, t.for_patients', search: ['t.name'], sort: { name: 't.name' }, booleans: ['for_patients'],
    schema: z.object({ name: text(80, 'Name'), for_patients: flag(false) }),
  },
  equipment: {
    table: 'equipment', privilege: 'equipment',
    select: 't.id, t.code, t.type_id, y.name AS type, t.area_id, a.name AS area, t.`condition`',
    joins: 'JOIN equipment_types y ON y.id = t.type_id LEFT JOIN areas a ON a.id = t.area_id',
    search: ['t.code', 'y.name'], filters: { type_id: 't.type_id', condition: 't.`condition`' }, sort: { code: 't.code', type: 'y.name', condition: 't.`condition`' },
    schema: z.object({ code: text(50, 'Code'), type_id: id, area_id: optionalId, condition: z.enum(['in_service', 'maintenance', 'out_of_service']).default('in_service') }),
  },
  tasks: {
    table: 'generic_tasks', privilege: 'tasks',
    select: 't.id, t.name, t.priority, t.weightage, t.equipment_type_id, y.name AS equipment, t.auto_assign, t.same_origin_destination, t.enabled',
    joins: 'LEFT JOIN equipment_types y ON y.id = t.equipment_type_id',
    search: ['t.name'], filters: { enabled: 't.enabled' }, sort: { name: 't.name', priority: 't.priority', weightage: 't.weightage' },
    booleans: ['auto_assign', 'same_origin_destination', 'enabled'],
    schema: z.object({
      name: text(100, 'Name'), priority: z.enum(['normal', 'high']).default('normal'), weightage: z.coerce.number().int().min(1).max(10).default(1),
      equipment_type_id: optionalId, auto_assign: flag(true), same_origin_destination: flag(false), enabled: flag(true),
    }),
  },
  reasons: {
    table: 'reasons', privilege: 'rules', noDeletePrivilege: true,
    select: 't.id, t.kind, t.name, t.for_desk, t.for_transporter', search: ['t.name'], filters: { kind: 't.kind' }, sort: { name: 't.name' },
    booleans: ['for_desk', 'for_transporter'],
    schema: z.object({ kind: z.enum(['cancel', 'postpone', 'emergency']), name: text(120, 'Name'), for_desk: flag(true), for_transporter: flag(true) }),
  },
  routes: {
    table: 'transport_routes', privilege: 'routes',
    select: 't.id, t.origin_area_id, o.name AS origin, t.destination_area_id, d.name AS destination, t.minutes, t.distance_m, t.instructions, t.enabled',
    joins: 'JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id',
    search: ['o.name', 'd.name'], filters: { enabled: 't.enabled' }, sort: { origin: 'o.name', destination: 'd.name', minutes: 't.minutes' }, booleans: ['enabled'],
    schema: z.object({
      origin_area_id: id, destination_area_id: id, minutes: z.coerce.number().int().min(1, 'Enter the minutes').max(600),
      distance_m: z.preprocess((v) => (v === '' || v === undefined ? null : v), z.coerce.number().int().min(1, 'Enter the distance in metres').max(100000).nullable()),
      instructions: optionalText(500), enabled: flag(true),
    }).refine((r) => r.origin_area_id !== r.destination_area_id, { path: ['destination_area_id'], message: 'Choose a different destination' }),
  },
  schedules: {
    table: 'schedules', privilege: 'schedules',
    select: `t.id, t.name, t.generic_task_id, g.name AS task, t.origin_area_id, o.name AS origin, t.destination_area_id, d.name AS destination,
      TIME_FORMAT(t.run_time, '%H:%i') AS run_time, t.days, t.enabled, t.last_run_date`,
    joins: 'JOIN generic_tasks g ON g.id = t.generic_task_id JOIN areas o ON o.id = t.origin_area_id JOIN areas d ON d.id = t.destination_area_id',
    search: ['t.name', 'g.name'], filters: { generic_task_id: 't.generic_task_id' }, sort: { name: 't.name', run_time: 't.run_time' }, booleans: ['enabled'],
    schema: z.object({
      name: text(100, 'Name'), generic_task_id: id, origin_area_id: id, destination_area_id: id, run_time: time,
      days: z.string().regex(/^[0-6](,[0-6]){0,6}$/, 'Choose at least one day'), enabled: flag(true),
    }),
  },
  shifts: {
    table: 'shift_types', privilege: 'shifts',
    select: `t.id, t.name, TIME_FORMAT(t.start_time, '%H:%i') AS start_time, TIME_FORMAT(t.end_time, '%H:%i') AS end_time`,
    search: ['t.name'], sort: { name: 't.name', start_time: 't.start_time' },
    schema: z.object({ name: text(80, 'Name'), start_time: time, end_time: time }),
  },
  consents: {
    table: 'consents', privilege: 'consents', readOnly: true,
    select: 't.id, t.subject_type, t.subject_name, t.policy_version, t.consented_at', search: ['t.subject_name'],
    filters: { subject_type: 't.subject_type' }, sort: { consented_at: 't.consented_at', subject_name: 't.subject_name' }, defaultSort: 't.consented_at DESC',
  },
  users: {
    table: 'users', privilege: 'users',
    select: 't.id, t.name, t.email, t.contact, t.role_id, r.name AS role, t.department_id, d.name AS department, t.area_id, a.name AS area, t.active, t.updated_by, t.updated_at',
    joins: 'JOIN roles r ON r.id = t.role_id LEFT JOIN departments d ON d.id = t.department_id LEFT JOIN areas a ON a.id = t.area_id',
    search: ['t.name', 't.email'], filters: { role_id: 't.role_id', department_id: 't.department_id', active: 't.active' },
    sort: { name: 't.name', email: 't.email', role: 'r.name' }, booleans: ['active'],
    schema: z.object({
      name: text(100, 'Name'), email: z.email('Enter a valid email').max(190).transform((v) => v.toLowerCase()), role_id: id, department_id: optionalId, area_id: optionalId,
      contact: optionalText(30), active: flag(true),
      password: z.preprocess((v) => v || undefined, z.string().min(6, 'Use at least 6 characters').max(72).optional()),
    }),
  },
  roles: {
    table: 'roles', privilege: 'roles',
    select: 't.id, t.name, t.privileges, t.updated_by, t.updated_at', search: ['t.name'], sort: { name: 't.name' },
    schema: z.object({ name: text(100, 'Name'), privileges: z.array(z.string()).max(300) }),
  },
};
