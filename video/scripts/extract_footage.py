#!/usr/bin/env python3
"""Cut the film's footage clips from the two raw VYORA screen recordings.

Raw recordings live outside the repo in the sibling folder
../VYORA-video-assets/raw (relative to the VYORA/video project). Each clip is
cropped from the 2816x1762 capture to a focused region, normalised to 30 fps
H.264, and stripped of audio.

Run from video/:  python3 scripts/extract_footage.py
"""
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.normpath(os.path.join(ROOT, "..", "..", "VYORA-video-assets", "raw"))
OUT_DIR = os.path.join(ROOT, "assets", "footage")

# name, raw index (0 = first recording), start s, duration s,
# crop w:h:x:y in source pixels, output w:h
CLIPS = [
    # Observation form -> assessment -> pH 8.2 scrolled into view (sample plot "nabo").
    ("record.mp4", 1, 64.55, 7.60, "2312:1300:264:198", "1920:1080"),
    # Root-zone cross-section, held on screen. Played slow (0.36x) in the scene.
    ("rootzone.mp4", 1, 74.35, 2.30, "2420:1361:210:401", "1920:1080"),
    # Plant Black Box: Field intelligence record + deterministic field summary.
    ("summary.mp4", 1, 78.90, 4.20, "2354:1324:253:396", "1920:1080"),
    # Field history & follow-up log (clean crop; field-photo thumbnails stay outside frame).
    ("history.mp4", 1, 95.75, 1.70, "2354:1324:231:264", "1920:1080"),
    # Hindi "sample plot" hero band (dark hero only; sign-in form below is cropped out).
    ("hindi-hero.mp4", 0, 28.35, 1.76, "2816:928:0:0", "1920:632"),
    # English "sample plot" hero band, same framing.
    ("english-hero.mp4", 0, 30.19, 1.02, "2816:928:0:0", "1920:632"),
    # Homepage hero: Growing Root scroll animation -> premise section entering.
    ("growing-root.mp4", 0, 261.20, 3.30, "2816:1584:0:0", "1920:1080"),
]


def main() -> int:
    raws = sorted(glob.glob(os.path.join(RAW_DIR, "*.mov")))
    if len(raws) < 2:
        print(f"Expected two raw .mov files in {RAW_DIR}", file=sys.stderr)
        return 1
    os.makedirs(OUT_DIR, exist_ok=True)
    for name, index, start, duration, crop, size in CLIPS:
        out = os.path.join(OUT_DIR, name)
        vf = f"fps=30,crop={crop},scale={size}:flags=lanczos"
        cmd = [
            "ffmpeg", "-y", "-loglevel", "error",
            "-ss", str(start), "-t", str(duration), "-i", raws[index],
            "-vf", vf,
            "-c:v", "libx264", "-preset", "medium", "-crf", "17",
            "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", out,
        ]
        subprocess.run(cmd, check=True)
        size_mb = os.path.getsize(out) / (1024 * 1024)
        print(f"{name}: {duration:.2f}s from recording {index + 1} @ {start:.2f}s "
              f"crop={crop} -> {size} ({size_mb:.1f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
