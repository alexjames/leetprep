#!/usr/bin/env python3
"""Scan cards/*.json and write manifest.json (the topic list the site loads).

Run it from the repo root:  python3 scripts/build_manifest.py
The GitHub Actions workflow runs it automatically on every push.

Each card file must look like:
  {"topic": "Title", "description": "optional", "cards": [{"front": "...", "back": "..."}]}
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CARDS_DIR = ROOT / "cards"


def fail(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    files = sorted(CARDS_DIR.glob("*.json"))
    if not files:
        fail(f"no card files found in {CARDS_DIR}")

    topics = []
    total = 0
    for path in files:
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            fail(f"{path.name}: invalid JSON ({e})")

        title = data.get("topic")
        cards = data.get("cards")
        if not isinstance(title, str) or not title.strip():
            fail(f"{path.name}: missing a non-empty 'topic' string")
        if not isinstance(cards, list) or not cards:
            fail(f"{path.name}: 'cards' must be a non-empty list")

        seen = set()
        for i, card in enumerate(cards, start=1):
            if not isinstance(card, dict):
                fail(f"{path.name}: card #{i} is not an object")
            for key in ("front", "back"):
                if not isinstance(card.get(key), str) or not card[key].strip():
                    fail(f"{path.name}: card #{i} needs a non-empty '{key}' string")
            if card["front"] in seen:
                fail(f"{path.name}: card #{i} repeats an earlier front (progress is keyed on it)")
            seen.add(card["front"])

        topics.append(
            {
                "id": path.stem,
                "title": title.strip(),
                "description": (data.get("description") or "").strip(),
                "file": f"cards/{path.name}",
                "count": len(cards),
            }
        )
        total += len(cards)

    manifest = {"topics": topics}
    (ROOT / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(f"manifest.json written: {len(topics)} topics, {total} cards")


if __name__ == "__main__":
    main()
