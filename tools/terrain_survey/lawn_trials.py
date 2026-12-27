# SPDX-License-Identifier: GPL-3.0-only
"""Review-only paving profile proposals. Never writes a terrain layer.

Run after lawn_contacts.py and the second physical survey. The supplied
pre-profile table must reproduce the installed rim receipt, unmodified.
Openings, models, different floors and unequal distant courses require
their own review. Output only the approved subset of the candidates.
"""
import argparse
import tempfile
from collections import Counter, defaultdict
from copy import deepcopy
from hashlib import sha256
from pathlib import Path

import numpy as np
import paving_profiles as profiles
import shapely as sh
from game_relief import packed
from lawn_contacts import ENGINE, Ground, digest, read, save, validate_samples
from rim_bounds import rim_bounds
from rim_geometry import SCALE, Unbound
from overlap_faces import planes, samples
from retreat import Cover, triangles_under
from void_faces import BATCH, Mesh

GAP = .006
MAX_GRADE = .010
MAX_RISE = .05


def panels(tape):
    tops, donors, sides = [], [], []
    for i, k in enumerate(tape.chunk):
        x, y, z, step = tape.frames[k][1:5]
        local = np.asarray(tape.patches[k][i], dtype="i8").reshape(-1, 3, 3)
        sign = profiles.normal(local[:, :, ::2])
        p = np.rint((local * step + [x, y, z]) * SCALE).astype("i8")
        feet = p[sign > 0]
        a = sh.Polygon(tape.p[i][:, ::2])
        b = sh.polygons(feet[:, :, ::2])
        if (np.any(sign < 0) or sh.area(b).sum() != a.area or not sh.union_all(b).equals(a)):
            raise Unbound("changed footprint")
        tops.extend(feet)
        donors.extend([i] * len(feet))
        sides.extend(p[sign == 0])
    return np.asarray(tops), np.asarray(donors), np.asarray(sides, dtype="i8").reshape(-1, 3, 3)


def strips(triangles):
    """Resolve vertical faces in their own exact planes, not the XZ bounds."""
    walls = defaultdict(list)
    for tri in triangles:
        xz = sorted(set(map(tuple, tri[:, ::2])))
        if len(xz) < 2:
            continue
        line = profiles.sight(np.array(xz[0]), np.array(xz[-1]))
        axis = 0 if abs(line[0]) >= abs(line[1]) else 2
        polygon = sh.Polygon(tri[:, [axis, 1]])
        if polygon.area:
            walls[line].append(polygon)
    return walls


def check_seams(original, deck, owner, side, walls):
    old, add = strips(walls), strips(side)
    rings = defaultdict(list)
    for i, source in enumerate(original):
        tops = deck[owner == i].reshape(-1, 3)
        for a, b in zip(source, source[[1, 2, 0]], strict=True):
            if tuple(a[::2]) > tuple(b[::2]):
                a, b = b, a
            x, z = (b - a)[::2]
            t = tops - a
            d = t[:, 0] * x + t[:, 2] * z
            on = (d >= 0) & (d <= x * x + z * z) & (t[:, 0] * z == t[:, 2] * x)
            chain = np.unique(tops[on], axis=0)
            chain = chain[np.argsort((chain[:, 0] - a[0]) * x + (chain[:, 2] - a[2]) * z)]
            if (len(chain) < 2 or not np.array_equal(chain[[0, -1], ::2], [a[::2], b[::2]])
                    or len(set(map(tuple, chain[:, ::2]))) != len(chain)):
                raise Unbound("unbound top")
            rings[profiles.station(a, b)].append((a, b, chain))
    for uses in rings.values():
        a, b, chain = uses[0]
        if len(uses) > 1:
            if len(uses) != 2 or not np.array_equal(chain, uses[1][-1]):
                raise Unbound("unpaired shared top")
            continue
        line = profiles.sight(a[::2], b[::2])
        axis = 0 if abs(line[0]) >= abs(line[1]) else 2
        shape = sh.make_valid(sh.Polygon(np.vstack((a, b, chain[::-1]))[:, [axis, 1]]))
        if shape.difference(sh.union_all(old[line] + add[line])).area > 1e-6:
            raise Unbound("missing vertical return")
    for line, group in add.items():
        joined = sh.union_all(group)
        if (sum(t.area for t in group) - joined.area > 1e-6
                or joined.intersection(sh.union_all(old[line])).area > 1e-6):
            raise Unbound("overlapping vertical returns")
    return len(rings)


