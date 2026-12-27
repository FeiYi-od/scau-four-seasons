# SPDX-License-Identifier: GPL-3.0-only
"""Classify exposed turf by the actual contact, then propose local survey rays.

Inputs are the final --authoring --courses capture, fixed model inventory,
overlap_delta.py --lawn report and lawn_contacts.ts stand survey. No asset
is written. All classifications refer to the named capture only. Ground at a
single witness never grants permission to move a whole triangle.

Example from engine/ using new paths in the current task directory:
  node --import tsx scripts/inspection/sitefit/lawn_contacts.ts OVERLAP SUPPORT
  python3 -B ../tools/terrain_survey/lawn_contacts.py OVERLAP SCENE FIXED SUPPORT REPORT PLAN
  node --import tsx scripts/inspection/sitefit/lawn_contacts.ts OVERLAP CROSSINGS PLAN
  python3 -B ../tools/terrain_survey/lawn_trials.py REPORT PLAN CROSSINGS SCENE FIXED \\
      UNSEALED_SCENE PREPROFILE REVIEW PROPOSALS
PREPROFILE is the assembly input after verge retention, before paving profiles.
It carries geometry, edits, courses, report and the installed relief SHA256
(sourceLayer). REVIEW is a diagnostic. PROPOSALS contains an appendable list
for paving_profiles.json, subject to a complete rebuild and visual review.
"""
import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import shapely as sh
from claims import reservations
from paving_profiles import addresses
from survey import ROOT, read

ENGINE = ROOT / "engine"
# sitefit and the CAD survey both have an unrelated section.py. Restore
# the caller's copy before importing additional terrain tools.
_section = sys.modules.pop("section", None)
sys.path.insert(0, str(ENGINE / "scripts/inspection/sitefit"))
try:
    from overlap import Ground, Tape, clusters, pieces
    from overlap_delta import fragments, lawn_view
    from overlap_faces import planes
    from overlap_lawn import visible  # load the deferred clipping reader here
    from retreat import visibility
finally:
    sys.path.pop(0)
    sys.modules.pop("section", None)
    if _section is not None:
        sys.modules["section"] = _section

