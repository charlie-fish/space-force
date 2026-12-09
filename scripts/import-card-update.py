#!/usr/bin/env python3
"""Import the nine designer-supplied v1.81 card PNGs without altering their pixels.

Usage: python scripts/import-card-update.py '/path/to/Updated card graphics.zip'
Requires Pillow with WebP support. Source images remain outside the public tree.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
from pathlib import Path
from zipfile import ZipFile

from PIL import Image


CARDS = {
    "tech.rapid-advance": 4,
    "tech.insurance": 27,
    "event.multicultural-tension": 46,
    "event.spacetime-rip": 48,
    "event.vorsprung": 50,
    "event.migration": 53,
    "event.hive-mind": 55,
    "event.el-mayarah": 58,
    "event.alliance": 64,
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    manifest_path = root / "src/art-data.json"
    manifest = json.loads(manifest_path.read_text())
    definitions = json.loads((root / "src/cards-data.json").read_text())
    migration = next(card for card in definitions["events"] if card["id"] == "event.migration")
    converted = []
    with ZipFile(args.archive) as archive:
        members = [item for item in archive.infolist()
                   if not item.is_dir() and not item.filename.startswith("__MACOSX/")
                   and not Path(item.filename).name.startswith("._")]
        for card_id, page in CARDS.items():
            filename = f"SpaceForce Cards v1.81_1_{page}.png"
            matches = [item for item in members if Path(item.filename).name == filename]
            if len(matches) != 1:
                raise ValueError(f"Expected one {filename}; found {len(matches)}")
            source = archive.read(matches[0])
            with Image.open(io.BytesIO(source)) as original:
                original.load()
                rgba = original.convert("RGBA")
                if rgba.size != (733, 1182):
                    raise ValueError(f"Unexpected size for {filename}: {rgba.size}")
                image = rgba.convert("RGB") if rgba.getextrema()[3] == (255, 255) else rgba
                encoded = io.BytesIO()
                image.save(encoded, "WEBP", lossless=True, method=6, exact=True)
                data = encoded.getvalue()
                with Image.open(io.BytesIO(data)) as check:
                    if check.convert("RGBA").tobytes() != rgba.tobytes():
                        raise ValueError(f"Pixel verification failed for {filename}")
            checksum = hashlib.sha256(source).hexdigest()
            folder = "tech" if card_id.startswith("tech.") else "events"
            image_path = f"/art/{folder}/{card_id.split('.', 1)[1]}-{checksum[:10]}.webp"
            converted.append((card_id, filename, checksum, image_path, data))

    # Mutate only after every source image has passed decoding and pixel checks.
    previous = []
    for card_id, filename, checksum, image_path, data in converted:
        card = manifest["cards"][card_id]
        previous.append(card["image"])
        (root / "public" / image_path.lstrip("/")).write_bytes(data)
        card.update(image=image_path, width=733, height=1182, bytes=len(data),
                    source={"archive": args.archive.name, "filename": filename,
                            "sha256": checksum, "received": "2026-12-07"})
        if card_id == "event.migration":
            card["text"] = migration["text"]
        print(f"{card_id}: {len(data):,} bytes, original pixels verified")
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    referenced = {card["image"] for card in manifest["cards"].values()}
    for path in previous:
        if path not in referenced:
            (root / "public" / path.lstrip("/")).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
