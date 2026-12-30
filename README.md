# Patient Shifter

Hospital porter and transport management: book patient and generic trips, assign transporters, follow each trip stage by stage, and measure turnaround times.

- **client/** React 19 (`.jsx`), Vite, React Router, Recharts
- **server/** Node.js, Express 5, `mysql2`
- **Database** MySQL 8

The screens and workflows are modelled on the live system. The code, name, visual design, API and database are original, and all data is made up.

## Run it

You need Node.js 20 or newer (22 recommended) and MySQL 8.

```bash
npm run install:all
npm run setup          # creates server/.env with generated secrets
```

Create the database, using the `DB_PASSWORD` from `server/.env`:

```sql
CREATE DATABASE porterdesk CHARACTER SET utf8mb4;
CREATE USER 'porterdesk'@'localhost' IDENTIFIED BY 'the DB_PASSWORD value';
GRANT ALL ON porterdesk.* TO 'porterdesk'@'localhost';
```

Or, with Docker: `docker compose --env-file server/.env up -d`

```bash
npm run db:migrate     # creates the tables
npm run db:seed        # adds sample data and prints the sign-in
npm run dev            # http://localhost:5173
```

Sample users share the printed password: `admin@example.com`, `supervisor@example.com`, `ward.n1@example.com` (a desk), `viewer@example.com`.

| Command | Does |
| --- | --- |
| `npm run build && npm start` | Builds the client and serves everything from the API on port 5000 |
| `npm test` | Unit tests |
| `TEST_DB_NAME=porterdesk_test npm test` | Adds API tests. **Wipes that database**, so create a separate one for it |
| `npm run db:migrate -- --fresh` | Drops all tables and recreates them. **Deletes all data** |

## Structure

```
client/src/
  api/            fetch wrapper
  components/     ui, charts, crud (admin lists), trips, layout
  config/         product name, sidebar
  context/        session, dropdown lists, toasts
  hooks/          useApi, useAction, useForm
  layouts/        sidebar and header
  pages/          one file per screen
  routes/         URL to screen, with the permission each needs
  styles/
server/src/
  config/         environment, MySQL pool
  constants/      permissions, trip stages
  controllers/    request and response
  db/             schema.sql, migrate, seed
  jobs/           auto-assignment, schedules, delay alerts
  middleware/     session, permissions, errors
  models/         SQL
  routes/         every endpoint, in one file
  services/       business rules
server/tests/
```

To add an admin list, add an entry to `server/src/models/resources.js` and a page using `CrudScreen`.

## How it works

**Trip stages:** booked, assigned, accepted, equipment collected (only if needed), at pickup, on the way, arrived, completed. A trip can also be cancelled or postponed.

**Every 15 seconds** the server returns postponed trips to the queue, books scheduled trips, assigns waiting trips to free transporters (same building first, then fewest trips today), and raises an alert when a stage passes its limit. Change this under Administration > Rules and Escalations.

**Permissions** belong to roles and are checked by the server on every request. A user with a desk area sees only trips from or to that area.

**Times** are stored in UTC and shown on the hospital's clock (`UNIT_UTC_OFFSET`). This is a fixed offset, so a region with daylight saving would need a change.

## Differences from the original

| Original | Here |
| --- | --- |
| Bookings chart with two vertical scales | Two charts on the same time axis, which are easier to read |
| Up to six escalation levels | Three levels |
| Abstract performance report | Not included |
| Transporter mobile app | Not included; desks move trips forward from the trip list |
| Live location (switched off in the original account) | Home locations only |
| QR codes, geofencing, MFA, hospital system (HMS) integration, special duty, documents | Not included |
| Several units | One unit |

Alerts appear on screen only; no email or SMS is sent. Some rules were worked out from what the screens show, so check the assignment order, "Incoming" and delay limits against how your hospital works.

## Before real use

- Delete the sample data and users, and set your own passwords.
- Serve over HTTPS and set `NODE_ENV=production`, `COOKIE_SECURE=true` and `CLIENT_ORIGIN`.
- Set `DB_SSL=true` if MySQL is on another machine, and set up backups.
- The database will hold patient names and UHIDs. Have security and privacy reviewed before storing real ones.
