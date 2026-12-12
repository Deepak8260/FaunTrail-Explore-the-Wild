# FaunTrail

**Discover the Wild. Explore the Extraordinary.**

A wildlife discovery platform: explore species, view galleries, save favourites and submit wildlife observations for admin review.

- Frontend: React + Vite (port 5173)
- Backend: Node.js + Express (port 5000)
- Database: PostgreSQL · Object storage: RustFS (S3-compatible) locally, Amazon S3 in production

## Quickstart
```bash
./scripts/setup-env.sh                       # local .env files with generated credentials
(cd backend && npm install) && (cd frontend && cp .env.example .env && npm install)
docker compose up -d                         # PostgreSQL + RustFS
(cd backend && npm run db:setup)             # migrate + seed 15 animals
(cd backend && npm run dev) &                # API  http://localhost:5000
(cd frontend && npm run dev)                 # site http://localhost:5173
```
Create a development admin: `ADMIN_NAME=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create` (in `backend/`). Local object storage is RustFS, which replaces MinIO (see [infrastructure contract](docs/infrastructure-contract.md)).

See [docs/local-development.md](docs/local-development.md) to run it, and [docs/](docs/) for architecture and contracts.
