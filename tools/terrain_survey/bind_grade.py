# SPDX-License-Identifier: GPL-3.0-only
"""Compile seams from the final pavement, grade and visible soil.

A signed terrain release describes the survey. Local sites can subsequently
bend its WSP and GLB at different resolutions. Resolve coincident survey
corners at the coarsest participating lattice; fit soil only against the
registered approach it actually intersects. Never edit the physics grid.
"""

import argparse
import json
import os
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh
from scipy.optimize import linprog

from canteen_grade import seat
from grade_shoulders import seat as seat_shoulders
from seven_east import seat as seat_seven
from gym_apron import seat as seat_apron
from gym_grade import seat as seat_gym
from gym_slope import pigment, seat as seat_slope
from gym_lawn_side import append as append_gym_side
from parcel_lawns import seat as seat_parcels
from five_verges import append as append_five
from paved_walks import split
from review_plantings import inside_box, overlap
from street_clearance import constraints
from west_bank_grade import seat as seat_bank
from west_walks import Draw, asset_decks, inner_walks, need, read, run_client, ticks

TICKS = 2000
# Clearance above the numerical grid. The larger tolerance is used during
# authoring, allowing final vertex and float32 rounding on the client.
CLEAR = 0.010
GRASS = "99b76104"


def lattice(ys, steps):
    """Match quantisation, never stack levels or erase a real kerb."""
    coarse = max(steps)
    if any(len({y for y, q in zip(ys, steps, strict=True) if q == step}) > 1 for step in set(steps)):
        return None
    if min(steps) == coarse or max(ys) == min(ys):
        return None
    high = {y for y, step in zip(ys, steps, strict=True) if step == coarse}
    if len(high) != 1:
        return None
    (target,) = high
    if any(abs(y - target) * 2 > step + coarse for y, step in zip(ys, steps, strict=True)):
        return None
    return target


