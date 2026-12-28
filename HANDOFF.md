# Handoff

## Current state
Canonical project: `/Users/ny/Public/Planto/VYORA`. **Milestone 5 (Plant Black Box & Longitudinal Agricultural Intelligence)** is implemented on top of Milestones 1–4, and deployment preparation for Vercel (frontend) + Render Docker (API + real Blood) + Supabase Cloud (PostgreSQL/Auth/private Storage) is complete. A farmer can create a field, record observations and Blood assessments, upload private photos, and use the field-level Plant Black Box in English or Hindi to see a deterministic summary of known vs missing information, browse a filtered/paginated append-only timeline, compare any two observations, inspect assessment-version evolution, record crop stages with correction history and harvest details, log farmer-reported interventions, and schedule/complete/cancel in-app follow-ups. Persistence is PostgreSQL/Supabase with migration `005_plant_black_box.sql`; local JSON store mirrors M5 behavior for dev. No deployment has been executed; all working-tree changes remain uncommitted (no commit/push).

## Implemented in M5
- **Blood (`services/blood-poc/main.blood`)**: `compare_observations`, `evolve_assessment`, `summarize_field`, diff helpers, invalid-input handling, and top-level `mode` dispatch (`compare`/`evolution`/`intelligence`; default assessment) on the existing stdin/stdout contract. Comparison statuses: symptoms `new|persistent|no_longer_reported`; standing water `new|persistent|no_longer_reported|unchanged`; soil test `new|persistent|no_longer_reported|missing`; non-meaningful (different field/same observation/empty IDs) returns `meaningful: false` + reason. Evolution produces `persistent|no_longer_reported|new` diffs with provenance (hypotheses/recommendations inferred, evidence observed, missing missing) and engine-version-change flag. Intelligence returns changes, missing information, cautions, engine version.
- **API (`services/api`)**: routes `GET /fields/:id/timeline`, `GET /fields/:id/intelligence`, `GET/PATCH /fields/:id/crop-cycle`, `POST /fields/:id/crop-stages`, `GET/POST /fields/:id/interventions`, `GET/POST /fields/:id/follow-ups`, `PATCH /follow-ups/:id`, `GET /observations/:id/comparison/:otherId`, `GET /assessments/:id/evolution`. Timeline filters `all|observations|assessments|photographs|interventions|crop_stages|follow_ups`, default limit 20/max 100, ordering `recorded_at desc, created_at desc, id desc`. Event types: `field_created`, `field_info_updated`, `crop_planted`, `crop_stage_recorded`, `observation_submitted`, `photograph_uploaded`, `assessment_generated`, `assessment_updated`, `assessment_superseded`, `intervention_recorded`, `follow_up_scheduled`, `follow_up_completed`, `follow_up_cancelled`, `harvest_recorded`. Legacy `kind` values remain. Blood runtime failures return `502 BLOOD_RUNTIME_ERROR`; invalid UUIDs return 404; closed follow-up reopen returns `409 FOLLOW_UP_CLOSED`. Legacy follow-up POST semantics preserved (`kind: "intervention"` → intervention; plain without dueDate → completed, with dueDate → pending; intervention type defaults `other`).
- **Migration `005_plant_black_box.sql`** (incremental; do not edit applied migrations): extends `historical_events` (event_type/source_record_id/provenance check/created_at, indexes, select+insert RLS policies, append-only BEFORE UPDATE trigger via `vyora_append_only_guard`), adds crop-cycle harvest/notes fields, creates append-only `crop_stage_history` (stage check enum, observed_on, provenance, supersedes_stage_id, RLS, trigger), adds structured intervention columns/checks, adds follow-up due_date/reason/assessment_id/crop_cycle_id/status check/completed_at/outcome_notes/indexes. Deletes remain allowed for FK/account cascade cleanup.
- **Stores**: `fileStore.mjs` and `pgStore.mjs` parity for M5; PostgreSQL writes that emit events run in transactions with rollback on failure; timeline photo enrichment returns signed/local URL only (never raw storage path).
- **Frontend**: `features/blackbox/PlantBlackBox.tsx` + `blackboxI18n.ts` integrated into `VyoraWorkspace` for the active field. Tabs: Overview (counts, deterministic summary, known vs missing, latest observation, crop cycle, pending/overdue follow-ups, recent interventions, latest assessment, comparison/evolution shortcut), Timeline (filters + pagination + source/provenance labels), Compare observations (defaults to previous/latest), Assessment evolution (select version), Record & follow-ups (stage/correction, crop cycle/harvest/notes, intervention, follow-up scheduling, complete with outcome, cancel). `apiClient.ts` has typed M5 methods; `.vyora-bb-*` styles in `workspace.css` include 640/900px responsive rules and reduced-motion support. Workspace post-save refresh is silent so the active tab/form state/notice persists; Plant Black Box refreshes when observations/assessments change.
- **Deployment preparation**: root `Dockerfile` (node:24-trixie-slim + Clang 19 + checksum-verified official Blood 0.0.23 Linux x86_64/arm64 tarball in `/opt/blood`), `.dockerignore`, `render.yaml` blueprint, `vercel.json` (Vite build from repo root, output `apps/web/dist`, SPA rewrite to `/index.html`), explicit root `zod` dependency (already imported by the API; lockfile updated), and `.env.example` updated with deployment/CORS/migration notes. `README.md` has exact Render/Vercel/Supabase/migration instructions.
- **Docs**: `AGENTS.md`, `README.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `TASKS.md`, `HANDOFF.md` updated for M5 and deployment prep.

## Deployment prep verified (observed results)
- `docker build --platform linux/amd64 -t vyora-api:render-test .` succeeded. Build installed Blood 0.0.23 with SHA-256 verification and passed `blood --version`, `blood check`, `blood test` (7 passed) and a real `blood run main.blood` JSON smoke check as the unprivileged `node` user.
- Running the image with incomplete production env failed closed: `Production configuration is incomplete. Set: DATABASE_URL, VYORA_AUTH_MODE=supabase, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY`.
- Running the image with simulated Render production env against local Supabase PostgreSQL/Auth/Storage: `/health` returned `200 {"ok":true,"service":"vyora-api","database":"ok","storage":"supabase","auth":"supabase"}`; unauthenticated `/api/v1/profile` returned `401 AUTH_REQUIRED`; CORS allowed only configured origins (`https://vyora-e2e.vercel.app`, `https://custom.example.test`) and emitted no `Access-Control-Allow-Origin` for `http://127.0.0.1:5173` or `https://evil.example`; with auth mocked only for token verification, real PostgreSQL + real container Blood flow created farm/field/observation/assessment (`engineVersion: vyora-bihar-maize-v1`) and timeline (`4` events).
- Final verification with local Supabase env (real local Postgres/Auth/Storage): `npm test` passed (frontend 18/18, API/Blood 45/45, 0 skipped), `npm run typecheck` passed, and the production Vite build succeeded with `VITE_API_BASE_URL`/`VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` set. Local Supabase stack was stopped with `--no-backup` afterward. (An earlier concurrent live run hit a transient local Supabase Auth `504` on admin user creation; the sequential/warm rerun passed all 45/45.)
- `services/blood-poc`: local `blood check` ok, `blood lint` 0 findings, `blood test` 7/7.
- `vercel.json` and `render.yaml` parse as valid JSON/YAML.

