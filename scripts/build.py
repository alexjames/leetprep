#!/usr/bin/env python3
"""Build the deployable site into dist/.

This is the build command for Cloudflare:  python3 scripts/build.py
Output directory:                          dist

It validates every cards/*.json, regenerates manifest.json, then copies only the
files the site needs into dist/ (so README, scripts/, etc. aren't published).
A bad card file exits non-zero, which makes Cloudflare fail the build and keep
serving the previous version of the site.
"""
import shutil
from pathlib import Path

import build_manifest  # lives next to this script

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SITE_FILES = ["index.html", "app.js", "style.css", "manifest.json", "_headers"]


def main():
    build_manifest.main()  # validates cards, writes manifest.json (exits on error)

    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()

    for name in SITE_FILES:
        shutil.copy2(ROOT / name, DIST / name)
    shutil.copytree(ROOT / "cards", DIST / "cards")

    count = sum(1 for p in DIST.rglob("*") if p.is_file())
    print(f"site assembled in {DIST} ({count} files)")


if __name__ == "__main__":
    main()
