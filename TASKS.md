# Tasks

## Milestone 5 delivered / verified (Plant Black Box & longitudinal agricultural intelligence)
- [x] Phase A append-only timeline: `historical_events` extended with event types, `eventAt`/`recordedAt`/`createdAt`, `sourceRecordId`, structured `data`, provenance (`observed|farmer_reported|measured|inferred|illustrative|missing`) and deterministic ordering (`recorded_at desc, created_at desc, id desc`). Transactional writes with rollback; updates blocked by DB trigger; photo events carry metadata + signed/local URL only.
- [x] Phase B crop lifecycle: crop, sowing/transplanting date, stage history, stage observation date, harvest date/quantity+unit, notes and `missing` flags via `GET/PATCH /api/v1/fields/:id/crop-cycle`; explicit `POST /api/v1/fields/:id/crop-stages` with correction (`correctsStageId` → `supersedesStageId`) preserving history; stages never inferred from elapsed time.
- [x] Phase C longitudinal comparisons (Blood `mode: "compare"`): any two owned observations ordered chronologically; new/persistent/no_longer_reported/unchanged/missing statuses, source dates/records, engine version, explicit non-meaningful handling (same observation / different field).
- [x] Phase D interventions/follow-ups (Blood `mode: "intelligence"` summary): farmer-recorded intervention types/date/description/product/quantity/unit/notes; follow-ups with dueDate/reason/linked observation/assessment/status/completion timestamp/outcome notes; pending/overdue/completed/cancelled; closed follow-up reopen rejected `409 FOLLOW_UP_CLOSED`; in-app only.
- [x] Phase E Plant Black Box UI: dedicated field panel with Overview/known-vs-missing, deterministic summary, Timeline (All/Observations/Assessments/Photographs/Interventions/Crop stages/Follow-ups + pagination), Compare observations, Assessment evolution, Record & follow-ups forms (stage/correction, crop cycle/harvest, intervention, schedule/complete/cancel follow-up) with honest empty/loading/error/success states and one-observation handling.
- [x] Phase F deterministic field intelligence summary via Blood `mode: "intelligence"`: real counts, latest observation/assessment, recorded stage, interventions, pending follow-ups, changes and missing information with provenance; no fabricated data.
- [x] Phase G full English/Hindi localization for all new M5 UI/forms/errors/empty states/timeline/comparison/evolution/intelligence via `blackboxI18n.ts` and existing language persistence; identifiers/API contracts unchanged.
- [x] Phase H incremental migration `005_plant_black_box.sql` (no earlier migration edited): timeline fields/indexes/RLS/append-only trigger, crop lifecycle columns, append-only `crop_stage_history`, structured intervention/follow-up columns, indexes, RLS; FileStore + PgStore parity; owner scoping; structured errors.
- [x] Phase I verification (observed results):
  - Blood 0.0.23 from `services/blood-poc`: `blood check` ok; `blood lint` 0 findings; `blood test` 7 passed / 0 failed.
  - Frontend: `npm run typecheck` passed; `npm run test -w @vyora/web` 18/18 passed (existing authClient/bloodAdapter/storeSchema tests; M5 UI covered by browser E2E).
  - API/Blood: `npm run test:api` with local Supabase env — 45 tests, 45 passed, 0 failed (includes `milestone5.test.mjs` 6 tests, `pg.test.mjs` M5 PG/RLS/append-only guard, and `live-supabase.test.mjs` M5 full-stack flow).
  - `npm run check` with local Supabase env passed end to end; production Vite build succeeded (152 modules; known non-fatal Zod Rollup annotation warnings).
  - Local Supabase CLI stack (real PostgreSQL, Auth, Mailpit, Storage): migrations `001`–`005` applied; live Supabase integration + PG tests passed (timeline/crop lifecycle/interventions/follow-ups/comparison/evolution/intelligence persistence, owner denial, append-only update rejection, RLS select/insert isolation, fresh-process persistence).
  - Playwright browser E2E (system Chrome headless, production build + production-config API + local Supabase): **10/10 M5 checks passed** — sign-in + create field + Plant Black Box empty/known-vs-missing overview; observation + Blood assessment; timeline event/provenance/filter; crop stage + intervention + overdue follow-up completion with outcome + pending follow-up; second observation; comparison new/persistent/no_longer_reported/missing with source records; assessment evolution previous/current versions + provenance; reload persistence across counts/timeline pagination/comparison; unauthorized denial on all M5 routes (404/401); 390×844 mobile no horizontal overflow across all tabs + Hindi rendering and profile/localStorage persistence. Earlier M4 browser E2E (18/18) retained for auth/onboarding/photo upload/recovery flows.
  - Browser run caught and fixed two M5 integration bugs: post-save refresh unmounting the workspace (resetting Plant Black Box tab and losing notices) and stale Plant Black Box summary/timeline after new observations/assessments (now refreshes on history change). Invalid UUID paths now return 404 instead of 500.
- [x] Docs refreshed: `AGENTS.md`, `README.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `TASKS.md`, `HANDOFF.md`.

## Hero motion refinement (current branch)
- [x] Remove scroll-driven opacity fade from `.vy-hero-copy`; keep headline typography static and sharp.
- [x] Gate scroll-linked layout work with `IntersectionObserver` while preserving the existing SVG/React scene architecture and reduced-motion static state.
- [x] Document motion and accessibility conventions in `MOTION.md` and link them from project guidance.
- [x] Re-run full local check: typecheck passed; frontend 18/18; API 30 passed / 3 skipped (hosted/local Supabase credentials unavailable); production build passed; `npm audit` 0 vulnerabilities.
- [ ] Hosted Vercel and authenticated hosted-Supabase smoke checks remain external and unverified.

## Earlier milestones retained
- [x] Milestone 4 delivered: self-service auth (sign-up/confirm/resend/sign-in/recovery/reset/refresh/logout), resumable bilingual 3-step onboarding/profile with RLS, farm/field create/edit with acre→hectare `numeric(12,4)` precision (`004_area_precision.sql`), private photo upload/signed URLs, Blood-only assessments, bilingual workspace/history/root-zone, mobile fixes, local Supabase + browser verification (18/18), docs refreshed.
- [x] Canonical root `/Users/ny/Public/Planto/VYORA`.
- [x] Blood domain engine contract/rules/tests (`services/blood-poc/main.blood`), deterministic Bihar maize rules, structured invalid observation/JSON errors.
- [x] Thin Node API transport, Zod validation, owner-scoped persistence, file/Supabase-Postgres stores, migrations 001–005, Blood subprocess integration, photo upload/magic-byte validation/private storage/signed URLs.
- [x] Production fail-closed API config and production frontend misconfiguration state; dev auth/store fallback preserved.
- [x] Milestone 3 pre-M4 verification and Milestone 4 browser verification retained.

## Remaining / limits
- [ ] Hosted production Supabase project provisioning not performed (no cloud credentials; verification used local Supabase CLI stack with real PostgreSQL/Auth/Mailpit/Storage); migration 005 not applied to hosted project.
- [ ] Hosted SMTP delivery, confirm-signup/reset-password email templates and production redirect URL allow-list not verified against a cloud project; documented in `.env.example`/README.
- [ ] Live integration tests skip unless `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY` are configured.
- [ ] Follow-up reminders are in-app only (no browser push/email/SMS); M5 does not include photo-AI analysis or weather/sensor integrations.
- [ ] Production deployment/DNS/backups/monitoring left for explicit deployment task.
- [ ] No commit/push made without authorization.

## Ownership
Lead: integration/architecture/docs. Blood/API/frontend work done in this pass per user instruction not to use Hermes/subagents.
