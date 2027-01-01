# STORYLINES — VYORA · “A yellow leaf is a fact.”

**Format:** 1920×1080, 30 fps, 62.4 s, narrated voiceover (offline macOS voice “Tara”, en_IN; see REVIEW.md).
**Audience:** reviewers, farmers, and partners who need to see what VYORA actually does with field evidence — and what it refuses to claim.
**Primary source:** real VYORA screen recordings (two raw `.mov` captures) plus live motion graphics built in HyperFrames.

## Story spine

1. **Hook (0.0–4.6 s) — A yellow leaf is a fact.**
   An observed leaf is a fact; “nitrogen deficiency” is a guess wearing a lab coat. The question of the film: what can VYORA claim from evidence?
2. **Record (4.6–12.2 s) — Start with what the field shows.**
   Real VYORA capture of the observation form and assessment: OBSERVED yellowing, FARMER-REPORTED rain and standing water, MEASURED pH 8.2. No leaf photo, no lab guess.
3. **Provenance (12.2–18.6 s) — Every claim carries its provenance.**
   Six provenance classes (Observed, Farmer-reported, Measured, Inferred, Illustrative, Missing) with real examples from plot “nabo”. “The leaf photo is not a soil test.”
4. **Blood (18.6–27.0 s) — Evidence in. Rules applied. Investigations out.**
   Blood is VYORA’s actual deterministic agricultural reasoning engine for Bihar maize. Recorded evidence flows into a fixed rule set (VYORA-BIHAR-MAIZE-V1) and out comes ranked investigation targets: primary waterlogging / root-zone hypoxia, secondary early nitrogen deficiency, plus three next checks.
5. **Root zone (27.0–33.8 s) — Look below the leaf.**
   Real capture of the root-zone cross-section, slowed to 0.36× so the diagram can be read. Depth layers separate observed, farmer-reported, measured, and illustrative information.
6. **Plant Black Box (33.8–41.4 s) — The field remembers.**
   Real capture of the deterministic field summary, then the append-only history and follow-up log (0.5×). Observed change is logged; cause stays unverified.
7. **Limits (41.4–49.0 s) — What it will not do.**
   Three hard boundaries: no fertiliser/pesticide prescription from leaf colour; no causal claim for an intervention; no leaf photo presented as proof of soil or root conditions. Those boundaries are enforced in the rules, not just the wording.
8. **Built for the field (49.0–55.6 s) — Built first for Kharif maize.**
   Real homepage capture showing the Hindi and English hero (Hindi → English language swap), then a three-column panel: bilingual UI, mobile-first, owner-scoped.
9. **Close (55.6–62.4 s) — Intelligence beneath the surface → end card.**
   Real homepage capture with the Growing Root scroll, then the VYORA end card: “A yellow leaf is a fact.” Sample plot · demo data. Not a diagnosis or prescription.

## Beat sheet

| # | Scene | Main time | Length | Ground | Main idea | Footage |
|---|-------|-----------|--------|--------|-----------|---------|
| 01 | `s1-hook` | 0.0–4.6 | 4.6 s | Ivory | A yellow leaf is a fact; “nitrogen deficiency” is a guess | — |
| 02 | `s2-record` | 4.6–12.2 | 7.6 s | Ivory soft | Record what the field shows; provenance starts at input | `record.mp4` (real capture) |
| 03 | `s3-ledger` | 12.2–18.6 | 6.4 s | Forest deep | Every claim carries its provenance | — |
| 04 | `s4-blood` | 18.6–27.0 | 8.4 s | Paper | Blood turns evidence into ranked investigations, not prescriptions | — |
| 05 | `s5-rootzone` | 27.0–33.8 | 6.8 s | Ivory | Look below the leaf; the root zone is partly missing evidence | `rootzone.mp4` (0.36×) |
| 06 | `s6-blackbox` | 33.8–41.4 | 7.6 s | Forest deep | The field remembers: summary + append-only log | `summary.mp4`, `history.mp4` (0.5×) |
| 07 | `s7-limits` | 41.4–49.0 | 7.6 s | Forest black | What it will not do | — |
| 08 | `s8-field` | 49.0–55.6 | 6.6 s | Forest deep | Built for Bihar maize, bilingual, mobile, private | `hindi-hero.mp4`, `english-hero.mp4` |
| 09 | `s9-close` | 55.6–62.4 | 6.8 s | Ivory → forest deep | Intelligence beneath the surface; brand end card | `growing-root.mp4` |

## Footage → story mapping

All clips are cut from the two raw VYORA captures by `scripts/extract_footage.py` and live in `assets/footage/` (no raw personal-data frames are included).

| Clip | Raw capture | Raw start | Source → film role |
|------|-------------|-----------|--------------------|
| `record.mp4` | recording 2 (11.15.00 PM) | 64.55 s | Observation form → live assessment with sample plot “nabo”; underpins Scene 02 |
| `rootzone.mp4` | recording 2 | 74.35 s | Root-zone cross-section with provenance tags; underpins Scene 05 |
| `summary.mp4` | recording 2 | 78.90 s | Plant Black Box “Field intelligence record” + deterministic field summary; Scene 06a |
| `history.mp4` | recording 2 | 95.75 s | Field history & follow-up log, privacy-safe crop; Scene 06b |
| `hindi-hero.mp4` | recording 1 (10.55.04 PM) | 28.35 s | Hindi homepage hero band; Scene 08a |
| `english-hero.mp4` | recording 1 | 30.19 s | English homepage hero band after language toggle; Scene 08b |
| `growing-root.mp4` | recording 1 | 261.20 s | Growing Root homepage scroll; Scene 09a |

## Truthfulness guardrails

- Blood is described as VYORA’s deterministic agricultural reasoning engine — never as a video tool.
- On-screen wording says “Investigation triage only — not a diagnosis or a calibrated probability” and “no live AI model” (matching the capture).
- Sample data is labelled “sample plot · demo data” in every scene where the sample field appears, and on the end card.
- The leaf photo is explicitly framed as a private visual record, not a soil/root test; treatment plans are not generated from leaf colour.
- Captures are real; the rule rows (R1–R4) are a plain-language summary of the deterministic rules shown in the captured VYORA assessment (provenance-tagged, limit-aware ranking), not invented diagnostic logic.

## Motion direction (directing guidance only)

Guidance from `~/.agents/skills/huashu-motion/SKILL.md` + `references/experience.md` and `~/.agents/skills/rossark-motion/SKILL.md` was applied by hand. The Huashu motion CLI (`bin/om`) is **not installed** in this environment and was not run.

Principles used:
- **One idea per scene, one dominant motion.** Headlines land line by line from clipped masks (`yPercent`), never flying in. Supporting text fades/rises 10–16 px.
- **Evidence arrives like records.** Provenance rows, evidence chips, and rule rows stagger 0.08–0.14 s apart so the eye reads one entry at a time.
- **Motion carries meaning.** Curtain wipes reveal footage; an amber rail marker traces depth in the root-zone diagram; the chapter indicator bar slides from Summary to History as the footage cuts; a shutter swaps footage for the field-feature panel.
- **Breathing hold.** Every scene reaches its full state by ~5.0 s of an 8.4 s scene (or earlier) and holds ≥ 2.2 s so a reader can finish.
- **Restraint.** No parallax noise, no bouncy springs, no motion on scientific values; footage is left untouched apart from speed changes.
- **Palette and type** follow VYORA’s own tokens and bundled fonts (EB Garamond / Inter / JetBrains Mono).
