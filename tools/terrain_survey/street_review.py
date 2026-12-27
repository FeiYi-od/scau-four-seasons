# SPDX-License-Identifier: GPL-3.0-only
"""Audit the *mounted* Huashan 12/13 entrance, turn and lakeside carriageway.

The old ramp no longer exists. Use the client frontage buffers, indexed GLBs
and active contacts, never the old Course or the terrain compiler's receipt.
"""

import hashlib
import json
import subprocess
from math import cos, sin
from pathlib import Path

import numpy as np
import shapely as sh
from grade_surface import Grade
from review_plantings import inside_box, overlap, planes, soil_scene
from review_relief import metrics, read_grade, tree_support
from street_fixtures import bind, boxes, poles
from survey import read

LOW, HIGH = np.array([[-1135.0, -5.3, -409.0], [-1082.0, 4.0, -355.0]])
FORK = tuple(f"xiyuan-junction-{i}" for i in (0, 1, 2, "pad"))
QUAY, COURT = "huashan-quay-deck", "hsreal-1113-west-floor"
PINS = {
    "huashan.lowsteps": (COURT, 0.0),
    "huashan.westgarden": (FORK[1], 0.014),
    "huashan.shore": (QUAY, 0.0),
}


def active(folder):
    """Check actual captured pages. Survey-only tapes lack the three branches."""
    raw = np.memmap(folder / "active.bin", mode="r", dtype="<f4").reshape(-1, 3, 3)
    pos, t, lamps, pages = 0, {}, [], {}
    for page, count, kind, support in read(folder / "active.json"):
        group = raw[pos : pos + count].astype(float) if kind in (*FORK, QUAY, COURT, "hsreal-lamp") else None
        pos += count
        if group is None:
            continue
        if page in pages or not page.startswith("surface." + kind + ".") or not np.isfinite(group).all():
            raise ValueError("invalid western contact " + page)
        pages[page] = hashlib.sha256(raw[pos - count : pos].tobytes()).hexdigest()
        if kind == "hsreal-lamp":
            if support or count % 12:
                raise ValueError("unbound lamp shell")
            for j in range(0, count, 12):
                p = group[j : j + 12].reshape(-1, 3)
                lo, hi = p.min(0), p.max(0)
                # Native mast replacements can be scaled or rotated. Keep
                # the one-to-one 12-face test and measure the actual box.
                if len(np.unique(p, axis=0)) != 8 or np.any(hi - lo < [0.10, 4.0, 0.10]):
                    raise ValueError("changed post shell " + page)
                lamps.append((page, j, np.r_[lo, hi] * 100))
        elif not support:
            raise ValueError("inactive street " + page)
        else:
            t.setdefault(kind, []).append(group)
    if pos != len(raw) or COURT not in t:
        raise ValueError("incomplete western street capture")
    return {k: np.concatenate(v) for k, v in t.items()}, lamps, pages


def lighting(original, capture, volumes):
    # The 14/19 masts replace four legacy meshes. At 14 the *middle*
    # double-arm light is new, with its own separate street furniture.
    a, b = capture["hsfront14"], capture["hs19front"]
    if len(a) != 3 or len(b) != 2:
        raise ValueError("missing native cap")
    native = {("hsyard", 0): a[0], ("hsyard", 1): a[2], ("hsbank", 1): b[0], ("hsbank", 2): b[1]}
    parts = {k: np.array([p or [np.nan] * 3 for p in pts]) for k, pts in capture["lamps"].items()}
    # One source pole is split along the parcel boundary.
    parts["hsbend"] = np.concatenate((parts["hsanimal"][1080:], parts["hsbend"]))
    items = []
    for asset, j, orig, digest in original:
        group = parts[asset] if asset == "hsbend" else parts[asset][360 * j : 360 * (j + 1)]
        if (asset, j) in native or (asset, j) == ("hslane", 1):
            if not len(group) or not np.isnan(group).all():
                raise ValueError("duplicate street light")
            if asset == "hslane":
                # A132–134: the archived east copy has no visible head,
                # foot or collider at the shop. Do not invent a replacement.
                if np.linalg.norm(orig[::2] - [-1113.15, -327.45]) > 0.02:
                    raise ValueError("unexpected retired post")
                continue
            pos = np.asarray(native[asset, j])
        else:
            if not len(group) or not np.isfinite(group).all():
                raise ValueError(f"missing post {asset}/{j}")
            ring = group[group[:, 1] < group[:, 1].min() + 0.001]
            if len(ring) < 10:
                raise ValueError("incomplete post base")
            pos = (ring.min(0) + ring.max(0)) * 0.5
        items.append((asset, j, pos, digest))
    return {**bind(items, volumes)[1], "native": len(native), "retired": len(original) - len(items)}


