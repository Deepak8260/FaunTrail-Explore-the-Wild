# Frontend

React 19 + Vite + React Router, plain CSS, Axios. All data comes from the backend API ([api-contract.md](api-contract.md)); nothing is simulated in the browser.

## Pages
| Route | Access | What it does |
|---|---|---|
| `/` | public | Hero search, featured species, categories, recently added |
| `/explore` | public | Search, category filter, sort, pagination (all in the URL) |
| `/animals/:slug` | public | Animal profile; signed-in users can add/remove it from favourites |
| `/login`, `/register` | public | Account forms; returns the user to the page they came from |
| `/observations` | public list; "My submissions" needs sign-in | Approved sightings, and the user's own sightings with their status |
| `/observations/:id` | approved: anyone; pending/rejected: owner or admin | Details; photos only for owner/admin |
| `/observations/submit` | signed in | Report a sighting (1–5 photos) |
| `/favourites` | signed in | Saved animals, remove with confirmation |
| `/admin` | admin | Counts of pending / approved / rejected |
| `/admin/observations` | admin | Review queue and filters |
| `/admin/observations/:id` | admin | Photos, approve, or reject with a reason |

`ProtectedRoute` and `AdminRoute` only improve navigation. **The backend decides who may do what**: a hidden page can still be requested, and the API refuses it (403/404). The browser check in the Phase 07 report covers this.

## Sessions in the browser
- The **access token is kept in memory only** (`services/tokenStore.js`), never in localStorage/sessionStorage. A page reload restores the session through the HTTP-only refresh cookie.
- One non-secret flag, `ft_has_session` in localStorage, only says "try restoring a session". It stops visitors who never signed in from sending a pointless refresh request. It grants nothing and is cleared on logout or expiry.
- **Only one refresh at a time** (`services/session.js`). The backend treats a refresh token used twice as theft and revokes every session. Concurrent expired requests, React StrictMode's double effect and (where supported) other tabs all share one refresh (Web Locks API).
- An expired access token is refreshed once and the request is replayed. A rejected refresh, a revoked session or an invalid token clears the session, sends the user to `/login` and shows "Your session has expired". A network failure or server error during refresh does **not** sign the user out: the auth status becomes `unavailable`, protected pages show "We could not check your session" with a retry button (no redirect to `/login`), and the navbar shows "Reconnect". `/account` (signed-in only) shows the profile from `GET /auth/me` and a sign-out button.
- `/auth/refresh` and `/auth/logout` send the CSRF header `X-Requested-With: FaunTrail`.
- Login/register only follow redirects to paths inside the app.

## Uploading a photograph
`SubmitObservationPage` → `uploadService.uploadPhoto` for each file: `POST /uploads/presign` → `PUT` straight to storage (plain Axios call without the API token or cookies, with exactly the signed headers, progress shown) → `POST /uploads/complete` → `POST /observations` with the verified `uploadIds`. Already verified photos are not uploaded again when the user retries after an error; if the server says an upload expired or was used, the photos are reset and re-uploaded on the next submit. Files are checked (type, 5 MB) in the browser for fast feedback only: the server re-checks everything.

Private photographs are never given a permanent address: `PrivatePhoto` asks `GET /observations/:id/images/:imageId/url` (owner/admin only) and displays the 5-minute link, asking again if it has expired. Public views carry image ids only, so no photo is requested for them.

## Commands
```bash
cd frontend
npm run dev      # Vite on :5173
npm test         # vitest + Testing Library
npm run lint
npm run build
```