## Verified in M5 pass (observed results)
- Blood 0.0.23 from `services/blood-poc`: `blood check` ok; `blood lint` 0 findings; `blood test` **7 passed / 0 failed**.
- Frontend: `npm run typecheck` passed; `npm run test -w @vyora/web` **18/18 passed**.
- Full repo: `npm run check` with local Supabase env **passed** — frontend 18/18, API/Blood **45/45 passed, 0 skipped**, production Vite build succeeded (152 modules; known non-fatal Zod Rollup annotation warnings).
- API M5 coverage (`services/api/tests/milestone5.test.mjs`, 6 tests): timeline ordering/filter/pagination/provenance/owner isolation; crop lifecycle/stage corrections/harvest/validation; interventions/follow-ups/overdue/closure/persistence; comparison/evolution via Blood; deterministic intelligence summary; Blood runtime 502 on compare/evolution/intelligence and write rollback on failure.
- Local Supabase CLI stack (`vyora-local`, API 55321 / DB 55322 / Mailpit 55324; real PostgreSQL, Auth, Storage): migrations `001`–`005` applied; `pg.test.mjs` M5 PG test verified timeline events, stage correction history, harvest, interventions, follow-up schedule/complete/cancel + `409 FOLLOW_UP_CLOSED`, timeline filters/pagination/determinism, append-only UPDATE rejection on both history tables, RLS select isolation and foreign-field insert non-visibility; live Supabase test verified full HTTP M5 flow including photo timeline signed URL (no storagePath leak), comparison, evolution, intelligence, owner denial on every new route, and invalid UUID 404.
- M5 Browser E2E (system Chrome headless, production build served at `http://127.0.0.1:4173`, production-config API `http://127.0.0.1:8787`, local Supabase): **10/10 checks passed** — create field + Plant Black Box empty/known-vs-missing; observation + assessment; timeline filter/provenance/source; stage + intervention + overdue follow-up completion with outcome + pending follow-up; second observation; comparison with new/persistent/not-reported/missing; assessment evolution previous/current versions; reload persistence (counts, 2-page timeline pagination, comparison); unauthorized denial (404/401 on all M5 routes); 390×844 mobile no horizontal overflow on every tab with Hindi rendering and profile persistence. Earlier M4 E2E 18/18 (auth/onboarding/photo upload/recovery) remains valid.
- Browser run surfaced and fixed: post-save refresh unmounting workspace (now silent refresh), Plant Black Box stale summary after new observation/assessment (now refreshes on history change).