def world(us, vs):
    # hs1113/west.py: surveyed brick-court datum. Only the offset from the
    # original parcel has .935 scale, not tile pitch or the flight run.
    c, s = cos(0.003), sin(0.003)
    u, v = np.meshgrid(np.asarray(us) + 24 * 0.935, np.asarray(vs) + 8 * 0.935)
    return np.column_stack(
        ((-1106 + u * c - v * s).ravel(), np.zeros(u.size), (-377.1 - u * s - v * c).ravel())
    )


def court_points():
    # Clear lanes between raised planters, mast pots and the low coping.
    # Each flight has eight 150 mm risers and seven horizontal treads.
    # The two side strips share the controller's continuous supporting plane.
    flights = (-5.39, -1.75)
    return {
        "north": world(np.arange(-24.88, -9.78, 0.12), np.arange(2.55, 4.32, 0.14)),
        "south": world(np.arange(-17.0, -9.78, 0.12), np.arange(-5.21, -3.09, 0.14)),
        "square": world(np.arange(-9.64, -5.41, 0.12), np.arange(-4.51, 4.87, 0.14)),
        "ramp": world([u + (i + 0.5) * 0.10 for u in flights for i in range(21)], [-4.34, -4.09, 4.23, 4.44]),
        "treads": world([u + (i + 0.5) * 0.30 for u in flights for i in range(7)], np.arange(-3.57, 4.0, 0.21)),
        "landing": world(np.arange(-3.26, -1.79, 0.13), np.arange(-4.36, 4.68, 0.17)),
    }


def top(faces, at):
    return at[:, 1] - tree_support(faces, at, upper=True)[0]


def points(faces):
    """Centre and asymmetric inset on every active triangle in the window."""
    p = np.concatenate((faces.mean(1), 0.65 * faces[:, 0] + 0.17 * faces[:, 1] + 0.18 * faces[:, 2]))
    return p[((p >= LOW) & (p <= HIGH)).all(1)]


def carriageway(lane, deck):
    # A single old street triangle can span both the edge and its subgrade.
    # Clip in XZ to the actual supporting ribbons, then restore the original
    # GLB plane on each piece. Do not include the higher kerb or sloping soil.
    mask = sh.union_all(sh.polygons(deck[:, :, ::2]))
    cut = sh.intersection(sh.polygons(lane[:, :, ::2]), mask)
    triangles, idx = sh.get_parts(sh.constrained_delaunay_triangles(cut), return_index=True)
    keep = sh.area(triangles) > 1.0e-9
    if not np.any(keep):
        raise ValueError("no live lakeside roadway")
    xz = sh.get_coordinates(triangles[keep]).reshape(-1, 4, 2)[:, :3]
    f = planes(lane)[idx[keep]]
    y = (xz * f[:, None, :2]).sum(2) + f[:, None, 2]
    return np.stack((xz[:, :, 0], y, xz[:, :, 1]), axis=2)


def stats(rows):
    p = np.concatenate(rows)
    diff = p[:, 3] - p[:, 1]
    report = metrics(diff)
    if len(p):
        worst = p[np.argmax(np.abs(diff))]
        report["worst"] = [round(float(x), 5) if np.isfinite(x) else None for x in worst[:3]]
        report["visibleM"] = round(float(worst[3]), 5) if np.isfinite(worst[3]) else None
    return report


def scene(folder, raw, active_faces, quay, probes, mounted):
    meshes = {k: np.asarray(v).reshape(-1, 3, 3) for k, v in raw.items()}
    meshes = {k: f[inside_box(f, LOW, HIGH)] for k, f in meshes.items()}
    soil, source = soil_scene(folder, LOW, HIGH)
    lane = meshes["lane"]
    court = meshes["court"]
    if not len(court) or not len(lane) or not len(soil):
        raise ValueError("missing street geometry")
    edge = carriageway(lane, quay)
    floor = active_faces[COURT]
    rows = {}
    for name, p in court_points().items():
        rows[name] = np.c_[p[:, 0], top(floor, p), p[:, 2], top(court, p)]
    if mounted:
        for name in FORK:
            p = probes[name]
            visible = meshes["fork"] if name != FORK[-1] else np.concatenate([meshes["pad"], meshes["garden"]])
            rows[name] = np.c_[p, top(visible, p)]
        p = probes[QUAY]
        rows[QUAY] = np.c_[p, top(np.concatenate((lane, meshes["quay"])), p)]
    else:
        # These XZ points were not yet supported by the native slabs.
        # Compare the pre-fit grid and its actual old GLB, retaining misses.
        meta, grid, _ = read_grade(folder)
        bed = Grade(folder, meta["frame"], grid)
        for name, p in probes.items():
            rows[name] = np.c_[p[:, 0], bed(p), p[:, 2], top(lane, p)]
    footway = {k: stats([v]) for k, v in rows.items()}
    footway["road"] = stats([rows[k] for k in (*FORK, QUAY)])
    footway["pavedSurface"] = stats(list(rows.values()))
    tests = {"quaySoil": overlap(edge, soil, LOW, HIGH, source)}
    if mounted:
        fork = meshes["fork"]
        tests.update(
            roadSoil=overlap(fork, soil, LOW, HIGH, source),
            roadBank=overlap(fork, meshes["bank"], LOW, HIGH),
            quayEdge=overlap(meshes["quay"], soil, LOW, HIGH, source),
            padSoil=overlap(meshes["pad"], soil, LOW, HIGH, source),
        )
    result = {"footway": footway, "intersections": tests}
    if mounted:
        # This is deliberately outside the tested road ribbons. Keep a
        # separate survey-to-render witness on the No. 12 verge so a
        # future repair can be verified without moving a street probe.
        spot = np.array([[-1088.62, 0.0, -365.30]])
        frame, grid, _ = read_grade(folder)

        def visible(f):
            h = top(f, spot)[0]
            return float(h) if np.isfinite(h) else None

        result["shoulder"] = {
            "xz": spot[0, ::2].tolist(),
            "groundM": float(Grade(folder, frame["frame"], grid)(spot)[0]),
            "streetM": visible(lane),
            "turfM": visible(soil),
            "quay": bool(np.isfinite(top(quay, spot)[0])),
        }
    return result


