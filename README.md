# VYORA

**Intelligence beneath the surface.** VYORA is an agricultural intelligence platform for Bihar maize. The React frontend supports self-service onboarding (English/Hindi), farm and field management, field observations with private photographs, Blood assessments, and a persistent field-level Plant Black Box: an append-only chronological timeline, crop lifecycle/stage history, interventions, follow-ups, observation comparison, assessment-version evolution and deterministic field summary. The Blood domain engine owns observation validation, diagnostic rules, evidence/hypothesis ranking, recommendations, assessment versioning, root-zone logic, longitudinal comparison/evolution and field-summary interpretation; the Node API is a thin transport/auth/persistence adapter.

-Deployment link : https://vyora-indol-seven.vercel.app

## Stack
- React 18 + TypeScript 5 + Vite 6 frontend (`apps/web`)
- Inline lightweight i18n (`apps/web/src/i18n`) with farmer-facing English and Hindi; no i18n dependency added
- Node.js API transport using built-in `node:http` + Zod request validation (`services/api`)
- Blood 0.0.23 domain engine (`services/blood-poc/main.blood`), invoked as a subprocess JSON contract
- PostgreSQL / Supabase persistence adapter via `pg` + SQL migrations `001_initial.sql`, `002_photographs_storage.sql`, `003_profiles_and_field_details.sql`, `004_area_precision.sql`, `005_plant_black_box.sql` (append-only timeline/crop-stage history, crop lifecycle fields, structured interventions/follow-ups, RLS + append-only triggers)
- Supabase Auth for self-service accounts: email/password sign-up, email confirmation (with resend), sign-in, session restore/refresh, logout, forgot-password/recovery link and password update
- Farmer profiles (`profiles` table, RLS) with resumable onboarding, preferred language, state/district, primary crops and optional experience
- Plant Black Box (field-level, bilingual): append-only timeline with All/Observations/Assessments/Photographs/Interventions/Crop stages/Follow-ups filters and stable pagination; crop lifecycle/stage recording with correction history, harvest details; farmer-recorded interventions; scheduled/completed/cancelled follow-ups with overdue and outcome tracking; any-two-observation comparison; assessment evolution across versions; deterministic field summary with known vs missing information.
- Private Supabase Storage bucket `field-photos` for photographs (short-lived signed URLs); local upload directory fallback in dev
- Node built-in test runner (`node --test`)

## Setup and commands
Requires Node.js/npm and the installed Blood 0.0.23 binary (`~/.local/blood/blood` or `BLOOD_BIN`). From the repository root:

```sh
npm install
npm run api:migrate   # requires DATABASE_URL (Supabase/PostgreSQL)
npm run dev:api       # API on http://127.0.0.1:8787 (local JSON store + local uploads by default)
npm run dev           # frontend on http://127.0.0.1:5173
npm run typecheck
npm test              # frontend tests + API/Blood integration tests
npm run test:api
npm run build
npm run check         # typecheck + tests + production build
npm run start:api     # production API start (set env; NODE_ENV=production fails closed)
npm audit
```

Copy `.env.example` for all environment variables. Local development needs no Supabase credentials: with `NODE_ENV` unset and no `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, the API uses `VYORA_AUTH_MODE=dev`, a local JSON store and local upload directory, and the workspace needs no sign-in. Production requires `NODE_ENV=production`, `DATABASE_URL`, `VYORA_AUTH_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, and a frontend built with `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` (plus `VITE_API_BASE_URL` and API `VYORA_CORS_ORIGINS`).

### Blood compiler checks
From `services/blood-poc`:
```sh
~/.local/blood/blood test
~/.local/blood/blood check
~/.local/blood/blood lint
```

## Production deployment (Vercel + Render + Supabase Cloud)

Target topology:
- **Frontend:** Vercel static Vite build from this repository, output `apps/web/dist`.
- **API + Blood runtime:** Render Docker web service built from the repository-root `Dockerfile`, running `node services/api/server.mjs` and the real Blood 0.0.23 engine.
- **Data/Auth/Storage:** Supabase Cloud PostgreSQL, Auth, and private Storage bucket `field-photos`.

