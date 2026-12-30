import { query, queryOne } from '../config/database.js';

const SESSION = `SELECT u.id, u.name, u.email, u.area_id, u.active, u.token_version, r.name AS role, r.privileges, a.name AS area
  FROM users u JOIN roles r ON r.id = u.role_id LEFT JOIN areas a ON a.id = u.area_id`;

export const findSessionUser = (id) => queryOne(`${SESSION} WHERE u.id = ?`, [id]);
export const findCredentials = (email) => queryOne('SELECT id, password_hash, active, token_version FROM users WHERE email = ?', [email]);
export const endSessions = (id) => query('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [id]);
export const setPassword = (id, hash) => query('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [hash, id]);
