# VYORA Agent and Project Rules

## Canonical project root
`/Users/ny/Public/Planto/VYORA` is the canonical source tree for this assignment. Do not create or silently switch to a second project root. Keep local changes coordinated and report conflicting edits before overwriting.

## Agent hierarchy and assignment protocol
- Lead/orchestrator: @hermes — integration, architecture, project documentation, and final verification.
- Product-flow owner: @the-strategist-research-product-intelligence-director — `apps/web/src/features/**`, `apps/web/src/domain/**`, and `apps/web/src/data/**`.
- Design/app-shell owner: @the-visionary-creative-director — `apps/web/src/app/**`, `apps/web/src/components/**`, and `apps/web/src/styles/**`.
- Validation/security owner: @code-auditor-principal-engineer-security-auditor — `apps/web/src/types/**`, local-store validation boundary, tests, and dependency/security review.
- Blood PoC: lead owns `services/blood-poc/**` and `docs/feasibility/**`.

Assign one owner per file area before edits; avoid concurrent edits to the same files. Integrate via shared domain types and parser boundary. Teammates may not change model-routing settings for other agents; use only confirmed routes and report limitations.

## Conventions
- React + TypeScript + Vite frontend; Zod validates untrusted local-storage data at read and write boundaries.
- Preserve the distinction between observed, farmer-reported, measured, inferred, missing, and illustrative information.
- No claim of AI vision, sensor data, diagnosis, citations, causal recovery, or yield improvement unless genuinely implemented and evidenced.
- Keep user data local; do not add credentials, external services, or provider keys.
- Label every seeded scenario as sample/demo data. Photos are local visual records only and cannot establish underground status.
- Use semantic HTML, accessible names, keyboard interaction, visible focus, responsive layouts, and reduced-motion support.

## Commands
From repository root:
- `npm install`
- `npm run dev` — Vite on `http://127.0.0.1:5173`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run check` — typecheck, tests, build
- `npm audit`
- Blood PoC (Blood 0.0.23): from `services/blood-poc`, run `blood test`, `blood check`, `blood lint`, and `blood run main.blood`.

## Security and Blood boundary
Do not put secrets in source or browser bundles. The Blood project is a feasibility PoC only, not a deployed backend; Blood is pre-alpha and its crypto/TLS is unaudited. Do not use it for security, cryptography, or TLS. The web app is standalone/local-first and does not call the PoC.
