# Database

PostgreSQL 16. Tables and columns use `snake_case`. Local and AWS RDS use the same migrations.
Image bytes are never stored in PostgreSQL, only `bucket_name` and `object_key` references.

## Tables
| Table | Purpose | Key rules |
|---|---|---|
| `categories` | Animal groups | `name` unique |
| `animals` | Species profiles | `slug` unique; `category_id` FK; `conservation_status` limited to IUCN names; `interesting_facts` is `TEXT[]`; trigram (GIN) indexes on `common_name`, `scientific_name` for search |
| `animal_images` | Image references per animal | unique `(animal_id, object_key)`; **at most one primary per animal** (partial unique index); `image_type` is `photo` or `illustration` |
| `users` | Accounts | email unique case-insensitively (`lower(email)` index); `role` is `user` or `admin` |
| `favourites` | User ↔ animal | unique `(user_id, animal_id)` |
| `observations` | Sightings | `status` is `pending` (default), `approved` or `rejected`; `reviewed_by` nullable FK |
| `observation_images` | Image references per observation | unique `(observation_id, object_key)`; `upload_intent_id` is UNIQUE, so one verified upload attaches once; also stores `content_type`, `size_bytes` |
| `refresh_tokens` | Server-side sessions | stores only the SHA-256 hash of the refresh token; `revoked_at`, `expires_at`; cascades with the user |
| `upload_intents` | Every presigned upload | `public_id` (random UUID shown to the browser); server-generated unique `object_key`; `status` pending / completed / rejected; `etag` fingerprint saved at verification; expires |
| `schema_migrations` | Applied migrations | created by the runner, not part of `schema.sql` |

Deleting a user removes their favourites and observations (cascade). Deleting an animal removes its images and favourites. A category cannot be deleted while animals use it. `updated_at` is maintained by a trigger.

## Migrations
| File | Creates |
|---|---|
| `001_create_categories_and_animals.sql` | `pg_trgm`, `set_updated_at()`, `categories`, `animals` |
| `002_create_animal_images.sql` | `animal_images` |
| `003_create_users.sql` | `users` |
| `004_create_favourites.sql` | `favourites` |
| `005_create_observations.sql` | `observations` |
| `006_create_observation_images.sql` | `observation_images` |
| `007_create_refresh_tokens.sql` | `refresh_tokens` |
| `008_create_upload_intents.sql` | `upload_intents`; extra columns on `observation_images` |
| `009_add_upload_intent_etag.sql` | `upload_intents.etag` |

The runner (`backend/src/database/migrate.js`) applies files in numeric order, each in its own transaction, records them in `schema_migrations`, skips applied ones, takes an advisory lock so two runners cannot collide, and stops at the first failure (that migration is rolled back; later ones are not run). Never edit an applied migration; add a new numbered file.

`database/schema.sql` is **generated** from the migrations by `scripts/build-schema.sh`. `scripts/check-schema.sh` proves it matches a migrated database.

## Seed data
`database/seeds/data.json` holds 5 categories and 15 animals (Mammals 5, Birds 3, Reptiles 3, Amphibians 2, Fish 2). Each animal has 3 images in `database/seeds/images/<slug>/` (`primary.jpg`, `gallery-1.jpg`, `gallery-2.jpg`), uploaded to `animals/<slug>/<name>.jpg`.
Images are real photographs from Wikimedia Commons (3 per animal: `primary.jpg`, `gallery-1.jpg`, `gallery-2.jpg`), stored in `database/seeds/images/<slug>/`. `database/seeds/image-credits.csv` lists the title, author, licence and source page of every photo; the seed turns each row into the caption shown on the animal page (`Photo by <author> (<licence>), via Wikimedia Commons`) and stores it in `animal_images.attribution`. The licences (mostly CC BY-SA, some CC BY / CC0 / public domain) require that credit, so keep the CSV complete when adding or replacing photos: a test fails if any photo has no credit. Re-running `npm run seed` replaces the stored images and removes database rows for images the seed no longer provides.
`npm run seed` is idempotent (upserts rows, overwrites objects).