### Why Render needs Docker (Blood runtime)
The local `~/.local/blood/blood` is a macOS Mach-O binary and cannot run on Render's Linux nodes. Blood publishes prebuilt Linux toolchains for `linux-x86_64` (Render) and `linux-arm64` at `https://github.com/anomalyco/blood/releases/download/v0.0.23/`; Linux also requires glibc 2.27+ and Clang 16+ for `blood run`. The `Dockerfile` therefore:
- uses `node:24-trixie-slim` (glibc 2.41, Clang 19 via `apt-get install clang`);
- downloads the architecture-matched `blood-0.0.23-*.tar.gz` plus `SHA256SUMS.txt`, verifies SHA-256, and extracts to `/opt/blood` (`BLOOD_BIN=/opt/blood/blood`);
- runs `npm ci --omit=dev` using the root lockfile (root dependencies include `pg` and `zod`);
- builds as the unprivileged `node` user and verifies `/opt/blood/blood --version`, `blood check`, `blood test` and a real stdin/stdout `blood run main.blood` assessment against `services/blood-poc`;
- sets `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT=10000`, and starts `node services/api/server.mjs`.
- copies the Supabase Root 2021 CA from `deploy/supabase-root-2021-ca.pem` into the image at `/opt/supabase/ca.pem`; the Render `DATABASE_URL` should use verified TLS with `sslmode=verify-full&sslrootcert=/opt/supabase/ca.pem` (for Supabase Cloud hosts the API applies these defaults when the CA is present and the query parameters are absent, without overriding explicit `sslmode`/`sslrootcert` values).

### Render configuration (exact)
A Render Blueprint is provided in `render.yaml`; you can also enter these values in the Render dashboard:
- **Repository:** `https://github.com/Nyuvan/VYORA`
- **Root Directory:** repository root (leave empty / `.` — do not set `services/api`, because the Docker build needs the root lockfile and `services/blood-poc`)
- **Runtime:** Docker
- **Dockerfile Path:** `./Dockerfile`
- **Docker Build Context:** `.`
- **Docker Command / Start Command:** `node services/api/server.mjs`
- **Health Check Path:** `/health`
- **Auto-Deploy:** on commit to `main` (optional)

Required Render environment variables (names match `services/api/config.mjs` / `.env.example`):
| Key | Value / source |
| --- | --- |
| `NODE_ENV` | `production` (also set in Dockerfile) |
| `HOST` | `0.0.0.0` (also set in Dockerfile) |
| `PORT` | `10000` (Render injects `PORT`; app binds to `$HOST:$PORT`) |
| `BLOOD_BIN` | `/opt/blood/blood` (also set in Dockerfile) |
| `VYORA_AUTH_MODE` | `supabase` |
| `DATABASE_URL` | Supabase Cloud PostgreSQL connection string (server-only secret). Use verified TLS: append `?sslmode=verify-full&sslrootcert=/opt/supabase/ca.pem`; the Docker image copies the Supabase root CA to that path. |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase anon / publishable key |
| `SUPABASE_SECRET_KEY` | Supabase new secret key (`sb_secret_...`, server-only secret) |
| `SUPABASE_STORAGE_BUCKET` | `field-photos` (optional; defaults to `field-photos`) |
| `VYORA_CORS_ORIGINS` | `https://<actual-vercel-production-domain>` plus any explicit custom origins, comma-separated, no trailing slash |

For PostgreSQL-backed deployments, `/health` also returns `databaseTls: { encrypted, authorized }` from the live pooled connection; both must be `true`. The API never disables certificate verification for Supabase Cloud hosts.

Do not set `VYORA_DEV_USER_ID`, `VYORA_STORE_PATH`, `VYORA_UPLOAD_DIR`, `VITE_*` or `BLOOD_VERSION` on Render production. Production config fails closed at startup unless `DATABASE_URL`, `VYORA_AUTH_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SECRET_KEY` are present; with those set, `PgStore` and `SupabaseStorage` are used (no FileStore/local-upload/dev-auth fallback).

