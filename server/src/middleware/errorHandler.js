import { ZodError } from 'zod';
import { env } from '../config/env.js';

const DATABASE_ERRORS = {
  ER_DUP_ENTRY: [409, 'A record with the same name or code already exists'],
  ER_ROW_IS_REFERENCED_2: [409, 'This record is used elsewhere, so it cannot be deleted'],
  ER_NO_REFERENCED_ROW_2: [400, 'One of the selected values no longer exists'],
  ER_LOCK_DEADLOCK: [409, 'Someone else changed this at the same time. Please try again'],
};

export const notFoundHandler = (_req, res) => res.status(404).json({ message: 'Not found' });

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, _next) {
  if (error instanceof ZodError) {
    const details = Object.fromEntries(error.issues.map((i) => [i.path.join('.') || 'form', i.message]));
    return res.status(400).json({ message: 'Please check the highlighted fields', details });
  }
  if (DATABASE_ERRORS[error.code]) {
    const [status, message] = DATABASE_ERRORS[error.code];
    return res.status(status).json({ message });
  }
  const status = error.status ?? 500;
  if (status >= 500) console.error(`${req.method} ${req.path}`, error);
  return res.status(status).json({
    message: status >= 500 && env.isProduction ? 'Something went wrong' : error.message,
    details: error.details,
  });
}
