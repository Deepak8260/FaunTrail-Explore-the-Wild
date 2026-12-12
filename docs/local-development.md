# Local Development

## Prerequisites
Node.js 20+ and npm. Docker (from Phase 02).

## Setup
```bash
cd backend && cp .env.example .env && npm install
cd ../frontend && cp .env.example .env && npm install
```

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

## Check it works
```bash
curl http://localhost:5000/health
```

## macOS: port 5000 conflict
On recent macOS, the AirPlay Receiver listens on port 5000 and answers `403 Forbidden`.
Either turn it off (System Settings → General → AirDrop & Handoff → AirPlay Receiver) or set `PORT=5001` in `backend/.env` and `VITE_API_BASE_URL=http://localhost:5001/api/v1` in `frontend/.env`. The documented default stays 5000.

## Secrets
Never commit `.env` files. Only `.env.example` files are tracked.
