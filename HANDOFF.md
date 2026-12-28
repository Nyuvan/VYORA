# Handoff

## Current state
Canonical project: `/Users/ny/Public/Planto/VYORA`. Delivered a responsive editorial landing page and local demo shell; scroll-linked Growing Root SVG; local farm/field creation; scout observation and local photo record; deterministic evidence assessment; interactive root-zone cross-section; follow-up/history; and Zod validation on local-state reads and writes. Root docs and `AGENTS.md` are present.

## Verified in this lead pass
- Latest team integration report: `npm run check` passed (typecheck, **5/5 tests**, production build); `npm audit` reported 0 vulnerabilities. Build emits two non-fatal Zod annotation warnings.
- In this lead pass, opened `/` at a 390×844 mobile viewport. The homepage rendered with `documentElement.scrollWidth` and `body.scrollWidth` both 390px; screenshot inspection showed the hero, demo entry, and root illustration arranged without horizontal overflow.
- Teammate browser checks: actual desktop wheel scrolling changed root depth 00 → 38 → 89 cm and captions advanced; demo observation count persisted from 1 to 2 after refresh. On a 390px demo flow, no horizontal overflow and observation persistence were verified. With localStorage writes deliberately blocked, reset showed a failure warning and retained the previous saved state. These workflow checks were teammate-reported.
- From `services/blood-poc`: `blood test` (2 picked, cached as passed), `blood check` passed, `blood lint` reported 0 findings, and `blood run main.blood` exited 0. Earlier teammate run reported 2 executed tests passed.

## Boundaries / known issues
- Blood is a standalone feasibility PoC, not an integrated or production backend. Its pre-alpha crypto/TLS is unaudited and is not used for security or networking.
- No Rattle project/toolchain is used. No AI vision, weather API, sensors, diagnosis, citations, treatment prescription, cloud sync, or causal recovery claim.
- Five tests cover the local-state schema boundary, including invalid references and duplicate identifiers; the configured suite does not test the full UI flow.
- Reset feedback verified in an isolated browser at `/demo`: submitted an observation to create the success notice, replaced `Storage.prototype.setItem` with a quota-error throw, then clicked Reset sample demo. Visible status was “Sample demo loaded for this session only; it was not saved to this device. Unable to persist to localStorage (storage full or blocked).” The previous “Observation saved to browser localStorage” notice was absent after reset.
- Cross-record farm, field, observation, and history references plus duplicate IDs are rejected by the schema parser.
- Mobile homepage visual check completed at 390×844 in this lead pass. Mobile demo flow and persistence are teammate-reported; the storage-blocked reset warning and cleared success notice were verified in this lead pass.
- Work is uncommitted in the existing Git tree; no commit or push was made.

## Launch
```sh
cd /Users/ny/Public/Planto/VYORA
npm install
npm run dev
```
Open `http://127.0.0.1:5173/` (homepage) or `http://127.0.0.1:5173/demo` (field workflow).

## Suggested next steps
1. Run an integrated mobile/desktop browser walkthrough and capture any regressions.
2. Keep the user informed before committing or pushing; current changes are local and uncommitted.
3. Add broader interaction tests if expanding beyond the local hackathon demonstration.