def intersections(top, other):
    """An affine difference attains both extrema on the common polygon's corners."""
    a = sh.polygons(top[:, :, ::2])
    b = sh.polygons(other[:, :, ::2])
    i, j = sh.STRtree(b).query(a, predicate="intersects")
    cut = sh.intersection(a[i], b[j])
    ok = sh.area(cut) > 1e-10
    return i[ok], j[ok], cut[ok]


def limits(top, other):
    i, j, cut = intersections(top, other)
    if not len(i):
        raise Unbound("no common support")
    lo, hi = samples(cut, planes(top[i]) - planes(other[j]))
    return float(lo.min()), float(hi.max())


def contact_limits(top, ground):
    bed = np.concatenate(list(triangles_under(ground, sh.polygons(top[:, :, ::2]))))
    lo, hi = limits(top, bed)
    if max(abs(lo), abs(hi)) > MAX_GRADE + 1e-8:
        raise Unbound("over grade tolerance")
    return lo, hi


def terrain(top, prior, other, ink):
    i, j, cut = intersections(top, other)
    if not len(i):
        raise Unbound("no supporting lawn")
    low, high = samples(cut, planes(top[i]) - planes(other[j]))
    old, _ = samples(cut, planes(prior[i]) - planes(other[j]))
    grass = ink[j] == 0x99B76104
    if not grass.any() or low[grass].min() < GAP - 1e-8:
        raise Unbound("unresolved grass or insufficient clearance")
    # A street marking, slab or kerb must remain on its original side of
    # the deck. A jump past a thin horizontal sign is a failure too.
    if np.any(~grass & (old < GAP) & (high > -GAP)):
        raise Unbound("crosses another surface")
    if np.any(ink[j] == 0xE2DFA900):
        raise Unbound("stripe")
    return dict(clearance=float(low[grass].min()), grassFaces=int(len(np.unique(j[grass]))),
                adjacent=sorted({f"{int(v):08x}" for v in ink[j[~grass]]}))


def neighbours(mesh, boxes):
    """Index nearby triangles once, including vertical returns and non-ground art."""
    tree = sh.STRtree(boxes)
    found = [[] for _ in boxes]
    for at in range(0, len(mesh.v), BATCH):
        xyz = mesh.v["p"][at:at + BATCH, :, ::2]
        lo, hi = xyz.min(1), xyz.max(1)
        starts = np.arange(0, len(xyz), 64)
        hit, _ = tree.query(sh.box(*np.hstack((np.minimum.reduceat(lo, starts),
                                               np.maximum.reduceat(hi, starts))).T))
        ids = (starts[np.unique(hit), None] + np.arange(64)).ravel()
        ids = ids[ids < len(xyz)]
        i, k = tree.query(sh.box(*np.hstack([lo[ids], hi[ids]]).T))
        for b in np.unique(k):
            found[b].extend((at + ids[i[k == b]]).tolist())
    return [np.asarray(x, dtype="i8") for x in found]


