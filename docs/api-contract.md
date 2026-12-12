# API Contract

Base path: `/api/v1`. All bodies are JSON. Field names are `camelCase`.

## Response envelope
Success:
```json
{ "success": true, "data": {} }
```
Error:
```json
{ "success": false, "error": { "message": "Human-readable message", "code": "ERROR_CODE" } }
```
Validation errors (400 `VALIDATION_ERROR`) add a `details` array: `[{ "field": "email", "message": "Enter a valid email address" }]`.
Stack traces, SQL and secrets are never returned.

Ids are numbers. Timestamps are ISO-8601 strings.
Authenticated requests send `Authorization: Bearer <accessToken>`. The browser must send credentials (`withCredentials`) so the refresh cookie is included on `/auth/refresh` and `/auth/logout`, which also require the header `X-Requested-With: FaunTrail`. Full details: [authentication.md](authentication.md).

## Error codes (so far)
| HTTP | Code | Meaning |
|---|---|---|
| 400 | `INVALID_JSON` | Malformed JSON body |
| 400 | `VALIDATION_ERROR` | Body/query failed validation (see `details`) |
| 401 | `UNAUTHORIZED` | No access token |
| 401 | `INVALID_TOKEN` / `TOKEN_EXPIRED` | Bad or expired access token (expired: refresh, then retry) |
| 401 | `SESSION_ENDED` | Session was revoked or expired, or the user no longer exists |
| 401 | `INVALID_CREDENTIALS` | Wrong email or password |
| 401 | `REFRESH_TOKEN_MISSING` / `INVALID_REFRESH_TOKEN` / `REFRESH_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED` | Refresh failed; sign in again |
| 403 | `FORBIDDEN` | Signed in but not allowed |
| 403 | `CSRF_REJECTED` | Missing CSRF header or disallowed Origin |
| 404 | `NOT_FOUND` | Route does not exist |
| 409 | `EMAIL_TAKEN` | Email already registered |
| 429 | `RATE_LIMITED` | Too many requests |
| 503 | `NOT_READY` | Dependency (database) unavailable |
| 413 | `PAYLOAD_TOO_LARGE` | Body exceeds limit |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

Later phases add `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN` and others.

## Operational endpoints (outside `/api/v1`)
| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness. 200 `{ status: "ok", service, timestamp }` |
| GET | `/ready` | Readiness. 200 `{ status: "ready", checks: { database: "ok" } }`; 503 `NOT_READY` if the database is unreachable |

## Authentication endpoints (`/api/v1/auth`)
| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/register` | `{ name, email, password }` (no other fields) | 201 `{ user, accessToken, expiresIn }` + refresh cookie |
| POST | `/login` | `{ email, password }` | 200 `{ user, accessToken, expiresIn }` + refresh cookie |
| POST | `/refresh` | none (cookie + CSRF header) | 200 `{ user, accessToken, expiresIn }` + rotated cookie |
| POST | `/logout` | none (cookie + CSRF header) | 200 `{ loggedOut: true }` |
| GET | `/me` | none (Bearer) | 200 `{ user }` |

`user` is `{ id, name, email, role, createdAt }`.

## Feature endpoints
Defined in their phases: wildlife and favourites (4), uploads and observations (5), admin (5/7).
