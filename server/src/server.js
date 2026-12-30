import { app } from './app.js';
import { pool, query } from './config/database.js';
import { env } from './config/env.js';
import { ensureCleaning } from './db/migrate.js';
import { startDispatcher } from './jobs/dispatcher.js';

try {
  await query('SELECT 1 FROM users LIMIT 1');
} catch (error) {
  console.error(`Cannot use the MySQL database "${env.db.database}": ${error.message}`);
  console.error('Check the DB_ values in server/.env, then run "npm run db:migrate" and "npm run db:seed".');
  process.exit(1);
}

await ensureCleaning();

const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
const stopJobs = env.jobsEnabled ? startDispatcher() : () => {};

const shutdown = () => {
  stopJobs();
  server.close(() => pool.end().then(() => process.exit(0)));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