def propose(row, scene, unsealed, edits, grade):
    keys = sorted(map(tuple, row["hard"]))
    ids = np.arange(len(keys))
    tape = profiles.inventory(unsealed, keys)
    current = profiles.inventory(scene, keys)
    code = profiles.ledger(tape, ids)
    if code != profiles.ledger(current, ids):
        raise Unbound("parent differs after sealing")
    tape.seams = profiles.occupied(tape, edits)
    # Refit the complete selected triangles. Clamping to the visible
    # sliver would leave a nearly coplanar patch on the same shoulder.
    xz = tape.p[:, :, ::2].reshape(-1, 2)
    box = (np.r_[xz.min(0), xz.max(0)] / SCALE).tolist()
    profiles.patches(tape, ids, box)
    profiles.merge(edits, tape.commands())
    top, owner, side = panels(tape)
    deck = top / SCALE
    prior = tape.p[owner] / SCALE
    eq = planes(prior)
    rise = deck[:, :, 1] - ((deck[:, :, ::2] * eq[:, None, :2]).sum(2) + eq[:, None, 2])
    if rise.min() < -1e-8 or rise.max() > MAX_RISE + 1e-8:
        raise Unbound("excessive lift or dropped paving")
    support = contact_limits(deck, grade)
    blocks = defaultdict(list)
    for page, chunk, face in keys:
        blocks[page, chunk].append(face)
    proposal = dict(site="survey-" + row["way"]["id"].replace(".", "-"), box=box,
                    blocks=[[p, c, f] for (p, c), f in blocks.items()], sha256=code)
    proof = dict(rank=row["rank"], area=row["area"], proposal=proposal, grade=support,
                 rise=float(rise.max()), tops=len(deck), sides=len(side))
    return proof, tape, top, owner, side


def parent_tops(used, keys, ordinals, vertical):
    skip = np.array([key in used and key[2] == order for key, order in zip(keys, ordinals, strict=True)])
    if (np.any(vertical[skip]) or Counter(key for key, top in zip(keys, ~vertical, strict=True)
                                          if top and key in used) != Counter(used)
            or int(skip.sum()) != len(used)):
        raise Unbound("duplicate, derived or missing top")
    return skip


def audit(mesh, ids, trial):
    proof, tape, top, owner, side = trial
    used = {(page, k, face) for page, k, faces in proof["proposal"]["blocks"] for face in faces}
    old = np.rint(mesh.v["p"][ids].astype(float) * SCALE).astype("i8")
    keep = (old[:, :, 1].max(1) >= top[:, :, 1].min() - SCALE)
    keep &= (old[:, :, 1].min(1) <= top[:, :, 1].max() + SCALE)
    ids, old = ids[keep], old[keep]
    key = [(*mesh.rows[k][:2], int(face))
           for k, face in zip(mesh.ends.searchsorted(ids, side="right"), mesh.v["face"][ids], strict=True)]
    vertical = profiles.normal(old[:, :, ::2]) == 0
    # Native returns can carry the same parent as the top but have their own
    # draw ordinal. Keep every vertical facet in the seam verification.
    order = np.memmap(mesh.folder / "ordinals.u32", mode="r", dtype="<u4")
    skip = parent_tops(used, key, order[ids], vertical)
    proof["edges"] = check_seams(tape.p, top, owner, side, old[vertical])
    select = ~skip & ~vertical
    inks = mesh.v["ink"][ids[select]].copy().view(">u4").ravel()
    proof.update(terrain(top / SCALE, tape.p[owner] / SCALE, old[select] / SCALE, inks))


def isolated(trials, mesh, fixed):
    # Cross-check separately mounted models and authored apron geometry.
    if not trials:
        return set()
    top = np.concatenate([t[2] for t in trials]) / SCALE
    ranks = np.concatenate([np.full(len(t[2]), t[0]["rank"]) for t in trials])
    cover = Cover(sh.polygons(top[:, :, ::2]), planes(top), -MAX_RISE - GAP, GAP)
    cover.fronts(mesh)
    cover.models(mesh, read(fixed), ENGINE)
    return {int(ranks[k]) for k in cover.cuts}


