# REVIEW — VYORA film QA log

Everything below was run in `/Users/ny/Public/Planto/VYORA/video` on 31 Dec 2026 with the local HyperFrames 0.10.82 launcher:

```bash
HF="node /Users/ny/.config/opencode/skills/hyperframes/scripts/plugin-cli.mjs"
```

## 1. Static lint

`$HF lint --verbose` → **0 errors, 0 warnings**. Four info notes (`timeline_track_too_dense`) on scenes with 4–8 timed clips (s1, s2, s6, s8); these are expected because each scene layers copy, UI, footage and transition clips in one file.

## 2. Full check (`check --json`)

Final saved report with voiceover: `video/.hyperframes/artifacts/checks/d30d45b3-6a11-4a23-8597-d8f4740f866b.json` (copy also at `/private/var/folders/pt/qynhgrd91zscltwhz_z7f1t00000gn/T/opencode/vyora-film-inspect/check-vo.json`). The pre-voiceover film’s report was `…/checks/26958b6f-2a11-43a1-8d54-7b0cb2cb7054.json`.

| Section | Errors | Warnings | Info | Notes |
|---------|--------|----------|------|-------|
| lint | 0 | 0 | 4 | track-density info only |
| runtime | 0 | 0 | 0 | no console warnings (GSAP targets all resolve) |
| layout | 0 | 0 | 0 | sampled across full film; no overflow/overlap |
| motion | 0 | 0 | 0 | |
| contrast | 0 | 0 | 0 | 88 measured text/background pairs passed |
| craft | 0 | 0 | 0 | `film_silent` cleared by the voiceover track |
| audio | 0 | 0 | 0 | voiceover present, no findings |

Issues found in earlier iterations and fixed:

- **`.lg-chip` text below 28 px floor** (6 provenance chips at 27 px) → set to 28 px and trimmed chip padding/letter-spacing so “FARMER-REPORTED” still fits inside its 300 px cell (a 2.8 px overflow appeared after the size bump and was fixed by reducing horizontal padding from 16 px to 14 px).
- **GSAP target `.fd-capA` not found** runtime warning → selector corrected to `.fd-cap-a`.
- **Nested video timing warning** for sub-composition clips with nonzero `data-start` → added `data-hf-media-start-basis="local"` on s5, s6 (summary + history) and s8 (Hindi + English) videos.
- **s2 caption strip wrapped to two lines** → shortened left label to “Real VYORA capture”.
- **s6 subtitle broke “owner-scoped” mid-word** → wrapped in a nowrap span.
- **s9 end-card overlay caption collided with the homepage footage** (low contrast over the dark soil block) → removed the overlay; the end card carries the sample/demo disclaimer.
- **s9 dark beat between wipe and end card** → tightened wipe to 3.24–3.48 s and moved the end-card clip to 3.44 s so the card is already entering under the wipe.
- **s7 pre-reveal rows too legible as ghost text** → lowered pre-reveal word opacity from 0.10 to 0.07.

## 3. Snapshot review

`$HF snapshot . --review -o …/vyora-film-inspect/review1` produced 18 beat frames (start+0.3 s and middle per scene), 8 five-frame seam strips, phone-width sheets, and beat sheets (`review-beats-1.jpg`, `review-beats-2.jpg`, `review-seam-01…08.jpg`, `review-phone-1.jpg`). Additional exact-time snapshots were taken at 31 timestamps (`…/snaps-all`, `…/snaps-fix`) and inspected at full resolution.

What was checked and looked right:

- **First frame / s1:** brand row (mark, VYORA, “Agricultural intelligence”, “01 / 09”) no longer collides; line 2 lands with the amber marker; line 3 wraps as “A yellow leaf / is a fact. / “Nitrogen deficiency” is a guess / wearing a lab coat.”; the botanical leaf draws cleanly inside its outline.
- **s2:** headline and evidence rows fit the left column; the video curtain reveals the real VYORA observation form and assessment; the progress rail under the window tracks the clip; final row (pH 8.2) lands before the wipe.
- **s3:** all six provenance rows and chips fit the ledger; the italic quote lands after the ledger completes.
- **s4:** Blood card heading, version line and all four rule rows fit the dark card; connectors, ranked investigation cards and the three next-check items fit inside 1920×1080 with the disclaimer line.
- **s5:** root-zone capture is readable at 0.36×; the amber rail marker travels down the depth rail; left depth rows and bottom quote fit.
- **s6:** summary footage appears after the curtain lift; the amber indicator bar moves from “Field summary” to “History & follow-up” at the shutter cut; history footage is the privacy-safe crop (no certificate/photo card).
- **s7:** three boundaries reveal in sequence with drawn ✕ marks and rules; closing line, underline and footnote land at ~4.0–4.8 s and hold.
- **s8:** Hindi hero band plays first, then the English band in the same window; shutter swaps to the three-feature panel (Bilingual UI / Mobile-first / Owner-scoped) with dividers; captions swap from “Hindi / English switch” to “One record. Two languages. A phone in the field.”
- **s9:** Growing Root homepage footage plays full-bleed without overlay; end card (mark, VYORA, “A yellow leaf is a fact.”, subline, sample/demo disclaimer) is complete by ~4.5 s and holds to 62.4 s.
- **Seams:** s1→s2 hard cut on ivory grounds; s2→s3 wipe covers the frame before the ledger enters; s5→s6 cut to dark card reveal; s6→s7 wipe; s7→s8 cut; s8→s9 cut to footage. No blank end-of-scene frames.

