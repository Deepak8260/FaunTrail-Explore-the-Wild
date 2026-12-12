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
| 404 | `ANIMAL_NOT_FOUND` | No animal with that id or slug |
| 404 | `FAVOURITE_NOT_FOUND` | Removing a favourite the user does not have |
| 409 | `EMAIL_TAKEN` | Email already registered |
| 409 | `ALREADY_FAVOURITED` | Animal is already in the user's favourites |
| 404 | `OBSERVATION_NOT_FOUND` / `IMAGE_NOT_FOUND` / `UPLOAD_NOT_FOUND` | Missing, hidden from this user, or not theirs |
| 409 | `ALREADY_REVIEWED` | Observation is no longer pending |
| 409 | `UPLOAD_ALREADY_USED` / `UPLOAD_NOT_COMPLETED` / `UPLOAD_REJECTED` | Upload cannot be attached or completed |
| 410 | `UPLOAD_EXPIRED` | Upload window has passed; upload again |
| 422 | `UPLOAD_OBJECT_MISSING` / `UPLOAD_SIZE_MISMATCH` / `UPLOAD_TYPE_MISMATCH` / `UPLOAD_INVALID_IMAGE` / `UPLOAD_MODIFIED` | Stored file failed verification |
| 429 | `TOO_MANY_PENDING_UPLOADS` | Too many unfinished uploads for this user |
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

## Wildlife endpoints (public, no authentication)

### `GET /api/v1/categories`
All categories in a stable order (by id: Mammals, Birds, Reptiles, Amphibians, Fish).
```json
{ "success": true, "data": { "categories": [
  { "id": 1, "name": "Mammals", "description": "Warm-blooded vertebrates...", "animalCount": 5 } ] } }
```

### `GET /api/v1/animals`
Query parameters (all optional; **unknown parameters are rejected**, and repeating a parameter is rejected):

| Parameter | Rules | Default | Meaning |
|---|---|---|---|
| `q` | text, max 100 chars, trimmed. Blank = no filter | none | Case-insensitive partial match on **common name or scientific name**. `%`, `_` and `\` are matched literally |
| `categoryId` | whole number ≥ 1 | none | Only animals in this category. An id that does not exist returns an empty list |
| `sort` | `name`, `name_desc` or `newest` | `name` | Ties are always broken by id, so ordering is stable |
| `page` | whole number 1–100000 | `1` | 1-based page number |
| `limit` | whole number 1–**50** | `12` | Page size |

Success 200:
```json
{ "success": true, "data": {
  "animals": [ {
    "id": 1, "commonName": "Bengal Tiger", "scientificName": "Panthera tigris tigris", "slug": "bengal-tiger",
    "category": { "id": 1, "name": "Mammals" },
    "conservationStatus": "Endangered",
    "shortDescription": "The Bengal tiger is the most numerous tiger subspecies... provides camouflage in tall…",
    "primaryImage": { "id": 1, "url": "http://localhost:9000/fauntrail-assets/animals/bengal-tiger/primary.svg",
                      "imageType": "illustration", "isPrimary": true, "attribution": "..." }
  } ],
  "pagination": { "page": 1, "limit": 12, "total": 15, "totalPages": 2 } } }
```
`primaryImage` is `null` if an animal has no primary image. A page past the end returns an empty `animals` array with the real `total`.
Errors: 400 `VALIDATION_ERROR` (with `details`) for any invalid parameter.

### `GET /api/v1/animals/:id` and `GET /api/v1/animals/slug/:slug`
`:id` is a whole number ≥ 1. `:slug` is lowercase letters, numbers and single hyphens (max 100). Both return the same body:
```json
{ "success": true, "data": { "animal": {
  "id": 1, "commonName": "Bengal Tiger", "scientificName": "Panthera tigris tigris", "slug": "bengal-tiger",
  "category": { "id": 1, "name": "Mammals" },
  "description": "...", "habitat": "...", "geographicDistribution": "...", "diet": "...",
  "averageLifespan": "10–15 years in the wild", "conservationStatus": "Endangered",
  "interestingFacts": ["...", "..."],
  "images": [ { "id": 1, "url": "http://localhost:9000/fauntrail-assets/animals/bengal-tiger/primary.svg",
                "imageType": "illustration", "isPrimary": true, "attribution": "..." } ],
  "createdAt": "2026-12-12T00:00:00.000Z", "updatedAt": "2026-12-12T00:00:00.000Z" } } }