def review(engine, base, client):
    atlas = read(engine / "content/campus/atlas.json")
    old, new = [read(p / "capture.json") for p in (base, client)]
    if (
        any(old[k] != new[k] for k in ("source", "geometry", "contact", "frame"))
        or new["layers"] != atlas["layers"]
        or old["layers"] != new["layers"][:-1]
        or new["layers"][-1]["path"] != "campus/relief.bin.gz"
    ):
        raise ValueError("street comparison needs the same registered campus before and after relief")
    target, volumes, pages = active(client)
    origin, _, _ = active(base)
    if any(k in origin or k not in target for k in (*FORK, QUAY)):
        raise ValueError("expected the pre-West control and the mounted West client")
    # huashanQuay.quayContacts emits 15 pairs per section. The first
    # seven cover the road, then one raised kerb and seven bank strips.
    quay = target[QUAY].reshape(-1, 15, 2, 3, 3)[:, :7].reshape(-1, 3, 3)
    probes = {k: points(target[k]) for k in FORK}
    probes[QUAY] = points(quay)
    lamps = poles(engine, atlas)
    # Resolve both tsx and all ESM imports from the staged engine, even
    # when this tool is run from another tree or a clean scratch folder.
    cmd = [
        "node",
        "--import",
        "tsx",
        "--input-type=module",
        "-",
        new["authoringWorld"],
        *sorted({k for k, *_ in lamps}),
    ]
    capture = json.loads(
        subprocess.run(
            cmd,
            cwd=engine,
            input=Path(__file__).with_name("street_visual.mjs").read_bytes(),
            stdout=subprocess.PIPE,
            check=True,
        ).stdout
    )
    if pages != capture["pages"]:
        raise ValueError("active street faces differ from the mounted client")
    before = scene(base, capture["before"], origin, quay, probes, False)
    after = scene(client, capture["after"], target, quay, probes, True)
    before["lighting"] = bind(lamps, boxes(base))[1]
    after["lighting"] = lighting(lamps, capture, volumes)
    for name, (kind, _) in PINS.items():
        row = capture["anchors"][name]
        h = top(target[kind], np.array([row["p"]]))[0]
        if not np.isfinite(h):
            raise ValueError("unbound street arrival " + name)
        row["activeY"] = float(h)
    after["anchors"] = capture["anchors"]
    return {"world": capture["world"], "verifiedPages": len(pages), "before": before, "after": after}


def require_clear(report):
    if not report["verifiedPages"]:
        raise ValueError("empty street capture")
    now = report["after"]
    for name in ("roadSoil", "roadBank", "padSoil", "quaySoil", "quayEdge"):
        test = now["intersections"][name]
        if test["status"] != "checked" or test["aboveM2"] or not test["highestM"] < 0:
            raise ValueError(f"street conflict {name}: {test}")
    for name in (*FORK, QUAY, *court_points(), "road", "pavedSurface"):
        q = now["footway"][name]
        if not q["samples"] or q["missing"] or q["over8cm"]:
            raise ValueError(f"visible and supported heights disagree at {name}: {q}")
    for name, (key, offset) in PINS.items():
        a = now["anchors"][name]
        if (
            not a["id"].startswith("surface." + key + ".")
            or not abs(a["y"] + offset - a["p"][1]) < 0.001
            or not abs(a["activeY"] - a["y"]) < 0.001
        ):
            raise ValueError(f"street arrival {name}: {a}")
    lamps = now["lighting"]
    if not lamps["posts"] or lamps["moved"] or not lamps["maxGapM"] <= 0.012 or lamps["retired"] != 1:
        raise ValueError(f"unmatched lamp base: {lamps}")
