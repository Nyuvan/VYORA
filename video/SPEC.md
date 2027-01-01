# SPEC — VYORA film (HyperFrames 0.10.82)

## At a glance

| Property | Value |
|----------|-------|
| Composition root | `index.html` (`data-composition-id="main"`) |
| Resolution | 1920×1080 |
| Frame rate | 30 fps (default; 1872 frames rendered) |
| Duration | 62.4 s |
| Scenes | 9 sub-compositions (`compositions/s1-hook.html` … `s9-close.html`) |
| Runtime | HyperFrames 0.10.82 via local CLI launcher; GSAP 3.15.0 (CDN import, pinned) |
| Audio | English voiceover track (`assets/voice/narration.wav`), generated offline with macOS `say` voice “Tara” (en_IN) by `scripts/make_voiceover.py`; no music/SFX |
| Output | `renders/vyora-film.mp4` (~14.7 MB, H.264 yuv420p 1920×1080 + AAC stereo 48 kHz) |

## Project layout

```
video/
  index.html                 root composition, variables, 9 scene hosts, paused main timeline
  compositions/
    s1-hook.html             scenes 1–9 (each a <template> with inline CSS, DOM, GSAP timeline)
    s2-record.html
    s3-ledger.html
    s4-blood.html
    s5-rootzone.html
    s6-blackbox.html
    s7-limits.html
    s8-field.html
    s9-close.html
  assets/footage/            7 extracted native-crop MP4 clips (8.7 MB total)
  assets/voice/narration.wav 62.4 s English voiceover (48 kHz stereo, -16.2 LUFS)
  scripts/extract_footage.py repeatable raw → clip extraction (crop + speed-neutral)
  scripts/make_voiceover.py  repeatable phrase synthesis + placement onto the 62.4 s film clock
  STORYLINES.md              story, beat sheet, footage mapping, motion direction
  SPEC.md                    this file
  REVIEW.md                  QA evidence, fixes, limitations, audio note
  package.json               convenience npm scripts (dev/check/render/footage)
  hyperframes.json, meta.json
```

`renders/` and `.hyperframes/` are git-ignored. Raw `.mov` recordings stay outside the repo in sibling `../VYORA-video-assets/raw/`.

## Root timeline

| Scene id | Start | Duration | Ground |
|----------|-------|----------|--------|
| `s1-hook` | 0.0 | 4.6 | Ivory glow |
| `s2-record` | 4.6 | 7.6 | Ivory soft |
| `s3-ledger` | 12.2 | 6.4 | Forest deep |
| `s4-blood` | 18.6 | 8.4 | Paper |
| `s5-rootzone` | 27.0 | 6.8 | Ivory |
| `s6-blackbox` | 33.8 | 7.6 | Forest deep |
| `s7-limits` | 41.4 | 7.6 | Forest black |
| `s8-field` | 49.0 | 6.6 | Forest deep |
| `s9-close` | 55.6 | 6.8 | Ivory footage → forest deep end card |

Seams: s2→s3 forest-deep leftward wipe (s2 local 7.2–7.6); s6→s7 forest-black upward wipe (s6 local 7.3–7.6); s8→s9 direct cut at 55.6; s9 footage→end card upward wipe (s9 local 3.24–3.50) with end card starting under it at 3.44.

## Footage placement

| Scene | Video id | Asset | data-start | data-duration | Playback | Notes |
|-------|----------|-------|-----------|---------------|----------|-------|
| s2 | `s2-video` | `record.mp4` | 0 | 7.6 | 1× | Window 768,140 1024×576; curtain reveal 0–0.9 |
| s5 | `s5-video` | `rootzone.mp4` | 0.05 | 6.75 | 0.36× | Window 580,196 1232×693; `data-hf-media-start-basis="local"` |
| s6 | `s6-video-summary` | `summary.mp4` | 0.55 | 3.65 | 1× | `data-media-start="0.05"`, local basis |
| s6 | `s6-video-history` | `history.mp4` | 4.22 | 3.38 | 0.5× | Shutter swap at 4.02–4.43; local basis |
| s8 | `s8-video-hi` | `hindi-hero.mp4` | 0.5 | 1.55 | 1× | Window 140,326 1640×540; local basis |
| s8 | `s8-video-en` | `english-hero.mp4` | 2.05 | 1.25 | 0.8× | Language swap; local basis |
| s9 | `s9-video` | `growing-root.mp4` | 0 | 3.33 | 1× | Full-bleed |