ROLES = {"residential", "service", "living_street", "footway", "path"}
SURFACES = {0x797B7705, 0x72757505, 0x74777505, 0x77777305, 0xB5AD9900, 0xAA947A00, 0xCFBFAC00}
TREE_MARGIN = 1.25


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path, data):
    with path.open("x", encoding="utf8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        f.write("\n")


def validate_samples(rows, samples, source, world, plan=None):
    if (samples["source"] != source or samples["world"] != world or samples.get("plan") != plan
            or len(samples["rows"]) != len(rows)):
        raise ValueError("contact report belongs to another assembly or sample plan")
    for i, (row, s) in enumerate(zip(rows, samples["rows"], strict=True), 1):
        if s["id"] != i or s["point"] != row["point"]:
            raise ValueError("misordered contact report")
        if s["reason"] == "ground":
            hits = s["hits"]
            if (len(hits) != 3 or s["levels"] or s["road"].get("water")
                    or not s["road"].get("id", "").startswith("surface.ground.")
                    or any(not h or not h["clear"] or h.get("water")
                           or not h["id"].startswith("surface.ground.")
                           or not abs(h["y"] - s["bed"]) <= .006 for h in hits)
                    or not abs(s["road"]["y"] - hits[0]["y"]) <= .01):
                raise ValueError("unconfirmed support")
    return samples["rows"]


def regroup(pieces, tape, sites):
    """Join by the exact published witness, never a loose nearest centroid."""
    if not pieces:
        if sites:
            raise ValueError("missing exposed polygons")
        return [], [], [], {}
    u, v, cells = (np.concatenate(col) for col in zip(*pieces, strict=True))
    area = sh.area(cells)
    points = sh.get_coordinates(sh.point_on_surface(cells))
    eq = tape.equations[v]
    floor = (points * eq[:, :2]).sum(1) + eq[:, 2]
    index = {tuple(x["point"]): j for j, x in enumerate(sites)}
    if len(index) != len(sites):
        raise ValueError("ambiguous exposure witness")
    groups = {}
    for ix in clusters(cells, floor):
        k = ix[np.argmax(area[ix])]
        x, z = points[k]
        key = tuple(round(float(q), 6) for q in (x, floor[k], z))
        if key not in index:
            continue
        j = index[key]
        if j in groups or len(ix) != sites[j]["pairs"]:
            raise ValueError("ambiguous exposed polygons")
        groups[j] = ix
    if len(groups) != len(sites):
        raise ValueError("missing visible lawn cluster")
    return tape.indices[u], tape.indices[v], cells, groups


def visible_groups(folder, fixed, expected):
    t = Tape(folder)
    g = Ground(t)
    totals = Counter()
    soil = [run for key, u, v, cells in pieces(t, g, totals) if key == "soil-above"
            for run in fragments(u, v, cells)]
    report, parts = lawn_view(t, g, soil, .0025, (ENGINE, fixed))
    if report != expected:
        raise ValueError("capture does not reproduce the signed after report")
    return t, g, regroup(parts, t, report["sites"])


def orientation(line, xz):
    along = line.project(sh.Point(xz))
    left, right = [np.asarray(line.interpolate(np.clip(along + t, 0, line.length)).coords[0])
                   for t in (-.5, .5)]
    tangent = right - left
    length = np.linalg.norm(tangent)
    if length < .45:
        return None
    tangent /= length
    normal = np.array([-tangent[1], tangent[0]])
    centre = np.asarray(line.interpolate(along).coords[0])
    return tangent, normal, centre


def survey_points(line, region, xz, bed, width):
    """Track both approaches and the side of the road actually occupied.

    In addition, sample every affected parent at its centre and each corner.
    A raised or blocked transverse sample defers the entire candidate.
    """
    axes = orientation(line, xz)
    if axes is None:
        return []
    along, across, centre = axes
    reach = (sh.get_coordinates(region) - xz) @ along
    t0, t1 = np.floor(reach.min() * 2) / 2 - 1, np.ceil(reach.max() * 2) / 2 + 1
    if t1 - t0 > 30:
        return []
    line_samples = [("approach", xz + d * along) for d in np.arange(t0, t1 + .01, .5)]
    span = np.arange(0., width * .5 + 1.25, .5)
    cross = [("transverse", centre + d * across) for d in np.r_[-span[:0:-1], span]]
    parents = np.unique(np.vstack([sh.get_coordinates(region),
                                   sh.get_coordinates(sh.centroid(region))]), axis=0)
    rows = line_samples + cross + [("parent", p) for p in parents]
    grade = bed(np.asarray([p for _, p in rows]))
    return [dict(role=role, point=[float(p[0]), float(y), float(p[1])], gap=0, area=0)
            for (role, p), y in zip(rows, grade, strict=True)]


def screen(site, contact, native, uniform, materials, distance, claimed, high):
    """Conservative trial eligibility. A refusal is a review label, not a defect."""
    if site["scope"] != "campus":
        return "outside"
    if contact["reason"] != "ground":
        return contact["reason"]
    if site.get("way", {}).get("type") not in ROLES:
        return "no-road-or-stairs"
    if site["edge"]:
        return "edge"
    if claimed:
        return "reserved"
    if not native:
        return "derived"
    if not uniform or not set(materials) <= SURFACES:
        return "material"
    if distance < TREE_MARGIN:
        return "tree"
    if high > .04:
        return "raised"
    return "candidate"


def summarize(rows, key):
    stats = {}
    for row in rows:
        group = stats.setdefault(row[key], {"count": 0, "area": 0})
        group["count"] += 1
        group["area"] = round(group["area"] + row["area"], 8)
    return stats


def classify(tape, ground, runs, after, contacts, source):
    u, v, cells, groups = runs
    raw = tape.v
    order = np.memmap(tape.folder / "ordinals.u32", mode="r", dtype="<u4")
    ink = np.memmap(tape.folder / "corners.bin", mode="r", dtype=">u4").reshape(-1, 3)
    frames = read(tape.folder / "fragment-frames.json")["frames"]
    if len(raw) != len(order) or len(ink) != len(raw) or any(len(f) != 7 for f in frames):
        raise ValueError("use the final --courses capture")
    near, far = visibility(tape.rows, order, read(tape.folder / "masks.json"))
    trees = np.vstack([np.fromfile(tape.folder / name, "<f4").reshape(-1, 6)
                       for name in ("forest.f32", "plantings.f32")])
    if len(trees) != tape.meta["treeCount"] or not np.isfinite(trees).all():
        raise ValueError("incomplete planting inventory")
    trunks = sh.STRtree(sh.points(trees[:, 0:3:2]))
    reserved = reservations()
    protected = {p for r in reserved for p in r["pages"]}
    zones = sh.STRtree([sh.box(*r["bounds"]) for r in reserved])
    prior = set(addresses())
    ways = {r[0]: line for r, line in zip(ground.roads, ground.lines, strict=True)}
    result, plan = [], []
    for j, (site, contact) in enumerate(zip(after["sites"], contacts, strict=True)):
        ix = groups[j]
        ids = np.unique(v[ix])
        owners = [tape.rows[k] for k in tape.ends.searchsorted(ids, side="right")]
        keys = [(r[0], r[1], int(raw["face"][i])) for i, r in zip(ids, owners, strict=True)]
        points = np.rint(raw["p"][ids].astype(float) * 2000) / 2000
        shape = sh.polygons(points[:, :, ::2])
        dist = float(sh.distance(shape, trunks.geometries[trunks.nearest(shape)]).min()) if len(trees) else 1e30
        native = (len(set(keys)) == len(ids) and all(r[2] in (0, 1) for r in owners)
                  and np.array_equal(order[ids], raw["face"][ids])
                  and not any(frames[k][6] for k in tape.ends.searchsorted(ids, side="right")))
        claimed = any(key in prior or key[0] in protected for key in keys) or zones.query(
            shape, predicate="intersects").shape[1] > 0
        uniform = bool(np.all(ink[ids] == ink[ids, :1]))
        materials = np.unique(ink[ids]).tolist()
        # These values describe all polygon corners, not a bound inside
        # a piece that spans a kink in the support grid. The trial checks
        # full intersections separately before suggesting a catalogue row.
        xz, parent = sh.get_coordinates(cells[ix], return_index=True)
        grade = ground.height(xz)
        corner_deltas = []
        for idx in (v, u):
            eq = planes(raw["p"][idx[ix]].astype(float))[parent]
            diff = (eq[:, :2] * xz).sum(1) + eq[:, 2] - grade
            corner_deltas.append([round(float(diff.min()), 6), round(float(diff.max()), 6)])
        tag = screen(site, contact, native, uniform, materials, dist, claimed, corner_deltas[0][1])
        if tag == "candidate" and not (near[ids].all() and near[u[ix]].all() and far[ids].all()):
            tag = "lod-transition"
        if tag == "candidate":
            way = site["way"]
            marks = survey_points(ways[way["id"]], shape, np.asarray(site["point"][::2]),
                                  ground.height, way["width"])
            if not marks:
                tag = "alignment"
            plan.extend(dict(mark, rank=j + 1) for mark in marks)
        result.append(dict(rank=j + 1, point=site["point"], area=site["area"], box=site["box"],
                           way=site.get("way"), support=contact["reason"], category=tag,
                           bands=sorted({r[2] for r in owners}), hard=keys,
                           distant=bool(far[ids].all()), grassCount=len(np.unique(u[ix])), tree=round(dist, 4),
                           materials=[f"{x:08x}" for x in materials], corners=corner_deltas))
    return (dict(world=after["world"], source=source, fixedSHA256=after["fixedSHA256"],
                 categories=summarize(result, "category"), sites=result),
            dict(world=after["world"], source=source, samples=plan))


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("overlap", "capture", "fixed", "support", "report", "plan"):
        cli.add_argument(key, type=Path)
    args = cli.parse_args()
    source = digest(args.overlap)
    after = read(args.overlap)["visibleLawn"]["after"]
    contacts = validate_samples(after["sites"], read(args.support), source, after["world"])
    t, g, runs = visible_groups(args.capture, args.fixed, after)
    report, plan = classify(t, g, runs, after, contacts, source)
    save(args.plan, plan)
    report.update(plan=digest(args.plan), supportSHA256=digest(args.support))
    save(args.report, report)
    print(report["categories"], len(plan["samples"]), "support rays")


if __name__ == "__main__":
    main()
