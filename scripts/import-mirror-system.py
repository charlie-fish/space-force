#!/usr/bin/env python3
"""Prepare the approved Mirror System PNG for the existing web-art pipeline.

Usage: python scripts/import-mirror-system.py '/path/to/Mirror System.png'
Requires Pillow. Coordinates refer to the approved 1168 x 1347 source artwork.
"""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('image', type=Path)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    manifest_path = root / 'src/art-data.json'
    manifest = json.loads(manifest_path.read_text())
    with Image.open(args.image) as original:
        source = original.convert('RGBA')
        if source.size != (1168, 1347):
            raise ValueError('Expected the approved 1168 x 1347 Mirror System artwork.')
        planets = [
            (6, (830, 920), 195, [(835, 808), (936, 869), (734, 875), (838, 935), (752, 1008), (916, 1008)]),
            (1, (306, 956), 79, [(306, 951)]),
            (2, (170, 630), 124, [(123, 601), (221, 645)]),
            (2, (391, 295), 120, [(347, 270), (439, 313)]),
            (3, (853, 406), 135, [(810, 367), (915, 390), (850, 470)]),
        ]
        for capacity, _, _, slots in planets:
            assert len(slots) == capacity
            for x, y in slots:
                r, g, b, a = source.getpixel((x, y))
                if not (100 < min(r, g, b) < 210 and max(r, g, b)-min(r, g, b) < 12 and a > 240):
                    raise ValueError(f'Settlement anchor does not match the source artwork: {(x, y)}')
        output = root / 'public/art/systems/mirror.webp'
        # Use the same delivery dimensions as the existing system hexes.
        source.resize((400, 462), Image.Resampling.LANCZOS).save(output, 'WEBP', quality=90, method=6)
    def point(x, y):
        return {'x': round(x/1168, 6), 'y': round(y/1347, 6)}
    definitions = []
    for index, (capacity, centre, radius, slots) in enumerate(planets):
        definitions.append({'capacity': capacity, **point(*centre),
                            'radiusX': round(radius/1168, 6), 'radiusY': round(radius/1347, 6),
                            'home': index == 0, 'index': index, 'id': f'system.mirror.planet.{index}',
                            'settlementSlots': [point(*slot) for slot in slots]})
    manifest['systems']['system.mirror'] = {
        'id': 'system.mirror', 'name': 'Mirror System', 'image': '/art/systems/mirror.webp',
        'width': 400, 'height': 462, 'bytes': output.stat().st_size,
        'sun': {**point(532, 605), 'radiusX': round(179/1168, 6), 'radiusY': round(179/1347, 6)},
        'planets': definitions, 'homePlanetIndex': 0,
        'fixedBlackHoles': [], 'fixedWarps': [], 'blockedEdges': [],
        'source': {'filename': 'Mirror System.png', 'generated': '2026-12-11',
                   'sha256': hashlib.sha256(args.image.read_bytes()).hexdigest(),
                   'description': 'Designer-requested Mirror artwork, final spacing revision; shared by all Mirror instances.'},
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False)+'\n')
    print(f'Mirror System: {output.stat().st_size:,} bytes, fourteen settlement anchors.')


if __name__ == '__main__':
    main()