Extraction (`scripts/extract_footage.py`): 2816×1762 raws → `fps=30,crop,scale` → H.264 CRF 17, yuv420p, `-an`. Recordings: index 0 = 10.55.04 PM (Homepage/Hindi), index 1 = 11.15.00 PM (demo flow).

## Design system

- Tokens exposed as composition variables in `index.html` and read as CSS custom properties with fallbacks:
  `brand-ivory #f2ebd9`, `brand-paper #f8f4e8`, `brand-ink #101f18`, `brand-forest #12362a`, `brand-forest-deep #0a1d16`, `brand-amber #a9761f`, `brand-amber-soft #d9a758`, `brand-rust #94472b`.
- Scene-local extras: ivory-soft `#ece4cf`, forest-black `#06130e`, amber-ink `#7d5510`, sage `#a8bd97`, sage-pale `#cfdcbf`, ink-soft `#3b4b41`, ink-faint `#5f6d63`/`#6b7a6f`, rust-light `#e08d6f`.
- Type: bundled fonts only (no `@font-face`) — `'EB Garamond', Georgia, serif` display, `'Inter', sans-serif` UI/body, `'JetBrains Mono', monospace` labels/meta. Reading text ≥ 28 px; display sizes 86–124 px.
- Every scene class/id is prefixed (`hk-`, `rc-`, `lg-`, `bl-`, `rz-`, `bb-`, `lm-`, `fd-`, `cl-`).

## Motion & timing model

- Each scene root `<div id="root" data-composition-id="…" data-width="1920" data-height="1080">` builds its own paused GSAP timeline and registers it on `window.__timelines["<scene-id>"]`, then calls `tl.seek(0)`. The root `index.html` timeline is also paused and seeks children via HyperFrames scene hosts.
- All tweens use `fromTo` with explicit absolute times (no `from`), so any timestamp can be rendered independently. No CSS transforms are animated on GSAP-controlled elements; transforms live on child elements inside `.clip` layers. Animated elements sit inside stable `.clip` wrappers (layers hide/show per `data-start`/`data-duration`).
- Footage layers are `<video muted playsinline preload="auto">` with no transform animation applied to them.
- Key beats per scene are documented in `STORYLINES.md`; representative checks in `REVIEW.md`.

## Commands (run from `video/`)

Use the local launcher; do **not** use `npx hyperframes`.

```bash
HF="node /Users/ny/.config/opencode/skills/hyperframes/scripts/plugin-cli.mjs"

$HF lint --verbose                                  # 0 errors / 0 warnings
$HF check --json                                    # 0 findings; voiceover audio ok, runtime/layout/motion/contrast pass
$HF snapshot . --at 2.4,8.0,15.0,25.5,29.6,36.5,45.6,51.0,61.5 --no-end -o <dir>
$HF snapshot . --review -o <dir>                    # beat sheet, seams, phone sheet
$HF preview . --background --no-open                # studio at http://127.0.0.1:3002
$HF preview . --stop
$HF render . --quality looks --workers 2 -o renders/vyora-film.mp4
python3 scripts/extract_footage.py                  # re-cut clips from raw .mov captures
python3 scripts/make_voiceover.py                   # re-synthesise + re-place the narration track
```

## Voiceover and audio

The film is narrated in English. `scripts/make_voiceover.py` synthesises each scene’s phrases with the offline macOS `say` voice **Tara** (en_IN), trims edge silence, places them on the 62.4 s film clock (one phrase group per scene, each ending before its scene cut), and writes `assets/voice/narration.wav` normalised to about −16 LUFS. `index.html` mounts it as:

```html
<audio id="narration" class="clip" data-start="0" data-duration="62.4" data-track-index="11" data-volume="1" src="assets/voice/narration.wav" preload="auto"></audio>
```

Edit the phrase lists in `scripts/make_voiceover.py` and re-run it to change wording or timing. There is no music bed or SFX (no verified local source); adding a bed would follow the same `<audio>` pattern on another track index.
