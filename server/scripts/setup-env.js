// Creates server/.env from .env.example with freshly generated secrets.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));

if (existsSync(file('.env'))) {
  console.log('server/.env already exists, so nothing was changed.');
} else {
  const fill = { DB_PASSWORD: 12, JWT_SECRET: 48, SEED_ADMIN_PASSWORD: 9 };
  const text = readFileSync(file('.env.example'), 'utf8').replace(
    /^(DB_PASSWORD|JWT_SECRET|SEED_ADMIN_PASSWORD)=\s*$/gm,
    (_, key) => `${key}=${randomBytes(fill[key]).toString('base64url')}`,
  );
  writeFileSync(file('.env'), text, { mode: 0o600 });
  console.log('Created server/.env. Check the DB_ values match your MySQL server.');
}
