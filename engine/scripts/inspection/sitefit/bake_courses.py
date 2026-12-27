# SPDX-License-Identifier: GPL-3.0-only
"""Pack necessary fine WSP faces by their actual L0 cell, retaining local ordinals."""

import argparse
import base64
import json
import struct
import subprocess
import tempfile
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np

ENGINE = Path(__file__).resolve().parents[3]
TARGET = ENGINE / "src/view/grounds/roadCourses.json"
FACE = np.dtype([("source", "<u4"), ("first", ">u4"), ("p", "<f4", (3, 3))])


def read(path):
    return json.loads(path.read_bytes())


def require(value, message):
    if not value:
        raise ValueError(message)


def fitted_bounds(atlas, pages, rows, offsets, faces):
    """Enclose the actual fitted WSP in its original streaming page.

    L0 ownership comes from the survey cells, independently of a transfer.
    The lower shore and the raised athletic field extend beyond the mother
    model's box. Use their own rendered corners, never the proposed donors.
    """
    bounds = np.rint(np.array([r[4:10] for r in atlas], dtype=float) * 2000).astype(np.int64)
    source = bounds.copy()
    for i, row in enumerate(rows):
        host = pages[row[0]]
        raw = faces["p"][offsets[i] : offsets[i + 1]]
        if not len(raw):
            continue
        # All authored fragment frames are on a half-mm lattice.
        xyz = raw.reshape(-1, 3)
        ends = np.rint(np.stack([xyz.min(0), xyz.max(0)]).astype(float) * 2000).astype(np.int64)
        bounds[host, :3] = np.minimum(bounds[host, :3], ends[0])
        bounds[host, 3:] = np.maximum(bounds[host, 3:], ends[1])
    changed = np.flatnonzero((source != bounds).any(axis=1))
    return bounds, [[int(i), *bounds[i].tolist()] for i in changed]


