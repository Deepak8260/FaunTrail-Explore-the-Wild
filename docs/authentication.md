# Authentication and Authorization

## Design in one paragraph
Users sign in with email and password. The API returns a **short-lived access token** (JWT, 15 minutes) in the JSON body and sets a **refresh token** in an **HTTP-only cookie**. The frontend keeps the access token in memory only and sends it as `Authorization: Bearer <token>`. When it expires, the frontend calls `POST /auth/refresh`, which rotates the refresh token. Every session is a server-side row, so logout and revocation take effect immediately.

## Endpoints (`/api/v1/auth`)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/register` | none | Create a `user` account and sign in. 201 |
| POST | `/login` | none | Sign in. 200 |
| POST | `/refresh` | refresh cookie + CSRF header | Rotate refresh token, get a new access token. 200 |
| POST | `/logout` | refresh cookie + CSRF header | Revoke this session and clear the cookie. 200 |
| GET | `/me` | Bearer access token | Current user. 200 |

Success body for register/login/refresh: `{ "success": true, "data": { "user": {...}, "accessToken": "...", "expiresIn": 900 } }`. The user object is `{ id, name, email, role, createdAt }`. No password data is ever returned.

## Tokens and sessions
- **Access token**: HS256 JWT. Claims: `sub` (user id), `sid` (session id), `iss`, `aud`, `exp`. It carries **no role**. On every request the server loads the user and session from the database, so role changes, deleted users and logouts apply at once.
- **Refresh token**: 32 random bytes, base64url. Only its **SHA-256 hash** is stored (`refresh_tokens.token_hash`). Valid 7 days.
- **Cookie clearing on refresh**: the API clears the refresh cookie only when the token itself is rejected (4xx: missing, invalid, expired, reused). A server or database failure (5xx) leaves the cookie alone, so a short outage never signs users out.
- **Rotation and reuse detection**: each refresh revokes the old token and issues a new one. Presenting an already-used refresh token revokes **all** sessions of that user and returns `REFRESH_TOKEN_REUSED`.
- **Logout** revokes that session only (other devices stay signed in). Its access token stops working immediately because `sid` is checked on every request.
- **Frontend note**: two simultaneous refresh calls with the same cookie look like reuse and sign the user out. The frontend therefore sends only one refresh at a time (see [frontend.md](frontend.md)).

## Cookie behaviour
| Setting | Local development | Production |
|---|---|---|
| Name / path | `ft_refresh` / `/api/v1/auth` | same |
| HttpOnly | yes | yes |
| Secure | no (plain http) | **yes, enforced** (the server refuses to start otherwise) |
| SameSite | `strict` | `strict` (set `COOKIE_SAMESITE=lax` or `none` only if frontend and API end up on different sites; `none` requires Secure) |

`localhost:5173` and `localhost:5001` count as the same site, so the strict cookie works locally.

## CSRF
Only `/refresh` and `/logout` use the cookie, so only they need CSRF protection. Other endpoints use the Bearer header, which browsers do not attach automatically. The protection is: SameSite=Strict cookie, plus a required `X-Requested-With: FaunTrail` header (a cross-site page cannot add it without a CORS preflight, which strict CORS refuses), plus an `Origin` check against the allowed frontend origins.

## Passwords and accounts
- bcrypt, cost 12 (`BCRYPT_ROUNDS`). Password: 8+ characters, at most 72 bytes (bcrypt's limit, so nothing is silently truncated), at least one letter and one number.
- Email is trimmed and lower-cased; uniqueness is enforced by the database (`lower(email)` index), so concurrent duplicate sign-ups cannot both succeed.
- Login returns the same error for a wrong password and an unknown email, and does equivalent hashing work for both, to resist account enumeration.
- **Known trade-off:** registration reveals that an email is already taken (`EMAIL_TAKEN`). This is normal for sign-up forms and is rate-limited.
- Registration bodies are **strict**: an unknown field such as `role` is rejected with 400, not ignored.

## Authorization
`backend/src/middleware/authenticate.js` provides:
- `authenticate`: requires a valid access token and an active session; sets `req.user`.
- `requireRole('admin')`: 403 `FORBIDDEN` for other roles. The role comes from the database.
- `assertOwner(req, ownerId, { allowAdmin })`: for private records; throws 403 unless the caller owns it (or is an admin when allowed).

## Rate limiting
In-memory, per client IP, 15-minute window: general API 300; registration 20; login 20 **failed** attempts (successful logins do not count). Responses are 429 `RATE_LIMITED`. Counters live in one process, which is right for a single backend instance; use a shared store if the backend is ever scaled out. Behind a load balancer set `TRUST_PROXY` to the number of proxies so the real client IP is used.

## Creating the first admin
There is deliberately **no HTTP endpoint** for this and no way to self-promote.
```bash
cd backend
ADMIN_NAME="Site Admin" ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-strong-password-1' npm run admin:create
```
- Hashes the password; never prints it. Passing it inline (as above) keeps it out of files.
- If the email already exists it changes **nothing** (no password reset, no promotion).
- Refuses when `NODE_ENV=production`. **Production procedure:** run it once from a trusted shell on the server with `NODE_ENV=production ALLOW_PRODUCTION_ADMIN_BOOTSTRAP=true`, supplying `ADMIN_PASSWORD` from your secrets manager for that single command, then do not persist these variables anywhere. Change the password after first sign-in.

## Environment variables
`JWT_ACCESS_SECRET` (required, 32+ chars, never the example placeholder), `JWT_ISSUER`, `JWT_AUDIENCE`, `ACCESS_TOKEN_TTL_MINUTES`, `REFRESH_TOKEN_TTL_DAYS`, `BCRYPT_ROUNDS`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `TRUST_PROXY`, `RATE_LIMIT_*`. Generate the secret with `openssl rand -hex 32`. `scripts/setup-env.sh` does this for you locally. Rotating the secret signs everyone out.

## Not implemented (by design, for now)
Email verification, password reset, account lockout beyond rate limiting, MFA.