### Vercel configuration (exact)
Repository-root `vercel.json` sets:
- **Framework:** Vite
- **Root Directory:** repository root (`.`) — if the existing Vercel project is pinned to `apps/web`, change Root Directory to the repository root so this config applies
- **Install Command:** `npm ci`
- **Build Command:** `npm run build -w @vyora/web`
- **Output Directory:** `apps/web/dist`
- **SPA rewrite:** all paths → `/index.html` (so `/demo` works on direct navigation)

Vercel build-time environment variables (Production, and Preview only if testing against a non-production API):
| Key | Value |
| --- | --- |
| `VITE_API_BASE_URL` | Public Render API origin, e.g. `https://<render-service>.onrender.com` (no trailing slash) |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon / publishable key |

Never add `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `VYORA_*`, `BLOOD_BIN`, or any other server secret to Vercel or any `VITE_*` variable; Vite inlines `VITE_*` into the browser bundle. Redeploy after changing any `VITE_*` value because they are baked at build time. A production frontend build without `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` shows a configuration error instead of the workspace.

### Supabase Cloud requirements
1. **PostgreSQL:** create the project and obtain a server-only connection string (`DATABASE_URL`; use verified TLS, e.g. `?sslmode=verify-full&sslrootcert=/opt/supabase/ca.pem` in the Render image, and use Supabase's session pooler if your network only has IPv4). Apply migrations `001`–`005` with the procedure below.
2. **Auth:** enable Email provider with email/password sign-up and **Confirm email**; set the Site URL to the Vercel production origin; add Redirect URLs for `https://<vercel-production-domain>/demo` and each custom domain's `/demo` (the browser sends `redirect_to=${window.location.origin}/demo` for confirmation and recovery). Configure production SMTP plus the Confirm signup and Reset password email templates.
3. **Storage:** migration `002_photographs_storage.sql` creates/ensures the private `field-photos` bucket (5 MiB limit, JPEG/PNG/WebP) when the `storage` schema exists (Supabase Cloud has it). Do not make the bucket public; the API uploads and signs URLs server-side with the service-role key via owner-scoped routes.
4. **Keys:** the anon/publishable key is safe for browser Auth and API Auth verification; the service-role key stays only in Render. Never commit either.

### Safe production migration procedure (not run by this repo)
Migrations are **manual and intentional**; the API start command never applies migrations automatically. Migration files `001`–`005` must not be edited after being applied.

1. Confirm a Supabase backup / point-in-time recovery window exists; review `services/api/migrations/001_initial.sql` through `005_plant_black_box.sql`. On a prior staging/preview project, validate the procedure with the same files.
2. From a trusted machine with Node.js and this repository checkout, install dependencies (`npm ci`) and provide the hosted `DATABASE_URL` through your shell/environment manager (never commit it, never pass it to Vercel):
   ```sh
   export DATABASE_URL='postgresql://...hosted-supabase-connection-string...'
   npm run api:migrate
   ```
3. The runner (`services/api/migrate.mjs`) creates `schema_migrations` if needed, reads sorted `.sql` files, skips versions already recorded, and applies each unapplied file inside a single transaction, then records it. On any error that migration rolls back; fix and rerun (safe/idempotent for already-applied files).
4. Verify in the Supabase SQL editor:
   ```sql
   select version, applied_at from schema_migrations order by version;
   ```
   Expect `001_initial.sql` through `005_plant_black_box.sql`. `005` should leave append-only triggers on `historical_events` and `crop_stage_history` and RLS enabled with owner policies.
5. Deploy/start the Render API only after migrations succeed.

### CORS audit
`services/api/server.mjs` uses exact origin matching from `VYORA_CORS_ORIGINS` (comma-separated, trimmed). When the request `Origin` is in the list, it returns that origin in `Access-Control-Allow-Origin` plus `Vary: Origin`; otherwise no CORS header is sent. When `NODE_ENV=production`, localhost/127.0.0.1 are **never** implicitly allowed, and there is no wildcard or automatic Vercel preview-domain matching. Set `VYORA_CORS_ORIGINS` to only the actual Vercel production domain (for example `https://<your-project>.vercel.app`) and any explicitly configured custom domains (list both apex and `www` if both are used), with no trailing slashes. After changing it, restart/redeploy the Render service.

