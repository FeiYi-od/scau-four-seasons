# SPDX-License-Identifier: GPL-3.0-only
"""Build sign-glyphs.bin: triangulated glyph outlines for every sign character.

Run inside Blender (it converts font text to meshes):

    blender --factory-startup -b --python src/campus/arena/indoor/glyph_build.py \\
        -- --out src/campus/arena/indoor/sign-glyphs.bin

The cache is committed, so pack_arena_layer.py needs only Python and produces
the same bytes on every machine. Regenerate it only when a sign gains a new
character or the font choice changes, then rebuild arena-layer.gz/.json.

Font selection: the first existing file in FONT_STACK is the primary face. For
a character missing from the primary face (detected by matching its outline
against the face's .notdef box), later fonts in FALLBACK_STACK are tried and
scaled to the primary face's cap height. A character with no glyph in any font
aborts with an error instead of writing a silent placeholder.
Glyph coordinates are pen-origin em units, quantised to 1/4096 em, with one
advance per character. Generic space handling comes from measuring the font.
"""
from __future__ import annotations

import argparse
import importlib.util
from pathlib import Path
import struct
import sys

import bpy

HERE = Path(__file__).resolve().parent
SCALE = 4096

FONT_STACK = (
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Medium.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJKsc-Regular.otf",
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simhei.ttf",
)
FALLBACK_STACK = (
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/Library/Fonts/Arial Unicode.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "C:/Windows/Fonts/arialuni.ttf",
    "C:/Windows/Fonts/seguisym.ttf",
)
RESOLUTION = 3
NOTDEF_PROBE = "\ue000"


def render(text, font, res_u=RESOLUTION):
    """Return (triangles in em, (minx, maxx, miny, maxy) or None)."""
    curve = bpy.data.curves.new("glyph", type="FONT")
    curve.body = text
    curve.font = font
    curve.size = 1.0
    curve.resolution_u = res_u
    curve.align_x = "LEFT"
    curve.align_y = "BOTTOM_BASELINE"
    curve.extrude = 0.0
    curve.fill_mode = "FRONT"
    obj = bpy.data.objects.new("glyph", curve)
    bpy.context.collection.objects.link(obj)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = obj.evaluated_get(depsgraph).to_mesh()
    mesh.calc_loop_triangles()
    tris = []
    xs, ys = [], []
    for tri in mesh.loop_triangles:
        pts = [(mesh.vertices[i].co.x, mesh.vertices[i].co.y) for i in tri.vertices]
        (x0, y0), (x1, y1), (x2, y2) = pts
        area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
        if abs(area) < 1e-12:
            continue
        if area < 0:
            pts[1], pts[2] = pts[2], pts[1]
        tris.append(pts)
        for x, y in pts:
            xs.append(x)
            ys.append(y)
    box = (min(xs), max(xs), min(ys), max(ys)) if xs else None
    obj.evaluated_get(depsgraph).to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.curves.remove(curve)
    return tris, box


def signature(tris, box):
    if not tris or box is None:
        return None
    return (len(tris),
            tuple(round(v, 3) for v in box),
            tuple(tuple(round(c, 2) for p in tri for c in p) for tri in tris[:4]))


def load_fonts():
    primary = None
    for path in FONT_STACK:
        if Path(path).exists():
            primary = (path, bpy.data.fonts.load(path))
            break
    if primary is None:
        raise SystemExit("No primary CJK font found. Checked:\n  " + "\n  ".join(FONT_STACK))
    fallbacks = [(path, bpy.data.fonts.load(path)) for path in FALLBACK_STACK if Path(path).exists()]
    return primary, fallbacks


def cap_height(font):
    _, box = render("A", font)
    if box is None:
        raise SystemExit("Font has no Latin A for scale calibration")
    return box[3] - box[2]


def collect_chars():
    sys.path.insert(0, str(HERE))
    spec = importlib.util.spec_from_file_location("arena_indoor_model", HERE / "model.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    model = module.build(web=True)
    texts = []
    for room in model["rooms"].values():
        for rows in room["layers"].values():
            texts += [r[2] for r in rows if r[0] == "t"]
    for rows in model["library"].values():
        texts += [r[2] for r in rows if r[0] == "t"]
    for rows in model["route"]["geometry"].values():
        texts += [r[2] for r in rows if r[0] == "t"]
    return sorted(set("".join(texts)))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=HERE / "sign-glyphs.bin")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    chars = collect_chars()
    (primary_path, primary), fallbacks = load_fonts()
    notdef = signature(*render(NOTDEF_PROBE, primary))
    base_cap = cap_height(primary)
    fonts = [(primary_path, primary, 1.0)]
    for path, font in fallbacks:
        fonts.append((path, font, base_cap / cap_height(font)))
    # Space advance from the primary font, measured around a digit pair.
    digit = "0" if signature(*render("0", primary)) not in (None, notdef) else "A"
    _, single = render(digit + digit, primary)
    _, spaced = render(digit + " " + digit, primary)
    if single is None or spaced is None:
        raise SystemExit("Cannot measure space advance in " + primary_path)
    entries = [(" ", spaced[1] - single[1], [], None)]
    used = {}
    missing = []
    for ch in chars:
        if ch == " ":
            continue
        found = None
        for path, font, scale in fonts:
            tris, box = render(ch, font)
            sig = signature(tris, box)
            if sig is None:
                continue
            if font is primary and sig == notdef:
                continue
            _, doubled = render(ch + ch, font)
            if doubled is None:
                continue
            advance = (doubled[1] - box[1]) * scale
            found = (path, font, scale, tris, advance)
            break
        if found is None:
            missing.append(ch)
            continue
        path, font, scale, tris, advance = found
        used[path] = used.get(path, 0) + 1
        scaled = [[(x * scale, y * scale) for x, y in tri] for tri in tris]
        entries.append((ch, advance, scaled, box))
    if missing:
        raise SystemExit("No font glyph for characters: " + " ".join(repr(c) for c in missing)
                         + "\nAdd a font that covers them to FALLBACK_STACK.")
    entries.sort(key=lambda e: e[0])
    out = bytearray(b"GLY1" + struct.pack("<H", len(entries)))
    total = 0
    for ch, advance, tris, _ in entries:
        raw = ch.encode("utf8")
        out += struct.pack("<H", len(raw)) + raw
        out += struct.pack("<hH", round(advance * SCALE), len(tris))
        for tri in tris:
            for x, y in tri:
                qx, qy = round(x * SCALE), round(y * SCALE)
                if not (-32768 <= qx <= 32767 and -32768 <= qy <= 32767):
                    raise SystemExit("Glyph coordinate out of int16 range for " + repr(ch))
                out += struct.pack("<hh", qx, qy)
        total += len(tris)
    args.out.write_bytes(out)
    print("glyphs", len(entries), "triangles", total, "bytes", len(out),
          "fonts", {Path(k).name: v for k, v in used.items()})


if __name__ == "__main__":
    main()
