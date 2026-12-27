# SPDX-License-Identifier: GPL-3.0-only
"""Recover the exposed Xiyuan stone beside the two Huashan road meshes.

The 92 mm bed is appropriate *under* a replacement road. The northern
canteen walk and its signed 45 m stone return sit outside both road
meshes. Solve only the exposed, surviving cut corners of the same
continuous course. Never change the original district data or collision.
"""

from collections import defaultdict
import gzip
import json

import numpy as np
import shapely as sh

from grade_surface import Grade
from shore_road import road_primitive
from survey import ROOT, read, sha


MAIN, FINE = "eae1f3c59df19bc3", "0312c16fe8b1f6b9"
ADDRESS = (MAIN, 15, 5238, 23)
INDEX = ROOT / "engine/src/content/xiyuanGrade.json"
# Original stone ribbon on the two complementary material bands, including
# the existing narrow return and the two terminal faces on the lake sheet.
STONE = (
    (MAIN, 15, 5238, range(24)),
    (FINE, 16, 1561, range(3)),
    (FINE, 22, 2625, range(8)),
    (MAIN, 19, 12713, (325, 326)),
)
SITES = {"hsnorth": "huashan-north", "hsbank": "huashan-bank"}


def owners(site):
    """Read the signed installation deltas and both real road footprints."""
    engine = ROOT / "engine"
    atlas = read(engine / "content/campus/atlas.json")
    layer, = [row for row in atlas["layers"] if row["path"] == "campus/hsreal.bin.gz"]
    path = engine / "public" / layer["path"]
    if sha(path) != layer["sha256"]:
        raise ValueError("different Huashan host")
    packet = gzip.decompress(path.read_bytes())
    host = json.loads(packet[4:4+int.from_bytes(packet[:4], "little")])
    if host["geometry"] != site.meta["geometry"]:
        raise ValueError("different Xiyuan base WSP")
    cuts, covers = defaultdict(dict), []
    for asset, source in SITES.items():
        placement, = [v for v in host["placements"] if v["site"] == source and v["asset"] == asset]
        for row in placement["render"]:
            key = row["page"], row["chunk"]
            if key not in site.index:
                continue
            for k, before, after in row["lower"]:
                if k in cuts[key]:
                    raise ValueError("overlapping Xiyuan street cuts")
                cuts[key][k] = (before, after)
        part = road_primitive(engine, atlas, dict(asset=asset, sha256=placement["sha256"], part=asset+"-road_mesh-0"))
        tri = part.local[part.index]
        normal = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
        top = abs(normal[:, 1]) > .1*np.linalg.norm(normal, axis=1)
        covers.append(sh.union_all(sh.polygons(tri[top, :, ::2])))
    return cuts, sh.union_all(covers)