```
`images` lists the primary image first. Errors: 400 `VALIDATION_ERROR` (malformed id/slug), 404 `ANIMAL_NOT_FOUND`.

### Image URLs
The database stores only the bucket and object key. The API builds each `url` as `STORAGE_PUBLIC_BASE_URL` + `/` + key (path segments URL-encoded). Locally that is the RustFS bucket; in AWS it will be the CloudFront domain. Only keys under `animals/` ever become URLs; the API never returns bucket names, object keys or credentials, and private `observations/` keys never get a public URL.

## Favourites endpoints (authentication required)
All three need `Authorization: Bearer <accessToken>`; without it: 401 `UNAUTHORIZED`. The user is always the signed-in user; any `userId` in the URL, query or body is ignored, so one user can never read or change another's favourites.

### `GET /api/v1/favourites`
All of the user's favourites, newest first (not paginated). 200:
```json
{ "success": true, "data": { "favourites": [ { "animal": { ...same shape as an item in GET /animals... }, "createdAt": "2026-12-12T15:52:17.912Z" } ] } }
```

### `POST /api/v1/favourites/:animalId`
No body. `:animalId` is a whole number ≥ 1. 201:
```json
{ "success": true, "data": { "favourite": { "animalId": 1, "createdAt": "2026-12-12T15:52:17.912Z" } } }
```
Errors: 400 `VALIDATION_ERROR`; 404 `ANIMAL_NOT_FOUND`; **409 `ALREADY_FAVOURITED`** if already saved (the database unique constraint is the final safeguard, so simultaneous requests also create exactly one row).

### `DELETE /api/v1/favourites/:animalId`
200: `{ "success": true, "data": { "animalId": 1, "removed": true } }`
Errors: 400 `VALIDATION_ERROR`; **404 `FAVOURITE_NOT_FOUND`** if the user does not have this favourite. This is the same for an unknown animal id and for a repeated delete, so the behaviour is consistent. Clients should treat 404 here as "already removed".

## Uploads (authentication required)
Lifecycle and security checks: [uploads-and-observations.md](uploads-and-observations.md).

### `POST /api/v1/uploads/presign`
Body (strict, no other fields; a `bucket`, `key` or `userId` is rejected with 400):
```json
{ "purpose": "observation_image", "contentType": "image/jpeg", "sizeBytes": 482113 }
```
`contentType`: `image/jpeg`, `image/png` or `image/webp`. `sizeBytes`: whole number, 1 to the configured maximum (5 MB by default). 201:
```json
{ "success": true, "data": {
  "uploadId": "ff531079-3eee-47f7-95bc-c17a2af0392d",
  "method": "PUT",
  "url": "http://localhost:9000/fauntrail-assets/observations/user-submissions/3/....png?X-Amz-...",
  "headers": { "Content-Type": "image/jpeg" },
  "maxBytes": 5242880,
  "urlExpiresAt": "2026-12-12T16:15:43.427Z",
  "intentExpiresAt": "2026-12-12T17:10:43.427Z" } }
```
The browser must `PUT` the file bytes to `url` with **exactly** those headers and a body of exactly `sizeBytes` bytes (the browser sets Content-Length itself). Any other type or size, or a use after `urlExpiresAt`, gets 403 from storage. Errors: 400 `VALIDATION_ERROR`, 401, 429 `TOO_MANY_PENDING_UPLOADS`.

### `POST /api/v1/uploads/complete`
Body: `{ "uploadId": "<uuid>" }` (strict). Call after the browser's PUT succeeded. 200:
```json
{ "success": true, "data": { "uploadId": "...", "status": "completed", "contentType": "image/jpeg", "sizeBytes": 482113 } }
```
Safe to call again. Errors: 400, 401, 404 `UPLOAD_NOT_FOUND` (also for someone else's id), 409 `UPLOAD_REJECTED`, 410 `UPLOAD_EXPIRED`, 422 `UPLOAD_OBJECT_MISSING` (nothing stored yet: upload, then retry) / `UPLOAD_SIZE_MISMATCH` / `UPLOAD_TYPE_MISMATCH` / `UPLOAD_INVALID_IMAGE` (file removed; start over).

## Observations
Observation object (owner view; the public view omits `rejectionReason`, `reviewedAt`, `updatedAt`; image entries then hold only `id`; the admin view adds `reviewedBy` and `submittedBy.id`):
```json
{ "id": 1, "title": "Leopard at dusk", "description": "...", "location": "Kruger National Park",
  "observationDate": "2026-06-01", "status": "pending", "createdAt": "...", "updatedAt": "...",
  "submittedBy": { "name": "Live Ranger" }, "imageCount": 1,
  "rejectionReason": null, "reviewedAt": null,
  "images": [ { "id": 1, "contentType": "image/png", "sizeBytes": 100 } ] }
