# Decisions

## Canonical project root
Use `/Users/ny/Public/Planto/VYORA` as canonical after the user's later explicit direction to continue there. Do not silently merge from the earlier Documents assignment. This tree is the team integration target.

## Frontend stack
Use React + TypeScript + Vite for the browser workflow and Zod for runtime boundary validation. The local workflow needs interactive forms and typed UI state; no API/backend is required for this demonstration. Keep the web app local-first and avoid unnecessary integrations.

## Evidence semantics
Keep farmer-reported, observed, measured, inferred, missing, and illustrative records separate. The assessment is deterministic investigation triage, not diagnosis or probability. No pesticide/fertilizer advice from leaf color alone, and no causal improvement claim without evidence.

## Blood feasibility
Blood 0.0.23 was installed from the official macOS arm64 release and used for an isolated structured input/response validation PoC. `blood test`, `blood check`, `blood lint`, and `blood run main.blood` were run successfully in the Documents project tree before the current canonical-root change. The product-flow teammate later copied the PoC into this root and reported reruns: 2 Blood tests passed, check passed, lint had 0 findings. Blood is not integrated with the browser app; using it as a production service would add an unneeded boundary and Blood is pre-alpha with unaudited crypto/TLS. Use mature, audited infrastructure if a server is later needed.

## Rattle
No `.rt`, `specs/`, or `proofs/` project is present and no Rattle toolchain is used. Adding Rattle has no demonstrated benefit for the current UI/local-state scope.

## Persistence and privacy
Use browser localStorage with Zod validation on load and save. It is a demo store, not a secure database or backup. Keep all optional photo data local and bounded; do not send it to an AI model or imply analysis.

## Dependency risk
A prior report found a high-severity Zod advisory. The validation owner updated Zod to 4.6.7 and Vite to 6.4.6; the latest observed `npm audit` in this root reports 0 vulnerabilities. Build still prints non-fatal annotation warnings from Zod source comments.
