# SPDX-License-Identifier: MIT
"""Fit the original Jiaosan lawn to the north entrance paving.

Run on capture.ts OUT -712 -139 -665 -110 1 --authoring --courses --unbedded
or the corresponding full-campus survey. The painted
street strip shares its floor triangles with the active walk in
hs2Third.ts. It is NOT part of the WSP palette used by the campus bake.
"""
import argparse
import json
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import shapely as sh

from bake_huashan_turf import CLEARANCE, fit
from overlap_faces import planes, active_frames
from section import VISIBLE, read

SOURCE = ["c3ce87a6f63f027e", 11, 0, 9949, 4113]
FAN = ["392b4363ceab0055", 31, 1, 31404, 42]
WALK = "surface.hs2-third-walk1-deck-0.-22.-4"
ROAD = {"surface.hs2-boulevard-deck-" + k + ".-22.-5" for k in ("2-4", "2-5", "3-0", "3-1")}
WINDOW = (-690.5, -126.04, -679, -120.25)


def block(scene, name, dtype, selector):
    rows = read(scene / (name + ".json"))
    i, = [i for i, row in enumerate(rows) if selector(row)]
    start = sum(row[-1 if name == "visible" else 1] for row in rows[:i])
    n = rows[i][-1 if name == "visible" else 1]
    data = np.memmap(scene / (name + ".bin"), mode="r", dtype=dtype)
    return rows, i, data[start:start + n]


def bake(scene, source=SOURCE, base=None):
    rows, i, visible = block(scene, "visible", VISIBLE, lambda r: r[:5] == source)
    frame = active_frames(scene, read(scene / "capture.json"), rows)[i]
    if frame != ([4113, -702, 11, -111, .002] if base is None else [42, -680, 4, -120, .0005]):
        raise ValueError("Unrecognized north entrance fragment")
    if base is not None:
        visible = visible[np.isin(visible["face"], [38, 39])]
    soil = visible["p"][(visible["ink"] == [153, 183, 97, 4]).all(axis=1)].astype(float)
    def active(key):
        return block(scene, "active", np.dtype(("<f4", (3, 3))), lambda r: r[0] == key and r[3])[2]
    raw = active(WALK)
    # The tree beds and the outer green border are authored finishes.
    # Use only the tiled panels between the road and the red forecourt.
    x, _, z = raw.astype(float).mean(axis=1).T
    d = z - (-129.64 + 2.37 / 124.52 * (x + 620.24) + 4.95)
    beds = (np.abs(x + 685.5) > 4.26) & (d > 1.016) & (d < 2.921)
    walk = raw[(d < 6.954) & ~beds].astype(float)
    rectangle = sh.box(*WINDOW)
    if base is None:
        # The roadway has its own triangles at the foot of the sloped
        # lawn. Include the near curb, not the rest of the boulevard.
        walk = np.concatenate([walk, *(active(k) for k in sorted(ROAD))])
        rectangle = sh.union(rectangle, sh.box(-694.85, -126.55, -678.65, -125.76))
        # Only the rendered outer panels over an intact brick forecourt
        # may be omitted. Check coverage of the entire omitted footprint.
        strip = raw[(d > 6.954) & (x >= -694.3) & (x < -673.84)]
        all_visible = np.memmap(scene / "visible.bin", mode="r", dtype=VISIBLE)
        cover = []
        start = 0
        for row in rows:
            if row[0] in (SOURCE[0], FAN[0], "2936aa3789e763ff"):
                v = all_visible[start:start + row[-1]]
                q = v["p"][(v["ink"] == [168, 125, 107, 0]).all(axis=1)]
                cover.extend(sh.polygons(q[:, :, ::2]))
            start += row[-1]
        if not len(strip) or sh.union_all(sh.polygons(strip[:, :, ::2])).difference(sh.union_all(cover)).area > 1e-6:
            raise ValueError("Incomplete brick forecourt below Jiaosan verge")
    pieces = []
    for p in (soil, walk):
        normals = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        p = p[normals[:, 1] > 1e-9]
        pieces.append(p[sh.intersects(sh.polygons(p[:, :, ::2]), rectangle)])
    soil, walk = pieces
    p = np.concatenate(pieces)
    tape = SimpleNamespace(p=p, xz=p[:, :, ::2], equations=planes(p))
    polygons = sh.polygons(tape.xz)
    a, b = sh.STRtree(polygons[len(soil):]).query(polygons[:len(soil)], predicate="intersects")
    b += len(soil)
    cells = sh.intersection(polygons[a], polygons[b])
    mask = (sh.area(cells) > 1e-7) & sh.intersects(cells, rectangle)
    pairs = sorted(zip(a[mask], b[mask], strict=True))
    if not pairs:
        raise ValueError("Missing Jiaosan soil/walk contacts")
    # The same constrained solver as the main lawn bake. Preserve the
    # 2 mm lawn and 0.5 mm fan lattices in their local coordinates.
    origin, scale = np.array(frame[1:4]) * 2000, round(frame[4] * 2000)
    limits = []
    for coord, cut in fit(tape, pairs):
        if base is not None:
            # The fan fills the slit between two coarse lawn triangles.
            # Weld its end copies to their new heights before checking it.
            _, ox, oy, oz, q = base["frame"]
            for u, v, w, h in base["limits"]:
                xyz = np.rint((np.array([ox, oy, oz]) + np.array([u, v, w]) * q) * 2000)
                if np.max(np.abs(xyz - coord)) <= 2:
                    cut = coord[1] - round((oy + h * q) * 2000)
                    break
        # Keep the far end of the street triangle at the next bike bay
        # fixed. The rounded curb limits must suffice on their own.
        if cut <= 0 or coord[0] > -677 * 2000:
            continue
        if np.any((coord - origin) % scale) or cut > 800:
            raise ValueError("North entrance source has changed")
        x, y, z = map(int, (coord - origin) // scale)
        limits.append([x, y, z, y - int(np.ceil(cut / scale))])
    # Check the entire intersection, including triangle edges and tips,
    # after rounding. No grass can be raised and no deck is moved.
    after = p.copy()
    local = np.rint((soil * 2000 - origin) / scale).astype(int)
    for x, y, z, top in limits:
        after[:len(soil), :, 1][(local == [x, y, z]).all(axis=2)] = frame[2] + top * frame[4]
    updated = planes(after)
    xz, which = sh.get_coordinates(cells[mask], return_index=True)
    points = np.c_[xz, np.ones(len(xz))]
    def peak(eq):
        return float((points * (eq[a[mask][which]] - eq[b[mask][which]])).sum(axis=1).max())
    if peak(updated) > -CLEARANCE + .0005 or not limits:
        raise ValueError("Incomplete walk coverage or already bedded capture")
    print(len(pairs), "contacts,", len(limits), "vertices, max turf minus walk (m):",
          round(peak(tape.equations), 6), "->", round(peak(updated), 6))
    return dict(page=source[0], chunk=source[1], fragment=source[3], frame=frame, limits=sorted(limits))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scene", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    packet = bake(args.scene)
    packet["fan"] = bake(args.scene, FAN, packet)
    with args.out.open("x", encoding="utf-8") as f:
        json.dump(packet, f, separators=(",", ":"))
        f.write("\n")
