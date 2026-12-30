import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { api } from './routes/index.js';

export const app = express();
app.disable('x-powered-by');
if (env.isProduction) app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { 'style-src': ["'self'", "'unsafe-inline'"], 'upgrade-insecure-requests': env.cookieSecure ? [] : null } }, hsts: env.cookieSecure }));
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, api, notFoundHandler);

// In production the API also serves the built React app.
const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: dist }));
}
app.use(errorHandler);