def align(survey, live):
    """An ordinal denotes a resolved triangle, not a Blender parent.
    Match them within each fragment, as the final grade can collapse
    a return and shift all later offsets in visible.bin.
    """
    order = np.memmap(survey.folder / "paired.u32", mode="r", dtype="<u4")
    need(len(order) == len(survey.v), "incomplete paired capture")
    changed, source = {}, defaultdict(list)
    for i, row in enumerate(live.rows):
        if row[2] > 1:
            continue
        other = survey.lookup.get(tuple(row[:4]))
        if other is None:
            continue
        need(live.frames[i] == survey.frames[other], "source pivot changed")
        first, final = survey.slots(other), live.slots(i)
        before, after = survey.v[first], live.v[final]
        if np.array_equal(before["p"], after["p"]):
            continue
        # A collapsed face can also reappear. Join by active address,
        # then check parent, old XYZ and horizontal position independently.
        _, a, b = np.intersect1d(order[first], live.order[final], assume_unique=True, return_indices=True)
        need(np.array_equal(before["face"][a], after["face"][b]), "grade parent changed")
        old = ticks(before["p"][a]).reshape(-1, 3)
        new = ticks(after["p"][b]).reshape(-1, 3)
        quantum = round(live.frames[i][4] * TICKS)
        for k in np.flatnonzero((old[:, ::2] == new[:, ::2]).all(axis=1)):
            p = tuple(old[k])
            at = 3 * (final.start + b[k // 3]) + k % 3
            source[p].append((at, int(new[k, 1]), quantum))
    # A partial-millimetre movement can round to zero in a coarser
    # neighbour. Its other vertices might all be stationary as well.
    # Revisit only pages near those exact shared XYZ keys.
    stationary_neighbours(live, survey, order, source)
    n = 0
    for peers in source.values():
        if len(peers) < 2:
            continue
        keys, heights, steps = zip(*peers, strict=True)
        target = lattice(heights, steps)
        if target is not None:
            n += 1
            for key, y in zip(keys, heights, strict=True):
                if y != target:
                    changed[int(key)] = target
    return changed, n


def stationary_neighbours(live, survey, order, source):
    # Neighbours further than two ticks from the original level cannot
    # have rounded a shared displacement to zero on a 2 mm grid.
    wanted = {
        p
        for p, peers in source.items()
        if all(abs(y - p[1]) <= 2 for _, y, _ in peers) and any(y != p[1] and step < 4 for _, y, step in peers)
    }
    if not wanted:
        return
    lo, hi = np.array(list(wanted)).min(axis=0) - 1, np.array(list(wanted)).max(axis=0) + 1
    for i, row in enumerate(live.rows):
        if row[2] > 1 or live.frames[i][4] <= 0.0005:
            continue
        b = survey.lookup.get(tuple(row[:4]))
        if b is None:
            continue
        a, c = live.slots(i), survey.slots(b)
        v = live.v["p"][a].reshape(-1, 3)
        _, x, y, z, q = live.frames[i]
        origin, radius = np.array((x, y, z)), q * 32768
        if not len(v) or np.any(origin + radius < lo / TICKS) or np.any(origin - radius > hi / TICKS):
            continue
        if not np.array_equal(live.v["p"][a], survey.v["p"][c]):
            continue
        near = np.flatnonzero(((v >= lo / TICKS) & (v <= hi / TICKS)).all(axis=1))
        if not len(near):
            continue
        need(np.array_equal(order[c], live.order[a]), "static triangle addresses differ")
        step = round(live.frames[i][4] * TICKS)
        for k, q in zip(near, ticks(v[near]), strict=True):
            p = tuple(q)
            if p in wanted:
                source[p].append((int(a.start * 3 + k), int(q[1]), step))


def sweep(deck, soil, limits):
    """Minimum movement under the intersection of *all* pairs, at every
    extremum of each clipped plane. Minimise both total and worst drop.
    """
    points, inv = np.unique(ticks(soil).reshape(-1, 3), axis=0, return_inverse=True)
    xz, gap, owner = constraints(deck, soil)
    hit = gap > -CLEAR
    if not np.any(hit):
        return soil
    owner, xz, gap = owner[hit], xz[hit], gap[hit]
    ids = inv.reshape(-1, 3)[owner]
    active, ix = np.unique(ids, return_inverse=True)
    inverse = np.linalg.inv(soil[owner, 1:, ::2] - soil[owner, :1, ::2])
    uv = np.einsum("ik,ikj->ij", xz - soil[owner, 0, ::2], inverse)
    w = np.column_stack([1 - uv.sum(axis=1), uv]).clip(0, 1)
    cost = np.array([limits.get(tuple(points[i]), 0.09) for i in active])
    n = len(cost)
    a = np.zeros((len(gap) + n, n + 1))
    a[np.arange(len(gap))[:, None], ix.reshape(-1, 3)] = -w
    a[len(gap) :, :n] = np.eye(n)
    a[len(gap) :, -1] = -1
    result = linprog(
        np.r_[np.ones(n), 0.5 * n],
        A_ub=a,
        b_ub=np.r_[-gap - CLEAR, np.zeros(n)],
        bounds=[(0, d) for d in cost] + [(0, None)],
        method="highs",
    )
    need(result.success, "refine the signed ground before seating this walk")
    # A common displacement (rather than independently rounded heights)
    # preserves any old step and every duplicate of an incident corner.
    points[active, 1] -= np.ceil(result.x[:n] * 500 - 1.0e-8).astype(int) * 4
    fitted = points[inv.reshape(-1, 3)] / TICKS
    need(max(constraints(deck, fitted)[1]) <= -0.00999, "unstable ground crossing")
    return fitted


def signed_work(ground, deck):
    # Subdivide only the coarse faces which cannot safely settle as a whole.
    # The signed fan routine enforces odd triangle counts and matching
    # subdivisions on the opposite side. Open edges stay unsplit.
    _, gap, _ = constraints(deck, ground)
    if max(gap, default=-np.inf) > 0.080:
        return split(ground, deck, 0)
    return ground, np.arange(len(ground))


def samples(args, work, patches):
    ends = set()
    for _, _, _, source, mesh, _ in patches:
        if len(source) != len(mesh):
            ends.update(
                set(map(tuple, ticks(mesh).reshape(-1, 3))) - set(map(tuple, ticks(source).reshape(-1, 3)))
            )
    if not ends:
        return {}
    keys = sorted(ends)
    xz = (np.array(keys)[:, ::2] / TICKS).tolist()
    (work / "points.json").write_text(json.dumps(xz))
    run_client("contacts", args, work)
    controls = {}
    for key, row in zip(keys, read(work / "support.json"), strict=True):
        need(
            not row["client"]["wet"] and np.array_equal(row["xz"], np.array(key)[::2] / TICKS),
            "changed bank contact",
        )
        controls[key] = round((row["client"]["ground"] - 0.012) * 500) * 4
    return controls


def targets(live, changes, args, work):
    run_client("terminal", args, work)
    manifest = read(work / "manifest.json")
    need(live.meta["authoringWorld"] == manifest["world"], "wrong GLB geometry")
    cuts = read(Path(__file__).with_name("planting_checks.json"))
    paths = inner_walks(args.client)
    # Bind the two sides of No. 3 independently, even though their
    # retired GLB triangles were stored in the same entry mesh.
    replacement = {
        ("hsporch-entries-mesh", -1214): paths[0],
        ("hslane-entries-mesh", -1169): paths[1],
        ("hslane-entries-mesh", -1111): paths[2],
    }
    patches = []
    for r, ids in zip(cuts, live.soil(cuts), strict=True):
        lo, hi = np.array(r["bounds"]).reshape(2, 3)
        _, paving, _ = asset_decks(work, manifest, r)
        key = (r["node"], lo[0])
        paving = replacement.pop(key, paving)
        deck = paving[inside_box(paving, lo, hi)]
        if not len(ids) or not len(deck):
            continue
        soil = ticks(live.v["p"][ids])
        for i, key in enumerate(ids):
            for j in range(3):
                k = int(key) * 3 + j
                if k in changes:
                    soil[i, j, 1] = changes[k]
        soil = soil / TICKS
        ground, parents = signed_work(soil, deck)
        patches.append((r, ids, deck, soil, ground.copy(), parents))
    need(not replacement, "unmatched rear walk survey")
    return patches


def solve(live, changes, patches, controls):
    moves, splits, counts = {}, {}, []
    for rec, ids, deck, source, initial, parents in patches:
        v = ticks(initial)
        limits = {}
        for p in v.reshape(-1, 3):
            level = controls.get(tuple(p))
            if level is not None:
                p[1] = level
                limits[tuple(p)] = 0.32
        fitted = sweep(deck, v / TICKS, limits)
        lo, hi = np.array(rec["bounds"]).reshape(2, 3)
        before, after = (overlap(deck, p, lo, hi) for p in (source, fitted))
        if before["status"] == "checked":
            need(after["highestM"] < -0.008, "stale or ambiguous walk registration")
            counts.append(
                [
                    rec["place"],
                    round(before["highestM"] * 1000, 2),
                    round(after["highestM"] * 1000, 2),
                    len(fitted) - len(source),
                ]
            )
        # Original corners must agree across every incident triangle,
        # including the uncut neighbours just outside the registration.
        originals = set(map(tuple, ticks(source).reshape(-1, 3)))
        for point, target in zip(v.reshape(-1, 3), ticks(fitted).reshape(-1, 3), strict=True):
            key = tuple(point)
            if key in originals and point[1] != target[1]:
                need(moves.setdefault(key, int(target[1])) == target[1], "competing walk grades")
        if len(source) == len(fitted):
            continue
        for i, n in enumerate(np.bincount(parents)):
            if n == 1:
                continue
            face = int(ids[i])
            need(n % 2 == 1 and n <= 127 and face not in splits, "invalid adjacent fan")
            block = live.block(face)
            need(live.rows[block][2] == 0, "subdividing an unsupported band")
            pieces = fitted[parents == i]
            before_area = sh.Polygon(source[i, :, ::2])
            after_area = sh.union_all(sh.polygons(pieces[:, :, ::2]))
            need(
                sh.is_valid(after_area) and sh.symmetric_difference(before_area, after_area).area < 0.012,
                "invalid fan boundary",
            )
            splits[face] = ticks(pieces)
    return moves, splits, counts


def propagate(live, changes, moves):
    """Every matching copy shares the same displacement, including the
    bottom of an old kerb return. Distinct floors have a different XYZ.
    """
    from void_faces import BATCH

    if not moves:
        return
    keys = np.array(list(moves))
    columns = np.unique(keys[:, 0])
    lo, hi = keys.min(axis=0) - 4, keys.max(axis=0) + 4
    seen = set()
    for start in range(0, len(live.v), BATCH):
        p = live.v["p"][start : start + BATCH].reshape(-1, 3)
        near = np.flatnonzero(((p >= lo / TICKS) & (p <= hi / TICKS)).all(axis=1))
        if not len(near):
            continue
        # Only the Y coordinate can change. Reject unrelated columns
        # before falling back to exact, per-corner XYZ and paint checks.
        data = ticks(p[near])
        selected = np.isin(data[:, 0], columns)
        for i, xyz in zip(near[selected], data[selected], strict=True):
            k = int(start * 3 + i)
            xyz[1] = changes.get(k, xyz[1])
            key = tuple(xyz)
            if key not in moves:
                continue
            slot, corner = divmod(k, 3)
            paint = live.colours[slot, corner].tobytes().hex()
            need(paint in (GRASS, "b5ad9900"), f"non-soil corner on walk {live.key(slot)} {paint}")
            if paint != GRASS:
                # A shared toe, not an entire path surface. Only the
                # already registered underlap can follow a soil vertex.
                row = ticks(live.v["p"][slot])
                side = row[1:, ::2] - row[:1, ::2]
                area = abs(side[0, 0] * side[1, 1] - side[0, 1] * side[1, 0])
                need(area == 0 and row[:, 1].max() > xyz[1], "non-vertical neighbour on a footway")
            changes[k] = moves[key]
            seen.add(key)
    need(seen == moves.keys(), "missing registered soil")


def local(p, frame):
    origin = np.rint(np.asarray(frame[1:4]) * TICKS).astype(int)
    q = round(frame[4] * TICKS)
    values = p - origin
    need(not np.any(values % q), "off source lattice")
    values //= q
    need(values.min() >= -32768 and values.max() <= 32767, "grade exceeds WSP range")
    return values


def packet(live, changes, splits):
    buckets = {}
    masks = read(live.folder / "fragment-frames.json")["frames"]

    def group(slot):
        block = live.block(slot)
        if block not in buckets:
            page, chunk, _, first, _, _ = live.rows[block]
            buckets[block] = {
                "page": page,
                "chunk": chunk,
                "fragment": first,
                "frame": live.frames[block],
                "corners": [],
                "fans": [],
            }
        return buckets[block]

    for k, height in sorted(changes.items()):
        slot, corner = divmod(k, 3)
        if slot in splits:
            continue
        item = group(slot)
        _, _, _, source, address = live.key(slot)
        old = ticks(live.v["p"][slot, corner])
        new = old.copy()
        new[1] = height
        a, b = local(np.stack([old, new]), item["frame"])
        colour = int.from_bytes(live.colours[slot, corner], "big")
        if a[1] != b[1]:
            item["corners"].append([address * 3 + corner, source, *a.tolist(), colour, int(b[1])])

    for slot, mesh in sorted(splits.items()):
        item = group(slot)
        need(not masks[live.block(slot)][6], "cannot add faces to filtered pages")
        _, _, _, source, address = live.key(slot)
        old = local(ticks(live.v["p"][slot]), item["frame"])
        points = local(mesh, item["frame"])
        ink = live.colours[slot]
        need(1 <= len(mesh) <= 127 and len(mesh) % 2, "stale or mixed fan")
        item["fans"].append(
            [address, source, pigment(item, address, ink), *old.ravel().tolist(), *points.ravel().tolist()]
        )
    layers = {q["path"]: q["sha256"] for q in live.meta["layers"]}
    return {
        "geometry": live.meta["geometry"],
        "sitefit": layers["campus/sitefit.bin.gz"],
        "relief": layers["campus/relief.bin.gz"],
        "rows": [buckets[k] for k in sorted(buckets)],
    }


def huashan_rows(fresh, prior, control=None):
    """Refresh Huashan and Yuehan joins without regenerating the other sites."""
    for name in ("geometry", "sitefit", "relief"):
        need(fresh[name] == prior[name], f"stale Huashan base: {name}")
        if control is not None:
            need(control[name] == prior[name], f"stale Huashan control: {name}")

    def here(row):
        # The HS-031 upper entrance was cut by the building apron pass.
        # Its stair fans lie at Z=-178, beyond the street survey. Keep
        # them intact even though the parent mesh straddles the verge.
        if (row["page"], row["chunk"], row["fragment"]) == ("468c68157665a5e9", 19, 9671):
            return False
        # The double stair at the west gate and the two east laboratory
        # aprons share corners with tiles rooted beyond the curb survey.
        # The laboratory walk turns east beyond x=-910 at the first
        # lamp and tree. The track walk also meets the retaining wall
        # behind Engineering. Keep each exception at fragment scope.
        if (row["page"], row["chunk"], row["fragment"]) in {
            ("3b1e156dbffcd536", 22, 6705),
            ("68893366d528e7fa", 31, 794),
            ("6914cbdeaac57835", 22, 473),
            ("6914cbdeaac57835", 36, 1491),
            ("6914cbdeaac57835", 38, 1560),
            ("0cbe0eeb08a75987", 41, 4431),
            ("0cbe0eeb08a75987", 46, 4748),
            # The widened pool lane reaches two tiles west of the old
            # strip. The civil engineering walk, activity turn and north
            # link meet shared tiles beyond its eastern edge. Whitelist
            # only fragments whose common corners change in both paired
            # captures, never the whole building or adjoining hillside.
            ("0cbe0eeb08a75987", 35, 4006),
            ("16331e904034bd96", 23, 1876),
            ("2a9b00164854346d", 11, 626),
            ("2a9b00164854346d", 21, 1114),
            ("2a9b00164854346d", 22, 1123),
            ("2a9b00164854346d", 23, 1131),
            ("2a9b00164854346d", 29, 1241),
            ("2a9b00164854346d", 31, 1279),
            ("45b12c1284970227", 6, 2486),
            ("45b12c1284970227", 19, 10794),
            ("45b12c1284970227", 22, 12437),
            ("45b12c1284970227", 23, 12511),
            ("63a978b7546dacd5", 9, 4378),
            ("6e41ed219c9175e2", 19, 582),
            ("7aefdfa1867f9dff", 16, 13217),
            ("994f1c998812d374", 18, 7805),
            ("ac982aa1b5e06eea", 0, 0),
            ("ac982aa1b5e06eea", 1, 5),
            ("ac982aa1b5e06eea", 2, 27),
            ("ac982aa1b5e06eea", 12, 465),
            ("ac982aa1b5e06eea", 13, 479),
            ("ac982aa1b5e06eea", 26, 1152),
            ("bbe36219e726030f", 3, 22),
            ("bbe36219e726030f", 10, 126),
            ("bbe36219e726030f", 39, 1338),
            # Rear lawn abutting the split path and tree wells at No. 2.
            ("bbe36219e726030f", 25, 727),
            ("bbe36219e726030f", 37, 1303),
            # The pool crest, Engineering descent and hall bend touch
            # part of each adjoining tile. Check the exact fragments
            # against paired captures so the rest of each tile stays fixed.
            ("0cbe0eeb08a75987", 36, 4049),
            ("0cbe0eeb08a75987", 51, 5221),
            ("0cbe0eeb08a75987", 57, 5810),
            ("0cdf392238a88543", 0, 0),
            ("0cdf392238a88543", 5, 253),
            ("0cdf392238a88543", 7, 263),
            ("16331e904034bd96", 34, 2249),
            ("2a9b00164854346d", 4, 386),
            ("47e72438f3984a44", 25, 22202),
            ("4f332c0618fa229f", 15, 1497),
            ("4f332c0618fa229f", 17, 1519),
            ("4f332c0618fa229f", 19, 1572),
            ("4f332c0618fa229f", 23, 1916),
            ("63a978b7546dacd5", 6, 3079),
            ("63a978b7546dacd5", 10, 4690),
            ("b277fda4f6ba7c17", 20, 1247),
            ("e3bcf5f49f0abdb0", 26, 2735),
            ("e3bcf5f49f0abdb0", 27, 2742),
            ("e3bcf5f49f0abdb0", 36, 3110),
            ("fc78bb2e6fadca5b", 46, 3575),
            ("fc78bb2e6fadca5b", 51, 3937),
            ("fc78bb2e6fadca5b", 56, 4168),
            ("fc78bb2e6fadca5b", 57, 4175),
            ("fc78bb2e6fadca5b", 58, 4180),
        }:
            return True
        _, x, _, z, _ = row["frame"]
        return (
            (-1340 <= x <= -1040 and -322 <= z <= -155)
            or (-610 <= x <= -575 and -435 <= z <= -335)
            or (-914 <= x <= -595 and -174 <= z <= -98)
            # Ziwei West (hospital and lower court), then lab 45.
            or (-1180 <= x <= -910 and -613 <= z <= -539)
            or (-1016 <= x <= -934 and -396 <= z <= -280)
        )

    def index(rows):
        result = {(r["page"], r["chunk"], r["fragment"]): r for r in rows}
        need(len(result) == len(rows), "duplicate grade block")
        return result

    old, new = index(prior["rows"]), index(fresh["rows"])
    need(any(here(row) for row in new.values()), "empty Huashan capture")
    for key, row in new.items():
        if not here(row):
            need(row == old.get(key), f"change outside Huashan {key} at {row['frame']}")
        elif key in old:
            need(row["frame"] == old[key]["frame"], "moved Huashan block")
    for key, row in old.items():
        if key in new:
            continue
        if here(row):
            need(not row["fans"] and not row.get("rebates"), "missing Huashan split")
        else:
            fresh["rows"].append(row)
    if control is not None:
        # Fit the base and the revised road with the same tools. Keep
        # signed rows where this machine produced identical contacts on
        # both passes. A half-mm rounding difference from another host
        # must not alter a distant join. Preserve the signed row order.
        before, after = index(control["rows"]), index(fresh["rows"])
        need(any(here(row) for row in before.values()), "empty Huashan control")
        for key, row in before.items():
            if not here(row):
                need(row == old.get(key), f"control outside Huashan {key}")
            elif key in old:
                need(row["frame"] == old[key]["frame"], "moved Huashan control block")
        for key, row in old.items():
            if key not in before:
                need(here(row) and not row["fans"] and not row.get("rebates"), "incomplete Huashan control")
        result = old.copy()
        for key in before:
            if key not in after:
                result.pop(key, None)
        for key, row in after.items():
            if row != before.get(key):
                result[key] = row
        fresh["rows"] = list(result.values())
    return fresh


def assemble(args, work):
    sys.path.insert(0, str(args.root / "scripts/inspection/sitefit"))
    client = Draw(args.client, True)
    survey = Draw(args.survey, False)
    need(
        all(
            survey.meta[k] == client.meta[k]
            for k in ("authoringWorld", "geometry", "navigation", "layers", "contact", "rect")
        ),
        "mismatched grades",
    )
    changes, stations = align(survey, client)
    patches = targets(client, changes, args, work)
    moves, splits, report = solve(client, changes, patches, samples(args, work, patches))
    seat(client, changes, moves, splits)
    seat_bank(client, changes, moves, splits)
    seat_shoulders(client, changes, moves, splits, work)
    propagate(client, changes, moves)
    seat_seven(client, changes, splits)
    if getattr(args, "huashan_from", None):
        control = getattr(args, "huashan_control", None)
        return huashan_rows(
            packet(client, changes, splits), read(args.huashan_from), read(control) if control else None
        )
    seat_gym(client, changes, splits)
    seat_apron(client, changes, splits)
    seat_slope(client, changes, splits, sweep)
    seat_parcels(client, changes, splits, sweep)
    result = packet(client, changes, splits)
    append_gym_side(client, result, packet)
    append_five(client, result, packet, sweep)
    print(
        json.dumps(
            {
                "stations": stations,
                "corners": len(changes),
                "walks": report,
                "blocks": len(result["rows"]),
                "splits": len(splits),
            },
            ensure_ascii=False,
        )
    )
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("root", "client", "survey", "fixed", "out"):
        parser.add_argument("--" + name, required=True, type=Path)
    parser.add_argument(
        "--huashan-from", type=Path,
        help="update only the Huashan and Yuehan blocks of an existing signed gradeJoins.json",
    )
    parser.add_argument(
        "--huashan-control", type=Path,
        help="scoped re-bake of the unedited base with the same tools, for comparison",
    )
    args = parser.parse_args()
    if args.huashan_control and not args.huashan_from:
        parser.error("--huashan-control requires --huashan-from")
    for k, v in vars(args).items():
        if v is not None:
            setattr(args, k, v.absolute())
    with tempfile.TemporaryDirectory(dir=os.environ.get("WUSHAN_SCRATCH")) as tmp:
        result = assemble(args, Path(tmp))
    with args.out.open("x", encoding="utf-8", newline="\n") as file:
        file.write(json.dumps(result, separators=(",", ":"), allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