## Dependencies
No new dependencies added in M5 or deployment prep. Root runtime dependencies are explicitly `pg` and `zod` (both already used by the API; `zod` was previously only declared in the web workspace); `@types/pg` is dev-only. React/Vite existing; i18n stays inline; Playwright remains an external cached tool outside tracked source.

## Required external configuration (hosted production)
Copy `.env.example` values:
- **Render API (Docker):** repo root build context, `Dockerfile` `./Dockerfile`, start command `node services/api/server.mjs`, health check `/health`; env `NODE_ENV=production`, `HOST=0.0.0.0`, `PORT` (Render injects; Dockerfile default `10000`), `BLOOD_BIN=/opt/blood/blood`, `VYORA_AUTH_MODE=supabase`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, optional `SUPABASE_STORAGE_BUCKET` (default `field-photos`), `VYORA_CORS_ORIGINS` (actual Vercel production origin + any custom origins, exact comma-separated, no trailing slash/wildcards). Missing values fail closed at startup; lists in `render.yaml`.
- **Vercel frontend:** repo root, install `npm ci`, build `npm run build -w @vyora/web`, output `apps/web/dist`, rewrite all paths to `/index.html` for `/demo`; build-time env `VITE_API_BASE_URL` (Render API origin, no trailing slash), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (anon/publishable key only). Never add server secrets to Vercel or any `VITE_*`. Production build without Supabase config shows misconfiguration error.
- **Blood binary:** local dev `~/.local/blood/blood` or `BLOOD_BIN`; Render image sets `/opt/blood/blood` and verifies Blood during Docker build.
- **Supabase Cloud:** apply migrations `001`–`005` with the safe manual procedure in README (not executed against hosted DB); enable email/password Auth + Confirm email; set Site URL to Vercel origin and Redirect URLs to `${frontendOrigin}/demo` (including custom domains); configure SMTP and Confirm signup/Reset password templates; keep `field-photos` private.
- **Local API test env** lives only in `/private/var/folders/.../opencode/vyora-supabase/vyora-test.env`; do not commit it or copy it into docs.