### Health and production verification
`GET /health` executes a PostgreSQL `select 1`: `200` returns `{ ok: true, service: "vyora-api", database: "ok", storage: "supabase", auth: "supabase" }`; `503` when the database is unreachable. Render polls this path for readiness. Blood is verified during the Docker build (`blood --version`, `check`, `test`, and a real `blood run main.blood` assessment); runtime Blood failures during API requests return `502 BLOOD_RUNTIME_ERROR`. Unauthenticated API requests to `/api/v1/*` return `401 AUTH_REQUIRED`.

Deployment order: (1) Supabase project, migrations, Auth/SMTP/redirect/storage; (2) Render Docker service with env vars, then confirm `https://<render-service>.onrender.com/health` is `200` and `/api/v1/profile` without a token is `401`; (3) Vercel with `VITE_API_BASE_URL` pointing to Render, deploy, note the actual production domain; (4) set `VYORA_CORS_ORIGINS` on Render to that domain and redeploy; (5) sign up/confirm/sign in on the Vercel URL and run a field + observation + Blood assessment smoke test.

## Product flow
- `/` presents the editorial VYORA story and a Growing Root SVG whose root progress and captions follow real scroll position, bilingual shell, reduced-motion handling.
- `/demo` shows the auth flow when Supabase Auth is configured: create account, email confirmation notice/resend, sign in, forgot password, recovery link → set new password, session restore/refresh, logout, expired/invalid-link handling. Production builds without Supabase env fail closed with a configuration message.
- After first sign-in, a 3-step resumable onboarding collects name, preferred language (English/Hindi), state/district (Bihar default region, any Indian state selectable), primary crops and optional farming experience; partial progress persists and completed onboarding is skipped. Profile details remain editable, and language is synced between `localStorage`, profile and UI.
- Workspace: create/edit farms (name, state/district, optional area) and plots/fields (name, crop, season, optional sowing date, area + hectare/acre unit, soil context); submit scout observations distinguishing observed/farmer-reported/measured/missing; upload private photographs; run the Blood assessment; inspect bilingual evidence, hypotheses, missing information, recommendations, root-zone inferred vs measured layers, timestamps, assessment versions and field history/follow-ups.
- Plant Black Box panel on each field: overview with deterministic field summary, counts, known vs missing info, latest observation/assessment and upcoming/overdue follow-ups; paginated timeline with filters and provenance/source labels; compare any two observations through Blood showing new/persistent/no_longer_reported/unchanged/missing items with source dates and careful wording; assessment evolution between consecutive versions; forms to record a crop stage (or correction), crop cycle/harvest details, a farmer-reported intervention, schedule a follow-up, and mark it completed with outcome notes or cancelled. All new copy is available in English and Hindi, with mobile-usable responsive layout.
- “Reset sample demo” creates a labelled sample Bihar maize scenario through the API, including a Blood assessment and follow-up intervention.

