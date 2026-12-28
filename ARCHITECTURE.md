# Architecture

## System shape
This is a static React/TypeScript application built by Vite. `apps/web/src/main.tsx` mounts the application and `app/router.ts` selects the homepage or local demo route. The page shell and Growing Root interaction live in `app/` and `components/`; visual rules are in `styles/`. No backend, database, network API, auth, or telemetry exists.

## Demo data path
`data/seedBiharMaize.ts` defines a clearly marked sample Bihar maize scenario. `data/localStore.ts` owns localStorage load/save/reset and calls the Zod-backed parser in `types/storeSchema.ts` for both reads and writes. Invalid persisted data is rejected without silently overwriting it; users receive a warning and the sample state is loaded for the current session. Photos are optional local records, not model inputs.

`domain/models.ts` defines shared records and epistemic labels. `domain/assessmentRules.ts` deterministically forms evidence and hypotheses from field observations; `domain/historyDiff.ts` compares chronological entries without attributing causality; `domain/undergroundModel.ts` assigns labels and caution text to each root-zone layer. `features/` contains the field, observation, assessment, history, and root-zone UI. `features/demo/VyoraWorkspace.tsx` integrates state and callbacks.

## Trust boundaries
All persisted JSON is untrusted input. Zod parsing validates schema version, required properties, enum values, collection bounds, local photo references, unique IDs within each record collection, and farm/field/observation foreign-key relationships. The application must not trust TypeScript types at runtime. No arbitrary remote photo URL or service call is accepted. Browser localStorage is not a secure vault and this app makes no durability or encryption guarantee. Reset reports storage failure instead of claiming that an unpersisted reset succeeded.

Farmer reports, visual observations, measurements, inferences, missing evidence, and illustrative diagrams are distinct. The deterministic assessment ranks investigations only. It is not a diagnosis or calibrated probability. Nothing about a leaf image establishes root-zone conditions.

## Blood boundary
`services/blood-poc/` is an isolated feasibility exercise with structured `ObservationInput`/`ObservationResponse` types, validation, and a runnable test. It has no HTTP/JSON transport, no dependency on the frontend, and is not used by Vite. This is deliberate: Blood 0.0.23 is pre-alpha and its crypto/TLS is unaudited; no production security/network responsibility is assigned to it. The browser demo remains TypeScript/Zod. No Rattle/AnTT files or requirement are present.

## Build and tests
The root npm workspace delegates to `apps/web`. `npm run check` performs TypeScript typechecking, Node tests, then a production Vite build. The four tests exercise the persisted-state validation boundary, not full browser/UI behavior. Browser interaction checks must be reported separately.
