# VYORA

**Intelligence beneath the surface.** VYORA is a local-first agricultural intelligence foundation for investigating field evidence, initially demonstrated with a sample Bihar maize field. It records farmer observations, provides deterministic investigation prompts, distinguishes known from unknown, and keeps a field history. It does not claim an AI diagnosis or measured underground conditions.

-Deployment link : https://vyora-indol-seven.vercel.app

## Stack
- React 18 + TypeScript 5 + Vite 6
- Zod 4 for validation at the local-storage boundary
- Node built-in test runner (`node --test`)
- Blood 0.0.23 in an isolated feasibility PoC (`services/blood-poc/`); it is not part of the web runtime.

## Setup and commands
Requires Node.js/npm. From the repository root:

```sh
npm install
npm run dev       # http://127.0.0.1:5173
npm run typecheck
npm test
npm run build
npm run check     # typecheck + tests + production build
npm audit
```

To serve the production bundle locally, run `npm run build` then `npm run preview` (default `http://127.0.0.1:4173`). No credentials or cloud account are required. Deployment is not configured; deploy the generated web workspace `apps/web/dist` to a static host only after choosing and testing a host.

## Product flow
- `/` presents the editorial VYORA story and a Growing Root SVG whose root progress and captions follow real scroll position, with reduced-motion handling.
- `/demo` opens the sample Bihar maize workspace. Create/select farm plots, record scout observations and optional local photos, review deterministic evidence and plausible causes, inspect the root-zone illustration, and add follow-up/action history.
- Records persist in browser localStorage. The seeded plot and scenario are explicitly sample data. Resetting the demo replaces local records with the seed.

## Trust and limitations
The assessment is deterministic rules-based triage, not a calibrated probability, diagnosis, or live AI model. Leaf photos are not analyzed and never prove root/soil state. Soil lab data, sensors, field weather, citations, treatment recommendations, and yield improvements are not fabricated or provided. A follow-up may show reported change but cannot establish that an intervention caused it. Root-zone schematics are explicitly illustrative/inferred unless actual measured evidence is entered.

Data stays in this browser's localStorage; there is no account, cloud sync, encryption-at-rest promise, or backup. Browser storage can be cleared or full. Photos are locally stored previews within a bounded budget, and larger images may retain metadata only. Do not enter sensitive personal data.

## Blood and Rattle
The Blood PoC accepts structured fields and returns a structured validation response; it runs independently and is not integrated with the browser app. Blood 0.0.23 was installed and tested on macOS arm64. Its pre-alpha status and unaudited crypto/TLS mean it is unsuitable for production security/network boundaries. No Rattle project is present or needed for this web implementation; Rattle and AnTT are not used.

See `ARCHITECTURE.md`, `DECISIONS.md`, `TASKS.md`, and `HANDOFF.md` for implementation details and verification state.
