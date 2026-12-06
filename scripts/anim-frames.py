"""Cut PokeAPI's Black/White animated GIFs into PNG frames Herdr can swap.

usage: python3 scripts/anim-frames.py <gif dir> mods/pokedex-agents/pokemon/anim mods/pokedex-agents/pokemon > manifest.json
The GIFs are PokeAPI's sprites/pokemon/versions/generation-v/black-white/animated/<id>.gif; the
manifest goes into mods/pokedex-agents/anim.js.
Writes <out>/<id>/<n>.png (n from 0), up to MAX_FRAMES evenly spaced frames shown MIN_MS-MAX_MS
apart, and prints a JSON manifest {id: [frames, ms per frame, size, feet, center offset]}: the last
three measure the static <static dir>/<id>.png (fractions of its canvas), so a frame sprite can stand
where the static one does.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageSequence

MAX_FRAMES = 12
MIN_MS = 80
MAX_MS = 140
SCALE = 2


def frames_of(path):
    im = Image.open(path)
    out = []
    for frame in ImageSequence.Iterator(im):
        out.append((frame.convert("RGBA").copy(), frame.info.get("duration", 100) or 100))
    return out


def placement(static_png):
    im = Image.open(static_png).convert("RGBA")
    left, top, right, bottom = im.getbbox()
    size = max(right - left, bottom - top) / im.width
    feet = (im.height - bottom) / im.height
    center = (left + right) / 2 / im.width - 0.5
    return [round(size, 3), round(feet, 3), round(center, 3)]


def main(src, dst, static):
    manifest = {}
    for gif in sorted(Path(src).glob("*.gif"), key=lambda p: int(p.stem)):
        frames = frames_of(gif)
        total = sum(ms for _, ms in frames)
        step = max(1, round(len(frames) / MAX_FRAMES)) if len(frames) > MAX_FRAMES else 1
        picked = [img for img, _ in frames[::step]][:MAX_FRAMES]
        boxes = [img.getbbox() for img in picked if img.getbbox()]
        left = min(b[0] for b in boxes)
        top = min(b[1] for b in boxes)
        right = max(b[2] for b in boxes)
        bottom = max(b[3] for b in boxes)
        side = max(right - left, bottom - top)
        out = Path(dst) / gif.stem
        out.mkdir(parents=True, exist_ok=True)
        for n, img in enumerate(picked):
            crop = img.crop((left, top, right, bottom))
            square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
            # Feet on the floor: centered across, flush with the bottom.
            square.paste(crop, ((side - crop.width) // 2, side - crop.height))
            square.resize((side * SCALE, side * SCALE), Image.NEAREST).save(out / f"{n}.png", optimize=True)
        manifest[int(gif.stem)] = [len(picked), min(MAX_MS, max(MIN_MS, round(total / len(picked)))),
                                   *placement(Path(static) / f"{gif.stem}.png")]
    print(json.dumps(manifest, separators=(",", ":")))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