def packet(scene, requested):
    rows = read(scene / "visible.json")
    meta = read(scene / "fragment-frames.json")
    atlas, frames = meta["pages"], meta["frames"]
    masks = read(scene / "masks.json")
    survey = read(scene / "capture.json")
    require(
        masks["geometry"] == meta["geometry"] and masks["relief"] == survey["layers"][-1]["sha256"],
        "different course inputs",
    )
    addresses = {tuple(row[:2]): i for i, row in enumerate(rows)}
    offsets = np.cumsum([0] + [r[5] for r in rows])
    pages = {row[11]: i for i, row in enumerate(atlas)}
    base = {(x, z): i for i, (level, x, z, *_) in enumerate(atlas) if level == 0}
    require(len(addresses) == len(rows) == len(frames) and len(atlas) == len(pages), "ambiguous address")
    faces = np.memmap(scene / "visible.bin", mode="r", dtype=FACE)
    order = np.memmap(scene / "ordinals.u32", mode="r", dtype="<u4")
    colours = np.memmap(scene / "corners.bin", mode="r", dtype=">u4").reshape(-1, 3)
    require(len(faces) == len(order) == len(colours) == offsets[-1], "incomplete face inventory")
    fitted, extents = fitted_bounds(atlas, pages, rows, offsets, faces)
    active = {tuple(key) for key in masks["transferred"]}
    kept, shown, assignments = {}, {}, defaultdict(dict)
    for page, k, _, _, whole, special, selection, mask, _ in masks["records"]:
        if mask is not None:
            shown[page, k] = set(mask)
        if whole or special or selection == []:
            kept[page, k] = None
        elif selection:
            kept[page, k] = set(selection)
    unique, swatches = set(), set()
    for page, k, ordinal, source in requested:
        key = page, k
        copy = page, k, ordinal
        keep = kept.get(key, ())
        require(
            copy not in unique
            and copy not in active
            and keep is not None
            and ordinal not in keep
            and (key not in shown or ordinal in shown[key]),
            f"duplicate or filtered ground face {copy}",
        )
        unique.add(copy)
        i = addresses[key]
        lo, hi = offsets[i : i + 2]
        index = lo + int(np.searchsorted(order[lo:hi], ordinal))
        require(
            index < hi
            and order[index] == ordinal
            and faces[index]["source"] == source
            and 0 <= source < rows[i][4]
            and 0 <= ordinal < frames[i][5],
            f"stale ground face {copy}",
        )
        size, x, y, z, q, *_ = frames[i]
        require(q == 0.0005 and rows[i][2] in (1, 2) and size == rows[i][4], "unsupported course frame")
        # Float samples are round-tripped to the native lattice. The payload
        # carries the exact, signed 16-bit corners, not rounded world floats.
        raw = faces[index]["p"]
        p = np.rint(raw.astype(float) * 2000).astype(np.int64)
        local = p - np.array([x, y, z]) * 2000
        require(
            local.min() >= -32768 and local.max() <= 32767 and np.array_equal((p / 2000).astype("f4"), raw),
            "not a native grid point",
        )
        require(np.cross(p[1] - p[0], p[2] - p[0])[1] > 0, "vertical or inverted road course")
        cell = tuple(p[:, ::2].sum(0) // (3 * 2000 * 128))
        host = base[cell]
        # Preserve the original XZ footprint, even for cells widened by
        # other fitted models. Only the measured local height may differ.
        bounds = np.rint(np.array(atlas[host][4:10]) * 2000).astype(np.int64)
        bounds[1::3] = fitted[host, 1::3]
        require(
            (p.min(0) >= bounds[:3]).all() and (p.max(0) <= bounds[3:]).all(),
            f"course outside support {copy}",
        )
        ink = colours[index].tolist()
        require(faces[index]["first"] == ink[0], "inconsistent corner colours")
        swatches.update(ink)
        assignments[host].setdefault(i, []).append((ordinal, source, local.tolist(), ink))

    palette = sorted(swatches)
    hosts = []
    for host, groups in sorted(assignments.items()):
        body = bytearray()
        total, donors = 0, set()
        for i in sorted(groups):
            page, k, _, first, size, _ = rows[i]
            donors.add(pages[page])
            points, triangles = {}, []
            for ordinal, source, corners, inks in sorted(groups[i]):
                vertices = []
                for point, colour in zip(corners, inks, strict=True):
                    vertex = (*point, palette.index(colour))
                    vertices.append(points.setdefault(vertex, len(points)))
                triangles.append((ordinal, source, *vertices))
            body.extend(
                struct.pack(
                    "<HHIHhhhHH", pages[page], k, first, size, *frames[i][1:4], len(points), len(triangles)
                )
            )
            for point in points:
                body.extend(struct.pack("<hhhH", *point))
            for item in triangles:
                body.extend(struct.pack("<5H", *item))
            total += len(triangles)
        hosts.append(
            {"host": host, "donors": sorted(donors), "count": total, "data": base64.b64encode(body).decode()}
        )
    require(len(unique) == sum(row["count"] for row in hosts), "course accounting")
    return {"geometry": meta["geometry"], "relief": masks["relief"], "palette": palette, "bounds": extents, "hosts": hosts}


def capture(engine, scene):
    for name, args in (
        ("capture", [scene, "-1600", "-1152", "1600", "832", "8", "--authoring", "--courses"]),
        ("survey", [scene / "survey.json"]),
    ):
        subprocess.run(
            ["node", "--import", "tsx", f"scripts/inspection/sitefit/{name}.ts", *args],
            cwd=engine,
            check=True,
        )


def build(scene, args):
    if args.need:
        requested = read(args.need)
    else:
        from retreat import scan

        requested, report = scan(scene, args.root, args.survey)
        if args.report:
            args.report.write_text(json.dumps(report, ensure_ascii=False, separators=(",", ":")) + "\n")
    data = packet(scene, requested)
    # One record per spatial cell keeps merges and reviews local.
    raw = json.dumps(data, separators=(",", ":")).replace('{"host":', '\n{"host":').encode() + b"\n"
    if args.write:
        args.out.write_bytes(raw)
    require(args.out.read_bytes() == raw, "rebuild the distant courses from the current ground survey")
    print(len(data["hosts"]), "cells,", len(requested), "faces,", len(raw), "bytes", sha256(raw).hexdigest())


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--capture", type=Path, help="existing --authoring --courses inventory")
    p.add_argument("--root", type=Path, default=ENGINE, help="mounted engine with the same atlas and models")
    p.add_argument("--survey", type=Path, help="matching survey.ts output if outside capture folder")
    p.add_argument("--need", type=Path, help="reuse retreat.py addresses instead of re-evaluating visibility")
    p.add_argument("--report", type=Path, help="write per-band projected opening witnesses")
    p.add_argument("--out", type=Path, default=TARGET)
    p.add_argument("--write", action="store_true", help="update the course packet, otherwise verify it")
    args = p.parse_args()
    if args.need and args.report:
        p.error("--report requires a fresh scan")
    if not args.capture and (args.need or args.survey):
        p.error("supply --capture to reuse an existing survey")
    if args.capture:
        build(args.capture, args)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            scene = Path(tmp) / "scene"
            capture(args.root, scene)
            build(scene, args)


if __name__ == "__main__":
    main()