## API endpoints
- `GET /api/v1/profile`, `PUT /api/v1/profile`, `PATCH /api/v1/profile` (Zod-validated partial profile/onboarding updates; ownership from verified auth only)
- `POST /api/v1/farms`
- `GET /api/v1/farms` (`?limit=&offset=`)
- `PATCH /api/v1/farms/:id`
- `POST /api/v1/fields`
- `GET /api/v1/fields` (optional `?farmId=`, `?limit=&offset=`)
- `GET /api/v1/fields/:id`
- `PATCH /api/v1/fields/:id`
- `POST /api/v1/observations`
- `POST /api/v1/observations/:id/assess`
- `POST /api/v1/observations/:id/photos` (raw image body: JPEG/PNG/WebP, max 5 MiB; image MIME type in request `content-type`, filename via `x-file-name`)
- `GET /api/v1/observations/:id/photos`
- `GET /api/v1/photographs/:id/url` (short-lived signed URL in Supabase storage; local content URL in dev)
- `GET /api/v1/photographs/:id/content` (local dev storage only)
- `GET /api/v1/fields/:id/history`
- `GET /api/v1/fields/:id/timeline` (`?filter=all|observations|assessments|photographs|interventions|crop_stages|follow_ups&limit=&offset=`; default limit 20, max 100)
- `GET /api/v1/fields/:id/intelligence` (deterministic field summary; Blood `mode: "intelligence"`)
- `GET /api/v1/fields/:id/crop-cycle`, `PATCH /api/v1/fields/:id/crop-cycle`
- `POST /api/v1/fields/:id/crop-stages`
- `GET /api/v1/fields/:id/interventions`, `POST /api/v1/fields/:id/interventions`
- `GET /api/v1/fields/:id/follow-ups`, `POST /api/v1/fields/:id/follow-ups`, `PATCH /api/v1/follow-ups/:id`
- `GET /api/v1/observations/:id/comparison/:otherObservationId` (Blood `mode: "compare"`)
- `GET /api/v1/assessments/:id/evolution` (Blood `mode: "evolution"`)
- `GET /api/v1/assessments/:id`
- `GET /health`

Every user-owned query is filtered by the authenticated owner id. With `VYORA_AUTH_MODE=supabase`, bearer tokens are verified through Supabase Auth's `/auth/v1/user` endpoint; client-supplied user IDs in headers or bodies are ignored. No custom JWT or crypto is implemented. Photograph storage paths/buckets are never returned to clients; only signed URLs (or owner-checked local URLs) and metadata are returned. Area inputs accept `areaValue` + `areaUnit` (`hectare`|`acre`); API normalizes `areaHectares` with acre = 0.40468564224 ha rounded to 4 decimals.

## Trust and limitations
- Blood's assessment is deterministic triage, not a calibrated probability or diagnosis. It does not claim live AI vision, sensors, weather, citations, or yield improvement.
- Photographs are visual records only, stored privately, never analyzed by AI and never proof of underground soil/root conditions.
- Blood's crypto/TLS are unaudited and unused; TLS must be terminated by managed infrastructure and the API must never expose database/service-role credentials to the browser.
- Live PostgreSQL/Auth/Storage integration tests are skipped unless `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SECRET_KEY` are configured. Verification used a local Supabase CLI stack (real PostgreSQL, Auth with confirmations, Mailpit email capture, Storage), not a hosted production Supabase project.
- Hosted Supabase SMTP delivery, redirect URL allow-list and email templates were not verified against a cloud project; local confirmations and recovery emails were verified end to end via Mailpit.
- Hindi Blood strings are a presentation-only lookup dictionary (`BLOOD_HI`); unknown future Blood strings fall back to English. Legal/soil-science strings emitted by Blood would need adding to that dictionary when the engine changes.
- Plant Black Box follow-ups are in-app reminders only; there is no browser notification, push, email or SMS delivery. Closed follow-ups (`completed`/`cancelled`) are immutable and return `409 FOLLOW_UP_CLOSED` on attempts to reopen.
- Longitudinal comparison and field intelligence are deterministic summaries of recorded data only: they make no causal intervention claim, do not infer crop stage from calendar time, do not predict yield, and list missing information explicitly. Comparison only produces a meaningful result for compatible records (same field, different observations); otherwise Blood returns `meaningful: false` with a reason.
- Migration `005_plant_black_box.sql` was applied to the local Supabase stack and verified; hosted production migration is not yet performed.
- The local JSON file store and local uploads are development fallbacks only; production config fails closed at startup without PostgreSQL + Supabase Auth + storage credentials.
- Production Vite build emits non-fatal Zod Rollup annotation warnings.
- No commit or push was made in this milestone.

See `ARCHITECTURE.md`, `DECISIONS.md`, `TASKS.md`, `HANDOFF.md`, and [`MOTION.md`](MOTION.md) for architecture, motion rules, and verification state.
