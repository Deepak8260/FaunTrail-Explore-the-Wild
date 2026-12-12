# FaunTrail Architecture

## Overview
FaunTrail is a three-tier web application with a separate object store.

```text
Browser (React/Vite SPA)
   │  REST /api/v1 (JSON)            │  direct upload/download via presigned URL
   ▼                                 ▼
Express API ──────────────► Object storage (RustFS local / S3 prod)
   │
   ▼
PostgreSQL (local container / AWS RDS)
```

## Components
| Component | Technology | Responsibility |
|---|---|---|
| Frontend | React, Vite, React Router, Axios | UI, routing, API calls |
| Backend | Node.js, Express, Zod, JWT, bcrypt | Business logic, auth, validation, presigned URLs |
| Database | PostgreSQL via `pg`, SQL migrations | Structured data and object-storage keys (never image bytes) |
| Object storage | RustFS (local), S3 (prod), AWS SDK v3 | Image files |
| Delivery | CloudFront (prod) | Public delivery of animal images; bucket stays private |

## Key decisions
- One backend storage-service abstraction serves both RustFS (local) and S3 (production).
- Local PostgreSQL and AWS RDS share the same schema and migrations.
- Browsers upload directly to storage with short-lived presigned URLs; the backend issues and verifies them.
- The frontend never holds permanent credentials. In AWS the backend uses its EC2 instance role.
- Animal images are public (via CloudFront); observation images are private and served through short-lived authorized URLs.
- All environment-specific values come from environment variables.
- Roles: `user` and `admin`. Public registration only creates `user`.

## Backend layout (`backend/src`)
`config`, `routes`, `controllers`, `services`, `middleware`, `models`, `validators`, `utils`, `database`.
Request flow: route → validator → controller → service → database/storage. Errors go to the central error handler.

## Frontend layout (`frontend/src`)
`components`, `pages`, `services` (API client), `hooks`, `context`, `config`, `utils`, `assets`, `styles`.

## Scope
No video streaming, payments, AI identification or recommendations.
