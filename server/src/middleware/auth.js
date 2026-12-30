import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { findSessionUser } from '../models/userModel.js';
import { HttpError, forbidden } from '../utils/httpError.js';

export const COOKIE = 'pd_session';

/** Loads the signed-in user on every request, so role changes and deactivation apply at once. */
export async function requireAuth(req, _res, next) {
  let claims;
  try {
    claims = jwt.verify(req.cookies[COOKIE] ?? '', env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Please sign in');
  }
  const user = await findSessionUser(claims.sub);
  if (!user || !user.active || user.token_version !== claims.v) throw new HttpError(401, 'Your session has ended. Please sign in again');
  req.user = user;
  next();
}

export const can = (user, privilege) => user.privileges.includes(privilege);
export const assertCan = (user, privilege) => {
  if (!can(user, privilege)) throw forbidden();
};
/** Route guard: the user needs at least one of the listed privileges. */
export const allow = (...privileges) => (req, _res, next) => {
  if (!privileges.some((p) => can(req.user, p))) throw forbidden();
  next();
};
