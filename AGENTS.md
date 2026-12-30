# VYORA Agent and Project Rules

## Canonical project root
`/Users/ny/Public/Planto/VYORA` is the canonical source tree. Do not create or silently switch to a second project root.

## Ownership boundaries
- Blood domain engine: `services/blood-poc/**` — canonical observation validation, diagnostic rules, evidence/hypothesis ranking, recommendations, assessment versioning, root-zone logic, longitudinal observation comparison, assessment version evolution and deterministic field-summary interpretation (`compare_observations`, `evolve_assessment`, `summarize_field`). Blood is the sole owner of agricultural assessment/diagnostic logic.
- API transport/persistence: `services/api/**` — thin Node HTTP API, Blood subprocess JSON contract, config/auth/storage adapters, file/Supabase-Postgres stores, migrations, API tests. Profile, farm/field validation, unit conversion, append-only timeline persistence, crop lifecycle metadata, intervention/follow-up records, comparison/evolution orchestration and owner scoping live here; the API must not invent diagnoses, crop stages or causal claims.
- Frontend: `apps/web/**` — React/TypeScript UI, typed API client, Supabase Auth client/AuthGate, onboarding, profile, farm/field forms, Plant Black Box panel (`features/blackbox/`), bilingual presentation (`i18n/`, `blackboxI18n.ts`), loading/error/states; must not duplicate diagnostic rules, comparison logic or auth/crypto logic.
- Schema boundary/security: `apps/web/src/types/**`, input validation, dependency/security review.

## Conventions
- React + TypeScript + Vite frontend; Zod validates untrusted data at API and boundary layers.
- Plant Black Box history is append-only: `historical_events` and `crop_stage_history` reject UPDATE at the DB layer, events use stable ordering (`recorded_at desc, created_at desc, id desc`), filters and `limit`/`offset` pagination, and carry provenance (`observed`, `farmer_reported`, `measured`, `inferred`, `illustrative`, `missing`). Photo events contain metadata plus a signed/local URL only, never raw storage paths or photo payloads.
- Crop cycles store crop, sowing/transplanting date, harvest date/quantity/unit and notes; stages are explicit records with corrections as new `supersedesStageId` records. Never infer a crop stage from elapsed time. Current stage is the latest non-superseded stage by observed date/record order.
- Interventions are farmer-recorded (`irrigation|drainage|fertilizer|crop_protection|weeding|other`); no generated prescriptions. Follow-ups are in-app only with `pending|completed|cancelled` status; closed follow-ups cannot be reopened (`409 FOLLOW_UP_CLOSED`).
- Deterministic field intelligence is aggregated from persisted real records and Blood’s `summarize_field`; comparison, evolution and summary wording must stay non-causal and preserve provenance. No browser notifications, weather, sensor claims or yield predictions.
- Preserve the distinction between observed, farmer-reported, measured, inferred, missing, and illustrative information.
- No claim of AI vision, sensor data, diagnosis, citations, causal recovery, or yield improvement unless genuinely implemented and evidenced.
- Keep user data server-side via owner-scoped queries; never expose database credentials or service-role keys to the browser. Profiles, farms, fields, observations, photographs and assessments are owner-scoped (PostgreSQL RLS + repository checks).
- Do not implement custom cryptography, JWT verification, password storage, token generation or TLS in Blood/Node/frontend; use Supabase Auth directly (sign-up, confirmation, recovery, refresh, logout, password update). Production requires `VYORA_AUTH_MODE=supabase` and fails closed without required Supabase/DB env.
- Product UI is bilingual English/Hindi using inline `L(language, en, hi)` and `useLanguage()`; language is stored in `localStorage` (`vyora.language`) and the authenticated profile (`language`). Hindi text should be natural farmer-facing Hindi. Do not translate API/DB identifiers, enum values, or storage keys. Blood output strings are mapped presentation-only via `BLOOD_HI` (English fallback).
- Onboarding saves progress per step and resumes where it stopped; completed profiles skip onboarding. Farm and field forms allow later editing; field area stores both entered value/unit and normalized hectares (acre = 0.40468564224 ha) at 4-decimal precision.
- Label seeded/sample scenarios as sample/demo data. Photos are private visual records only, never analyzed by AI and never proof of underground status.
- Use semantic HTML, accessible names, keyboard interaction, visible focus, responsive mobile-first layouts, useful loading/empty/error/success states, restrained motion, and reduced-motion support. Follow `MOTION.md`: the hero text stays static and sharp; scroll-linked SVG work is visibility-aware; scientific values are not animated.
- Avoid adding heavy i18n libraries, new frameworks, or unnecessary dependencies; dev/test tooling stays outside runtime dependencies.

## Commands
From repository root:
- `npm install`
- `npm run dev:api` — VYORA API on `http://127.0.0.1:8787`
- `npm run start:api` — API start for deployed env (set env; production fails closed)
- `npm run dev` — Vite on `http://127.0.0.1:5173`
- `npm run typecheck`
- `npm test` — frontend tests + API/Blood integration tests
- `npm run test:api`
- `npm run test -w @vyora/web`
- `npm run build` — production build (set `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` for Supabase-backed builds)
- `npm run check` — typecheck, tests, build (build inherits current env)
- `npm run api:migrate` — apply SQL migrations 001–005 (requires `DATABASE_URL`; tracks in `schema_migrations`)
- `npm audit`
- Blood (0.0.23): from `services/blood-poc`, run `~/.local/blood/blood test`, `blood check`, `blood lint`, and `blood run main.blood`.
- Live integration tests need `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY` (see `.env.example`); without them they skip.

## Security and Blood boundary
Do not put secrets in source or browser bundles. Blood is pre-alpha; its crypto/TLS are unaudited and must not be used for security, cryptography, or transport. The API runs on Node and invokes the Blood engine via a JSON stdin/stdout contract; production deployment requires managed TLS termination and Supabase Auth/PostgreSQL/private Storage configuration. Never trust arbitrary user IDs supplied by clients. Photo uploads are validated server-side (declared type, magic bytes, size, ownership), stored in a private bucket, and exposed only via owner-checked short-lived signed URLs. Plant Black Box tables (`historical_events`, `crop_stage_history`, crop lifecycle columns, structured interventions/follow-ups) remain owner-scoped with PostgreSQL RLS, foreign keys and append-only guards for historical rows. Supabase Auth redirect URLs (`${frontendOrigin}/demo`) and SMTP/email templates for confirmation and password recovery must be configured in the Supabase project for production self-service auth.
