#!/usr/bin/env python3
"""Build the film's voiceover track (assets/voice/narration.wav).

Uses the macOS offline speech synthesiser (voice "Tara", en_IN) phrase by
phrase, trims silence, places each phrase on the 62.4 s film clock and
loudness-normalises the result. Re-run after editing any phrase.

Run from video/:  python3 scripts/make_voiceover.py

Requires: macOS `say`, ffmpeg/ffprobe. No network or paid service is used.
"""
import os
import subprocess
import sys
import tempfile
import time
import wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "voice")
OUT_FILE = os.path.join(OUT_DIR, "narration.wav")
VOICE = "Tara"
FILM_DURATION = 62.4
SAMPLE_RATE = 48000

# id, main scene start, local voice start, scene end, speech rate, phrase gap, phrases
SCENES = [
    ("s1-hook", 0.0, 0.16, 4.6, 190, 0.24, [
        "A yellow leaf is a fact.",
        "“Nitrogen deficiency” is a guess in a lab coat.",
    ]),
    ("s2-record", 4.6, 0.30, 7.15, 220, 0.14, [
        "VYORA starts with what the field shows.",
        "Yellowing: observed.",
        "Standing water, heavy rain: farmer reported.",
        "Soil pH eight point two: measured.",
    ]),
    ("s3-ledger", 12.2, 0.12, 6.3, 220, 0.14, [
        "Each claim carries a label:",
        "observed, reported, measured, inferred, illustrative, missing.",
        "A leaf photo is not a soil test.",
    ]),
    ("s4-blood", 18.6, 0.14, 8.0, 265, 0.12, [
        "Blood is VYORA’s deterministic reasoning engine.",
        "Fixed Bihar maize rules rank investigations:",
        "waterlogging and root-zone hypoxia first, nitrogen deficiency second.",
        "Triage only, never a prescription.",
    ]),
    ("s5-rootzone", 27.0, 0.20, 6.6, 222, 0.16, [
        "Look below the leaf.",
        "Above ground, yellowing is observed.",
        "Below, the root zone is partly recorded: root depth and colour are missing.",
    ]),
    ("s6-blackbox", 33.8, 0.22, 7.1, 230, 0.18, [
        "The field remembers.",
        "The Plant Black Box keeps an append-only, owner-scoped record: summary and history.",
        "Observed change is logged; cause stays unverified.",
    ]),
    ("s7-limits", 41.4, 0.18, 7.2, 205, 0.16, [
        "It will not prescribe from leaf colour,",
        "claim an intervention caused improvement,",
        "or present a leaf photo as proof of soil or roots.",
    ]),
    ("s8-field", 49.0, 0.32, 6.25, 200, 0.18, [
        "Built first for Kharif maize on the alluvial plains of Bihar.",
        "English and Hindi, on the phone, in the field.",
        "Private records.",
    ]),
    ("s9-close", 55.6, 0.14, 6.4, 215, 0.14, [
        "Intelligence beneath the surface.",
        "A yellow leaf is a fact.",
        "Agricultural intelligence for the field.",
        "Sample plot, demo data.",
    ]),
]


def audio_duration(path: str) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True,
    ).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


def synth_phrase(text: str, rate: int, tmpdir: str, tag: str) -> str:
    """Synthesise one phrase, trim edge silence, retry if the voice engine truncates."""
    aiff = os.path.join(tmpdir, f"{tag}.aiff")
    wav = os.path.join(tmpdir, f"{tag}.wav")
    words = max(1, len(text.split()))
    min_ok = max(0.42, 0.15 * words)
    max_ok = 0.62 * words + 0.7
    trim = (
        "silenceremove=start_periods=1:start_duration=0:start_threshold=-50dB,"
        "areverse,"
        "silenceremove=start_periods=1:start_duration=0:start_threshold=-50dB,"
        "areverse"
    )
    for attempt in range(16):
        subprocess.run(["say", "-v", VOICE, "-r", str(rate), "-o", aiff, text], check=True)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", aiff, "-af", trim,
             "-ar", str(SAMPLE_RATE), "-ac", "1", "-c:a", "pcm_s16le", wav],
            check=True,
        )
        d = audio_duration(wav)
        if min_ok <= d <= max_ok:
            return wav
        time.sleep(0.35)
    raise RuntimeError(f"Speech for {text!r} failed duration sanity ({d:.2f}s, expected {min_ok:.2f}–{max_ok:.2f}s)")


def read_pcm(path: str) -> bytes:
    with wave.open(path, "rb") as w:
        assert w.getframerate() == SAMPLE_RATE and w.getnchannels() == 1 and w.getsampwidth() == 2, path
        return w.readframes(w.getnframes())


def main() -> int:
    os.makedirs(OUT_DIR, exist_ok=True)
    total_frames = int(round(FILM_DURATION * SAMPLE_RATE))
    track = bytearray(total_frames * 2)
    report = []
    with tempfile.TemporaryDirectory(prefix="vyora-vo-") as tmpdir:
        for sid, scene_start, local_start, scene_end, rate, gap, phrases in SCENES:
            cursor = scene_start + local_start
            scene_voice_local_start = local_start
            for i, text in enumerate(phrases):
                wav = synth_phrase(text, rate, tmpdir, f"{sid}-{i}")
                pcm = read_pcm(wav)
                frames = len(pcm) // 2
                start_frame = int(round(cursor * SAMPLE_RATE))
                end_frame = start_frame + frames
                limit_frame = int(round((scene_start + scene_end) * SAMPLE_RATE))
                if end_frame > limit_frame:
                    over = (end_frame - limit_frame) / SAMPLE_RATE
                    print(f"{sid}: phrase {i} overruns scene limit by {over:.2f}s: {text!r}", file=sys.stderr)
                    return 1
                track[start_frame * 2:end_frame * 2] = pcm
                cursor += frames / SAMPLE_RATE + gap
            scene_voice_local_end = cursor - gap - scene_start
            report.append((sid, scene_voice_local_start, scene_voice_local_end, scene_end, len(phrases)))

    raw = os.path.join(OUT_DIR, "_narration_raw.wav")
    with wave.open(raw, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(bytes(track))

    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", raw,
         "-af", "highpass=f=75,loudnorm=I=-16:TP=-1.5:LRA=11",
         "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le", OUT_FILE],
        check=True,
    )
    os.remove(raw)

    for sid, a, b, scene_end, n in report:
        print(f"{sid:12} local voice {a:5.2f}s → {b:5.2f}s  (scene {scene_end:5.2f}s)  {n} phrases")
    print(f"Wrote {OUT_FILE} ({audio_duration(OUT_FILE):.2f}s, {os.path.getsize(OUT_FILE) / 1024:.0f} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
