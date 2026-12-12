# Local Development

## Prerequisites
Node.js 20+, npm, and Docker Desktop (running).

## Setup
```bash
./scripts/setup-env.sh          # creates .env and backend/.env with generated local credentials
cd backend && npm install
cd ../frontend && cp .env.example .env && npm install
```

## Start the data layer (PostgreSQL + RustFS)
```bash
docker compose up -d            # starts postgres + storage, then a one-shot bucket initialiser
docker compose ps -a            # postgres and storage should be "healthy"; storage-init "Exited (0)"
cd backend && npm run db:setup  # runs migrations, then seeds animals and images
```
Re-running `npm run migrate` or `npm run seed` is safe. Data persists in Docker volumes across restarts.
`docker compose down` keeps data; `docker compose down -v` **deletes** all local data.

Storage console: http://localhost:9001 (log in with `STORAGE_ACCESS_KEY_ID` / `STORAGE_SECRET_ACCESS_KEY` from `.env`).
Open an animal image directly: http://localhost:9000/fauntrail-assets/animals/bengal-tiger/primary.jpg

## Run
```bash
cd backend && npm run dev     # http://localhost:5000
cd frontend && npm run dev    # http://localhost:5173
```

## Commands
| Where | Command | Purpose |
|---|---|---|
| backend | `npm run dev` / `npm start` | Dev (watch) / production start |
| backend | `npm test` / `npm run lint` | Tests / lint |
| frontend | `npm run dev` / `build` / `preview` | Dev / build / preview |
| frontend | `npm test` / `npm run lint` | Tests / lint |
| backend | `npm run migrate` | Apply pending migrations |
| backend | `npm run seed` | Seed categories, animals and images (idempotent) |
| backend | `npm run db:setup` | migrate + seed |
| backend | `npm run uploads:cleanup` | Dry-run cleanup of abandoned uploads (`-- --apply` to delete); see [uploads-and-observations.md](uploads-and-observations.md) |
| backend | `npm run admin:create` | Create the first admin (see [authentication.md](authentication.md)) |
| root | `scripts/build-schema.sh` | Regenerate `database/schema.sql` from migrations |
| root | `scripts/check-schema.sh` | Verify `schema.sql` matches the migrated database |

## Tests
`cd backend && npm test` needs the Docker services running (PostgreSQL **and** RustFS: upload tests talk to real storage). DB-backed tests use a separate `fauntrail_test` database (created automatically); your development data is never touched; storage tests use their own bucket `fauntrail-test-uploads` (created and emptied automatically), and the helper refuses to run against any database not ending in `_test`.

## End-to-end checks (`e2e/`)
Live checks against a running stack (Docker services, backend and frontend up, an admin created with `npm run admin:create`):
```bash
cd e2e && npm install
E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... E2E_JWT_SECRET=<JWT_SECRET from backend/.env> node api-security.mjs   # API security
E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... node browser-journeys.mjs                                           # browser journeys (needs Google Chrome; CHROME_PATH to override)
node failure-modes.mjs                                                                                         # stops/starts containers: use a disposable stack
```
Defaults: `E2E_API_URL=http://localhost:5001/api/v1`, `E2E_WEB_URL=http://localhost:5173`; `failure-modes.mjs` also takes `E2E_PG_CONTAINER`, `E2E_STORAGE_CONTAINER` and `E2E_UPLOAD_TTL_SECONDS` (the API's `UPLOAD_URL_TTL_SECONDS`, 1-10). The scripts create their own test users and sightings; run them against a throwaway database, and raise the `RATE_LIMIT_*` variables for repeated runs.

## Check it works
```bash
curl http://localhost:5000/health
```

## macOS: port 5000 conflict
On recent macOS, the AirPlay Receiver listens on port 5000 and answers `403 Forbidden`.
Either turn it off (System Settings → General → AirDrop & Handoff → AirPlay Receiver) or set `PORT=5001` in `backend/.env` and `VITE_API_BASE_URL=http://localhost:5001/api/v1` in `frontend/.env`. The documented default stays 5000.

## Secrets
Never commit `.env` files. Only `.env.example` files are tracked.