```
`images` appears on detail responses only; lists carry `imageCount`. Dates are `YYYY-MM-DD`. Object keys and bucket names are never returned.

### `POST /api/v1/observations` (authentication required)
Body (strict; `status`, `reviewedBy`, `reviewedAt`, `userId`, `bucket`, `objectKey` and any other extra field are rejected with 400):
| Field | Rule |
|---|---|
| `title` | 3–150 characters, trimmed |
| `description` | 10–2000 characters |
| `location` | 2–200 characters |
| `observationDate` | `YYYY-MM-DD`, a real date, 1900-01-01 up to today |
| `uploadIds` | 1–5 distinct ids of **completed** uploads that belong to the caller and are unused and unexpired |

201: `{ "observation": { ... } }` with `status: "pending"` and the owner view. Errors: 400, 401, 404 `UPLOAD_NOT_FOUND`, 409 `UPLOAD_NOT_COMPLETED` / `UPLOAD_ALREADY_USED`, 410 `UPLOAD_EXPIRED`, 422 `UPLOAD_MODIFIED`. Nothing is saved unless every upload is valid.

### `GET /api/v1/observations`
Public; send a Bearer token only when using `mine`.
| Parameter | Rules | Default |
|---|---|---|
| `mine` | `true` / `false`. `true` needs sign-in and lists the caller's own observations in every status | `false` |
| `status` | `pending`, `approved`, `rejected`. Without `mine`, only `approved` is allowed (403 otherwise) | none |
| `page`, `limit` | 1–100000, 1–50 | 1, 12 |

Without `mine`: **approved observations only**, public view, newest observation date first. With `mine=true`: owner view, newest first. 200: `{ "observations": [...], "pagination": { "page", "limit", "total", "totalPages" } }`. Errors: 400 (invalid or unknown parameter), 401 (`mine=true` without sign-in, or an invalid token), 403.

### `GET /api/v1/observations/:id`
Approved: anyone. Pending or rejected: the owner or an admin; everyone else gets 404. The view matches the viewer (public / owner / admin). 200: `{ "observation": { ..., "images": [...] } }`. Errors: 400, 401 (invalid token), 404 `OBSERVATION_NOT_FOUND`.

### `GET /api/v1/observations/:id/images/:imageId/url` (authentication required)
Returns a short-lived URL for a private photograph. Allowed only for the owner or an admin, and only when the image belongs to that observation. 200 (`Cache-Control: no-store`):
```json
{ "success": true, "data": { "url": "http://localhost:9000/...?X-Amz-...", "expiresIn": 300, "expiresAt": "2026-12-12T16:20:00.000Z" } }
```
Load the photo straight from `url` (for example in an `<img>`); request a fresh URL when it expires. Never store or share it. Errors: 400, 401, 403 `FORBIDDEN` (approved observation, not yours), 404 `OBSERVATION_NOT_FOUND` (hidden from you or missing) / `IMAGE_NOT_FOUND`.

## Admin endpoints (role `admin` required: 401 without sign-in, 403 for ordinary users)
### `GET /api/v1/admin/observations`
Query: `status` = `pending` (default), `approved`, `rejected` or `all`; `page`, `limit` as above. Admin view. The pending queue is oldest first; other lists are newest first.

### `PATCH /api/v1/admin/observations/:id/review`
Body (strict): `{ "decision": "approved" }` or `{ "decision": "rejected", "rejectionReason": "Photograph is too blurry" }`. A reason (3–500 characters) is **required** to reject and **not allowed** to approve. Sets `status`, `reviewedBy` (the admin) and `reviewedAt` on the server. Only a **pending** observation can be reviewed; 200 returns `{ "observation": { ... } }` (admin view). Errors: 400, 401, 403, 404 `OBSERVATION_NOT_FOUND`, 409 `ALREADY_REVIEWED`. Approved observations become publicly listed; rejected ones stay visible only to the owner (with the reason) and admins.

## Later phases
Frontend integration (6, 7); end-to-end verification (8); AWS handoff (9).