def derive(site, contour):
    """Measure the whole paired corner ring in 0.5 mm world coordinates."""
    cuts, cover = owners(site)
    knots = {tuple(p) for p in contour[:, ::2]}
    strip = [sh.Polygon(contour[:, ::2] / 2000)]
    for page, part, first, faces in STONE:
        key = page, part
        for face in faces:
            i, j = site.face([page, part, first, face])
            if site.faces[j]["ink"].tolist() != [181, 173, 153, 0]:
                raise ValueError("changed Xiyuan walk paint")
            tri = np.rint(site.faces[j]["p"].astype(float)*2000).astype("i8")
            strip.append(sh.Polygon(tri[:, ::2] / 2000))
            for a, p in enumerate(tri):
                if 3*face+a in cuts[key]:
                    knots.add(tuple(p[::2]))
    # A road touching the walk would be an actual replacement. Even its
    # nearest measured edge is 349 mm away. Fail closed on any overlap.
    if len(knots) != 31 or sh.union_all(strip).distance(cover) < .34:
        raise ValueError("different or covered Xiyuan course")
    f = site.meta["frame"]
    grade = Grade(site.capture, f, site.grid.reshape(f["rows"], f["cols"]))
    rows, points, seen = [], [], set()
    for key, table in sorted(cuts.items()):
        i = site.index[key]
        n, x, y, z, q, _, mask = site.frames[i]
        source = site.rows(i)
        ids = site.ids[source]
        first = site.blocks[i][3]
        take = []
        for c, (before, after) in sorted(table.items()):
            face, a = divmod(c, 3)
            at = np.searchsorted(ids, face)
            if at == len(ids) or ids[at] != face:
                continue
            j = int(source.start + at)
            p = np.rint(site.faces[j]["p"][a].astype(float)*2000).astype("i8")
            knot = tuple(p[::2])
            if knot not in knots or (*key, first, face) == ADDRESS:
                continue
            code = int.from_bytes(site.faces[j]["ink"].tobytes(), "big")
            if (mask or site.blocks[i][2] > 1 or site.faces[j]["face"] != face or face >= n or
                    code not in (0xB5AD9900, 0x797B7705) or q not in (.0005, .001, .002) or
                    not .050 < (before-after)*q < .10 or round((y+after*q)*2000) != p[1]):
                raise ValueError("different Xiyuan source corner")
            seen.add(knot)
            points.append(p / 2000)
            take.append(c)
        if take:
            rows.append([*key, first, n, round(2000*q), take])
    pts = np.array(points)
    if seen != knots or len(pts) != 158 or len(rows) != 9:
        raise ValueError("incomplete paired Xiyuan street cuts")
    gaps = (grade(pts)-pts[:, 1])*1000
    rise = int(round(np.median(gaps)))
    if rise != 92 or abs(gaps-rise).max() > 1.01:
        raise ValueError("Xiyuan road bed no longer matches contact")
    return {"riseMM": rise, "blocks": rows}


def grade_return(site, contour, old):
    """The signed border triangles share all retained cuts and uprights."""
    plan = derive(site, contour)
    if plan != read(INDEX):
        raise ValueError("different Xiyuan street grade")
    out = old.copy()
    out[:, :, 1] += plan["riseMM"]//2  # L0, 2 mm
    return out


def apply(spec, blocks, chunk, ids, ordinal, points, step, locked, shifts, dy):
    """Compose with, never replace, the native 0.5–2 mm edge welds."""
    page, part, first, face = ADDRESS
    record = next((r for r in spec.get("fans", ()) if r[:3] == [page, part, first]), None)
    patch = next((v for v in record[7] if v[0] == face), None) if record else None
    if not patch:
        return shifts, dy
    _, old, new = patch
    from admin_bed import panel
    stamp = panel([(face, [181, 173, 153, 0]*3, old, new)])[0]
    if stamp == 4084567726:  # unchanged, previously installed recessed course
        return shifts, dy
    plan = read(INDEX)
    expected, = [row[4] for row in read(INDEX.with_name("xiyuanBed.json")) if row[:2] == [page, part]]
    # Child zero's north tip is the original face's first corner. Both
    # the old recessed installation and the current grade are readable.
    if stamp != expected or len(new) != 17*9 or old[:3:2] != new[:3:2]:
        raise ValueError("unexpected Xiyuan return contour")
    rise = plan["riseMM"]*2
    if (new[1]-old[1])*4 != rise:
        raise ValueError("unverified Xiyuan return")
    slots = {tuple(b[:2]): i for i, b in enumerate(blocks)}
    raised = []
    for page, part, first, size, quantum, corners in plan["blocks"]:
        k = slots[page, part]
        a, b = chunk.searchsorted([k, k+1])
        members = ordinal[ids[a:b]]
        parents, side = divmod(np.array(corners), 3)
        rows = a + members.searchsorted(parents)
        if (blocks[k][3:5] != [first, size] or np.any(rows >= b) or
                np.any(ordinal[ids[rows]] != parents) or np.any(locked[rows]) or np.any(step[rows] != quantum)):
            raise ValueError("claimed or missing Xiyuan grade")
        raised.extend(rows*3+side)
    corners = np.array(raised)
    points.reshape(-1, 3)[corners, 1] += rise
    increase = rise // step[corners//3]
    # Preserve existing shifts for the same corners in the same command.
    pos = shifts.searchsorted(corners)
    common = np.isin(corners, shifts)
    dy[pos[common]] += increase[common]
    return np.r_[shifts, corners[~common]], np.r_[dy, increase[~common]]
