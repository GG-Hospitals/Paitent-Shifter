import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env.js';
import { COOKIE } from '../middleware/auth.js';
import { endSessions, findCredentials, findSessionUser, setPassword } from '../models/userModel.js';
import { HttpError, badRequest } from '../utils/httpError.js';

const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: env.cookieSecure, path: '/' };
// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const profile = ({ id, name, email, role, area_id, area, privileges }) => ({ id, name, email, role, area_id, area, privileges, utcOffsetMinutes: env.unitOffsetMinutes });
const startSession = (res, id, version) =>
  res.cookie(COOKIE, jwt.sign({ v: version }, env.jwtSecret, { subject: String(id), expiresIn: `${env.sessionHours}h` }), { ...cookieOptions, maxAge: env.sessionHours * 3_600_000 });

export async function login(req, res) {
  const { email, password } = z.object({ email: z.string().trim().toLowerCase().max(190), password: z.string().max(200) }).parse(req.body);
  const found = await findCredentials(email);
  const matches = await bcrypt.compare(password, found?.password_hash ?? DUMMY_HASH);
  if (!found || !matches || !found.active) throw new HttpError(401, 'The email or password is incorrect');
  // One account, one place: signing in ends the session of any other device that is signed in with it.
  await endSessions(found.id);
  startSession(res, found.id, found.token_version + 1);
  res.json(profile(await findSessionUser(found.id)));
}

export const me = (req, res) => res.json(profile(req.user));

// Signing out only ends this device's session. Other devices stay signed in until their own user signs out;
// a password change or deactivating the account still ends every session.
export async function logout(req, res) {
  res.clearCookie(COOKIE, cookieOptions).status(204).end();
}

export async function changePassword(req, res) {
  const { current, next } = z.object({ current: z.string().max(200), next: z.string().min(6, 'Use at least 6 characters').max(72) }).parse(req.body);
  const { password_hash: hash } = await findCredentials(req.user.email);
  if (!(await bcrypt.compare(current, hash))) throw badRequest('Please check the highlighted fields', { current: 'Current password is incorrect' });
  await setPassword(req.user.id, await bcrypt.hash(next, 12));
  startSession(res, req.user.id, req.user.token_version + 1);
  res.status(204).end();
}