def replay(pre, scene, additions):
    base = read(pre)
    rows = read(scene / "visible.json")
    frames = read(scene / "fragment-frames.json")
    old = read(profiles.CATALOGUE)
    receipt = read(profiles.CATALOGUE.with_name("ground_rims.receipt.json"))
    if base["geometry"] != receipt["geometry"]:
        raise ValueError("wrong pre-profile geometry")
    for extra in ([], additions):
        ledger = deepcopy(base)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "profiles.json"
            save(path, old + extra)
            profiles.assemble(scene, ledger["edits"], ledger["courses"], ledger["report"], path)
        bounds = rim_bounds([r[:7] for r in ledger["edits"]], rows, frames)
        result = ledger["report"]
        result.update(bounds=len(bounds), boundsStamp=sha256(packed(bounds)).hexdigest())
        if not extra and any(result[k] != receipt[k] for k in
                             ("stamp", "profiles", "bounds", "boundsStamp", "faces", "parents")):
            raise ValueError("base replay differs from installed receipt")
    return result


def run(args):
    report, plan, actual = map(read, (args.report, args.plan, args.contacts))
    if digest(args.plan) != report["plan"] or plan["source"] != report["source"] or plan["world"] != report["world"]:
        raise ValueError("sample plan changed")
    rows = validate_samples(plan["samples"], actual, report["source"], report["world"], report["plan"])
    probes = defaultdict(list)
    for mark, hit in zip(plan["samples"], rows, strict=True):
        probes[mark["rank"]].append(hit["reason"])
    mesh = Mesh(args.capture)
    before = read(args.unsealed / "capture.json")
    unsealed = read(args.preprofile)
    if (mesh.meta["authoringWorld"] != report["world"] or digest(args.fixed) != report["fixedSHA256"]
            or unsealed["sourceLayer"] != mesh.meta["layers"][-1]["sha256"]
            or mesh.meta["layers"][-1]["path"] != "campus/relief.bin.gz"
            or before["layers"][:-1] != mesh.meta["layers"][:-1]
            or any(before[k] != mesh.meta[k] for k in ("geometry", "frame", "navigation", "contact", "source"))
            or any(digest(args.capture / name) != digest(args.unsealed / name)
                   for name in ("survey.i16", "road-grade.json", "gaps.u8", "water.u8", "forest.f32"))):
        raise ValueError("wrong trial assembly")
    grade = Ground(mesh)
    edits = unsealed["edits"]
    rejected, trials = {}, []
    for row in report["sites"]:
        if row["category"] != "candidate":
            continue
        rank = row["rank"]
        if not probes[rank] or set(probes[rank]) != {"ground"}:
            rejected[rank] = "mixed approach, transverse or parent"
            continue
        try:
            trials.append(propose(row, args.capture, args.unsealed, edits, grade))
        except Unbound as e:
            rejected[rank] = str(e)
    boxes = [sh.box(*t[0]["proposal"]["box"]) for t in trials]
    hits = neighbours(mesh, boxes) if boxes else []
    external = isolated(trials, mesh, args.fixed)
    accepted = []
    for trial, local in zip(trials, hits, strict=True):
        rank = trial[0]["rank"]
        try:
            if rank in external:
                raise Unbound("other model or frontage")
            audit(mesh, local, trial)
            accepted.append(trial[0])
        except Unbound as e:
            rejected[rank] = str(e)
    names = Counter(r["proposal"]["site"] for r in accepted)
    for item in accepted:
        if names[item["proposal"]["site"]] != 1:
            rejected[item["rank"]] = "review neighbouring lifts on the same way"
    accepted = [r for r in accepted if r["rank"] not in rejected]
    proposals = [r["proposal"] for r in accepted]
    replayed = replay(args.preprofile, args.unsealed, proposals)
    save(args.proposals, proposals)
    save(args.out, dict(world=report["world"], source=report["source"], report=digest(args.report),
                        contacts=digest(args.contacts), preprofile=digest(args.preprofile),
                        accepted=accepted, rejected=rejected, replay=replayed))
    print(len(accepted), "candidates", sum(x["area"] for x in accepted), "m2", replayed["stamp"])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    for key in ("report", "plan", "contacts", "capture", "fixed", "unsealed", "preprofile", "out", "proposals"):
        cli.add_argument(key, type=Path)
    run(cli.parse_args())


if __name__ == "__main__":
    main()
