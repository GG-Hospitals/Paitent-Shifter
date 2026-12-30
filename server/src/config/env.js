import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

const required = (key) => {
  const value = process.env[key];
  if (!value) throw new Error(`Missing ${key}. Run "npm run setup" or edit server/.env.`);
  return value;
};

const dbHost = process.env.DB_HOST || '127.0.0.1';
const dbIsLocal = ['127.0.0.1', 'localhost', '::1'].includes(dbHost);

const offset = process.env.UNIT_UTC_OFFSET || '+05:30';
const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
if (!match) throw new Error('UNIT_UTC_OFFSET must look like +05:30');

export const env = {
  cleaningRadiusMeters: Number(process.env.CLEANING_RADIUS_M || 25),
  cleaningRequireLocation: process.env.CLEANING_REQUIRE_LOCATION !== 'false',
  isProduction: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT || 3306),
    user: required('DB_USER'),
    password: process.env.DB_PASSWORD || '',
    database: required('DB_NAME'),
    // MySQL 8 sends its public key during sign-in. Only accept that from this machine;
    // for a remote server set DB_SSL=true (DB_SSL_CA can name a CA certificate file).
    // Without TLS, DB_ALLOW_PUBLIC_KEY=true accepts that risk on a trusted private network.
    ...(process.env.DB_SSL === 'true'
      ? { ssl: process.env.DB_SSL_CA ? { ca: readFileSync(process.env.DB_SSL_CA) } : {} }
      : { allowPublicKeyRetrieval: dbIsLocal || process.env.DB_ALLOW_PUBLIC_KEY === 'true' }),
  },
  jwtSecret: required('JWT_SECRET'),
  sessionHours: Number(process.env.SESSION_HOURS || 8760),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  unitOffset: offset,
  unitOffsetMinutes: (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])),
  jobsEnabled: process.env.JOBS_ENABLED !== 'false',
  jobIntervalSeconds: Math.max(5, Number(process.env.JOB_INTERVAL_SECONDS || 15)),
  seedEmail: process.env.SEED_ADMIN_EMAIL || 'admin@example.com',
  seedPassword: process.env.SEED_ADMIN_PASSWORD || '',
};