## Launch
Local dev (no Supabase required):
```sh
cd /Users/ny/Public/Planto/VYORA
npm install
npm run dev:api   # API on http://127.0.0.1:8787 (local JSON store + dev auth + local uploads)
npm run dev       # frontend on http://127.0.0.1:5173
```
Open `http://127.0.0.1:5173/demo`.

Production deployment (planned order; not executed):
1. Create Supabase Cloud project, configure Auth/SMTP/Redirect URLs, then apply migrations manually from a trusted machine (`npm ci`, export hosted `DATABASE_URL`, `npm run api:migrate`; verify `schema_migrations` has 001–005). Never run migrations from the Render start command.
2. Create Render Docker web service from repository root (`render.yaml` or dashboard values above), add secrets, deploy, verify `GET https://<render-service>.onrender.com/health` is `200` and unauthenticated `/api/v1/profile` is `401`.
3. Create Vercel project from repository root (or use `vercel.json`), set `VITE_API_BASE_URL` to Render API origin and the two Supabase browser values, deploy, note the actual production domain.
4. Set Render `VYORA_CORS_ORIGINS` to the exact Vercel production origin (and any custom domains) and redeploy.
5. On the Vercel URL, complete signup/email confirmation/sign-in, create a field, submit an observation and run a Blood assessment; verify private photo upload/signed URL and Plant Black Box persistence.

Local production-style smoke test on a machine with Docker:
```sh
docker build --platform linux/amd64 -t vyora-api:render-test .
# run with production env mapped to a local/hosted Supabase instance and publish :10000
# frontend: VITE_API_BASE_URL=... VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... npm run build -w @vyora/web
```
Note: `npm run check` builds with current env; rebuild with Supabase env before previewing so the build does not fail closed.

## Known limitations / not verified
- Hosted production Supabase/Vercel/Render projects are not provisioned or verified; migrations 001–005 were only applied to the local Supabase CLI stack. Hosted SMTP/templates/redirect allow-list were not verified against a cloud project.
- Render service has not been deployed; Docker image was built and smoke-tested locally under linux/amd64 emulation. Actual Render platform `PORT` injection, build minutes/network access and custom-domain CORS changes must be confirmed on first deploy.
- Follow-ups are in-app only (no browser push/email/SMS). Comparison/intelligence are deterministic summaries of recorded data only (no weather, sensors, yield prediction or causal claims); comparison only meaningful for same-field distinct observations; crop stage never inferred from elapsed time.
- Live tests skip without DB/Supabase env.
- Hindi Blood free-text uses presentation-only `BLOOD_HI` dictionary (unknown strings fall back to English); M5 labels/statuses/missing-info codes are mapped in `blackboxI18n.ts`.
- Local dev signed photo URLs are API content endpoints; Supabase signed URLs expire after 10 min (UI refresh link).
- Production Vite build emits non-fatal Zod Rollup annotation warnings (~505 kB JS chunk warning).
- Local Supabase DB contains earlier M3/M4/M5 test users/data; local Supabase stack was stopped after verification (`supabase stop --no-backup`).
- No commit or push made (uncommitted working tree).

## Next implementation task
Provision the hosted Supabase project, run `npm run api:migrate` (001–005), configure Auth URLs/SMTP/templates, deploy the Render Docker service using `render.yaml`/dashboard env and the Vercel project using `vercel.json`/`VITE_*` env, then set `VYORA_CORS_ORIGINS` to the production domain, restart, and run live tests + browser smoke walkthrough (including real inbox confirmation/recovery and Plant Black Box persistence) against the deployed URLs. No Milestone 6 scope has been defined beyond that.
