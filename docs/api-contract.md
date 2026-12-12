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
Stack traces and secrets are never returned in production.

## Error codes (so far)
| HTTP | Code | Meaning |
|---|---|---|
| 400 | `INVALID_JSON` | Malformed JSON body |
| 404 | `NOT_FOUND` | Route does not exist |
| 413 | `PAYLOAD_TOO_LARGE` | Body exceeds limit |
| 500 | `INTERNAL_ERROR` | Unexpected server error |

Later phases add `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN` and others.

## Operational endpoints (outside `/api/v1`)
| Method | Path | Description |
|---|---|---|
| GET | `/health` | Liveness. 200 `{ status: "ok", service, timestamp }` |
| GET | `/ready` | Readiness. 200 `{ status: "ready", checks: { database: "not_configured" } }` until the database phase |

## Feature endpoints
Defined in their phases: auth (3), wildlife and favourites (4), uploads and observations (5), admin (5/7).