## 4. Preview

`$HF preview . --background --no-open` started Studio on `http://127.0.0.1:3002` (background PID reported, log under `~/.local/state/hyperframes/previews/`), `--status` confirmed it running, and `--stop` shut it down. No browser window was opened (headless environment).

## 5. Render

Command:

```bash
$HF render . --quality looks --workers 2 -o renders/vyora-film.mp4
```

Result (with voiceover): **exit 0**, `renders/vyora-film.mp4`, 14.7 MB, 62.4 s, rendered in 76 s (hardware GPU capture, 2 workers). Render log: `…/vyora-film-inspect/render-vo.log` (pre-voiceover log: `…/render1.log`).

`ffprobe` on the final MP4:

```
format: duration 62.400000, size 15377329 (~14.7 MB), bit_rate ~1.97 Mb/s
streams: 0 video — h264, 1920×1080, yuv420p, r_frame_rate 30/1, nb_frames 1872
         1 audio — aac, 48000 Hz, stereo
```

The MP4’s audio track measures **−16.2 LUFS integrated, −4.5 dBTP true peak**; speech spans each scene with 0.6–1.8 s of silence before each cut and 0.6 s at the tail. Voiceover does not overlap scene changes.

Frame inspection of the MP4 itself: explicit `ffmpeg -ss` stills at 2.0, 8.0, 15.0, 22.0, 25.5, 29.5, 32.0, 34.2, 36.5, 38.6, 45.5, 51.0, 53.8, 56.5, 60.5 s (`…/mp4check`, `…/mp4f`) match the snapshot frames: footage plays, wipes/shutters work, end card holds, no black frames or stray captions. A 4-second tile sheet was generated at `…/mp4sheet.jpg` for an overview.

## 6. Voiceover

The film ships with an **English voiceover** generated offline using the macOS speech synthesiser (`say -v Tara`, en_IN; no cloud or paid service). `scripts/make_voiceover.py` synthesises each scene’s phrases, trims edge silence, places them on the 62.4 s film clock and writes `assets/voice/narration.wav` (48 kHz stereo, loudness-normalised). The track is mounted in `index.html` (`#narration`, track 11). With it in place, `check --json` reports `audio.ok: true` with 0 findings and the `film_silent` craft warning is gone. There is no music bed or SFX (no verified local source); add one later via another `<audio>` element if desired, and re-run `check`/`render`.

## 7. Directing-tool status

- **HyperFrames 0.10.82** was used for everything production: composition mounting, deterministic GSAP timelines, lint/check, snapshots, Studio preview, local MP4 render.
- **Huashu-motion skill** (`~/.agents/skills/huashu-motion/SKILL.md` + `references/experience.md`) was read and applied as directing guidance only. The `bin/om` CLI is **not installed** and was never invoked or claimed.
- **Rossark-motion skill** (`~/.agents/skills/rossark-motion/SKILL.md`) principles (calm, continuous, logical motion; object-driven timing) informed the motion choices. No Rossark renderer was used.

## 8. Privacy & repository state

- Raw recordings were kept outside the repo (`../VYORA-video-assets/raw/`). Extracted clips exclude sign-in screens, file-picker dialogs, the real email address, and the certificate/photo card present around 88–95.5 s of recording 2; `history.mp4` begins at 95.75 s with a crop that keeps that card out of frame.
- All on-screen sample data is from VYORA’s built-in sample plot “nabo” and is labelled “Sample plot · demo data”.
- No production credentials or Supabase secrets were read or changed.
- `git status` shows only `?? video/` — nothing was committed or pushed (video work awaits explicit approval).
- `video/renders/` (14.7 MB MP4) and `video/.hyperframes/` are git-ignored; `assets/footage/` (8.7 MB) and `assets/voice/narration.wav` (11.7 MB) are retained for reproducible renders.

## 9. Limitations

- Low-memory machine (~1.2 GB observed budget): render used 2 workers; avoid raising workers without checking memory.
- Clip timings rely on the bundled footage durations; if raw recordings are re-cut, re-check `s5` (rootzone 0.36× over 6.75 s), `s6` history (0.5× over 3.38 s) and `s8` English (0.8× over 1.25 s) for end-of-clip black frames.
- The film is English-titled with real Hindi footage inside the s8 homepage capture; overlay typography is Latin-script only to avoid font coverage gaps.
- Voiceover is machine-synthesised (macOS Tara); review the wording and cadence in `scripts/make_voiceover.py` before sharing. Music/SFX are absent; add a verified source if a fuller mix is wanted.
