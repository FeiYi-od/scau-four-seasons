# SPDX-License-Identifier: GPL-3.0-only
"""Fit isolated, observed Huashan turf intrusions to the signed road meshes.

Operate once on assembled parent faces, after earlier soil edits. The final
tessellation uses the existing fan packet, without any new scene objects,
ground samples or collision overrides.
"""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.optimize import linprog
from scipy.sparse import coo_matrix, csr_matrix, eye, hstack, vstack
from scipy.spatial import Delaunay

from game_relief import ENGINE
from review_plantings import inside_box, overlap
from shore_road import road_primitive
from street_clearance import constraints, graded
from survey import read

CLEARANCE = .012  # two-millimetre shared lattice; recheck after rounding


def millimetres(points):
    return np.rint(points * 1000).astype("<i4")


def read_faces(surface, blocks, groups, flags, reserved, ink=4):
    """Address parents, not the transient triangle numbers after fan splits.
    Bind both the immutable WSP source and any pre-existing edited children.
    """
    rows, mesh = [], []
    for group in groups:
        (owner,) = [i for i, block in enumerate(blocks) if block[:5] == group["block"]]
        _, x, y, z, q, _, masked = surface.frames[owner]
        page, _, level, *_ = blocks[owner]
        if level or masked or page in reserved or q not in (.001, .002):
            raise ValueError("unavailable paving fragment")
        table = {surface.ordinal[i]: int(i) for i in np.flatnonzero(surface.chunks == owner)}
        keys = [table[i] for i in group["faces"]]
        raw = surface.v[keys]
        if flags.intersection(keys) or np.any(raw["ink"][:, 3] != ink):
            raise ValueError("different paving material or automatic fan")
        prior = {r[0]: r for r in surface.repairs.get(owner, [])}
        old = millimetres(raw["p"].astype(float))
        children = []
        for key, tri in zip(keys, old, strict=True):
            ordinal = int(surface.ordinal[key])
            edit = prior.get(ordinal)
            start = len(mesh) + len(children)
            if edit is not None:
                if len(edit) != 3 or not edit[2] or ink != 4:
                    raise ValueError("unexpected change of paving ownership")
                children.extend(np.reshape(edit[2], (-1, 3, 3)) * q + [x, y, z])
            else:
                children.append(tri * .001)
            rows.append((key, edit, slice(start, len(mesh) + len(children))))
        final = millimetres(np.array(children))
        digest = sha256(old.tobytes() + raw["ink"].tobytes() + final.tobytes()).hexdigest()
        if digest != group["sha256"]:
            raise ValueError(f"different assembled paving source at {page}/{blocks[owner][1]}")
        mesh.extend(final * .001)
    return rows, np.array(mesh)


def sidewalk(surface, blocks, groups, flags, reserved):
    """Read the tops of the detailed kerb tiles. The road below lies on
    another LOD, so the ink-5 asphalt alone misses part of the overlap.
    These signed half-millimetre inputs never receive soil edits.
    """
    parts = []
    for group in groups:
        (owner,) = [i for i, block in enumerate(blocks) if block[:5] == group["block"]]
        _, _, _, _, q, _, masked = surface.frames[owner]
        page, _, level, *_ = blocks[owner]
        table = {surface.ordinal[i]: int(i) for i in np.flatnonzero(surface.chunks == owner)}
        keys = [table[i] for i in group["faces"]]
        prior = {r[0] for r in surface.repairs.get(owner, [])}
        if (level != 1 or q != .0005 or masked or page in reserved or
                flags.intersection(keys) or prior.intersection(group["faces"])):
            raise ValueError("unavailable kerb tiles")
        raw = surface.v[keys]
        mm = np.rint(raw["p"].astype(float) * 2000).astype("<i4")
        if sha256(mm.tobytes() + raw["ink"].tobytes()).hexdigest() != group["sha256"]:
            raise ValueError("different Huashan kerb tiles")
        parts.append(mm * .0005)
    return np.concatenate(parts)


def joint(source, points, grade):
    # At the d03 entrance, seven grass corners have two heights on opposite
    # sides of a shared edge. The buried copies follow a legacy -65 cm cut.
    # All incident parents were surveyed. Reunite them at the physical grade.
    mesh = source.copy()
    for xz in points:
        use = (millimetres(mesh[:, :, ::2]) == xz).all(2)
        copies = mesh[use]
        y = np.unique(copies[:, 1])
        if len(y) != 2 or np.ptp(y) < .6 or np.ptp(y) > 1.51:
            raise ValueError("different split lawn corner")
        level = grade(copies) - .005
        if np.max(abs(copies[:, 1] - level)) > .86:
            raise ValueError("unsurveyed split lawn corner")
        mesh[:, :, 1][use] = level.round(3)
    return mesh


def boundary(a, b):
    return tuple(sorted((tuple(a[::2]), tuple(b[::2]))))


def cuts(mesh, paving, open_borders):
    """Split both sides of an affected edge at exactly the same points.

    Lone borders are the signed shore and shed underlaps. A different
    number indicates changed topology and requires a new inspection.
    """
    xz, gap, indices = constraints(paving, mesh)
    hit = gap > -CLEARANCE
    active = set(np.unique(indices[hit]))
    edges = defaultdict(list)
    needed = set()
    for i, tri in enumerate(mesh):
        points = xz[hit & (indices == i)]
        for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
            key = boundary(a, b)
            edges[key].append((a, b))
            dx, dz = (b - a)[::2]
            if np.any(abs((points - a[::2]) @ [-dz, dx]) < 1e-7 * np.hypot(dx, dz)):
                needed.add(key)
    if sum(len(edges[k]) == 1 for k in needed) != open_borders:
        raise ValueError("different walk border count")
    controls = {}
    for key in needed:
        pair = edges[key]
        a, b = pair[0]
        if len(pair) > 1:
            (_, _), (v, u) = pair
            if np.max(abs(np.array([a - u, b - v]))) > .0061:
                raise ValueError("discontinuous walk edge")
            # A few original cross-block heights differ by 1–6 mm. Keep
            # both old ends, sharing a single new chain between them.
            a, b = np.minimum(a, u), np.minimum(b, v)
        n = min(4, int(np.ceil(np.linalg.norm((b - a)[::2]) / 1.5)))
        chain = np.linspace(a, b, 2 * n + 2)[1:-1]
        controls[tuple(a[::2]), tuple(b[::2])] = chain
        controls[tuple(b[::2]), tuple(a[::2])] = chain[::-1]
    return active, controls


def interior(edge):
    """Sparse metre-grid controls away from the rim of each triangle."""
    a, b = edge.min(0), edge.max(0)
    x, z = np.meshgrid(*(np.arange(np.ceil(low), high) for low, high in zip(a, b, strict=True)))
    grid = np.column_stack([x.ravel(), z.ravel()])
    v = np.roll(edge, -1, axis=0) - edge
    d = (grid[:, None] - edge) / np.linalg.norm(v, axis=1)[None, :, None]
    clear = d[:, :, 0] * v[:, 1] - d[:, :, 1] * v[:, 0]
    return grid[clear.min(1) > .20]


def split(mesh, paving, open_borders):
    active, controls = cuts(mesh, paving, open_borders)
    pieces, parents = [], []
    for i, tri in enumerate(mesh):
        edge = tri[:, ::2]
        samples = list(tri)
        for a, b in zip(edge, np.roll(edge, -1, axis=0), strict=True):
            samples.extend(controls.get((tuple(a), tuple(b)), []))
        axes = edge[1:] - edge[0]
        if i in active and abs(np.linalg.det(axes)) > .12:
            grid = interior(edge)
            samples.extend(tri[0] + (grid - edge[0]) @ np.linalg.inv(axes) @ (tri[1:] - tri[0]))
        if len(samples) == 3:
            pieces.append(tri)
            parents.append(i)
            continue
        # Keep the Delaunay hull collinear on a dyadic local lattice.
        # Quantise only after triangulation. Retain all old corners.
        xyz = np.array(samples)
        uv = np.rint((xyz[:, ::2] - edge[0]) @ np.linalg.inv(axes) * 2**26) / 2**26
        fan = Delaunay(uv @ np.rint(axes * [1000, -1000]))
        xyz[3:] = np.rint(xyz[3:] * 500) * .002
        faces = xyz[fan.simplices]
        area = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])[:, 1]
        if len(faces) % 2 != 1 or min(area) < 1e-6:
            raise ValueError("degenerate paving fan")
        pieces.extend(faces)
        parents.extend([i] * len(faces))
    return np.array(pieces), np.array(parents)


def settle(source, mesh, paving, grade, movable, *, slope_limit=None):
    """Minimum absolute error to grade, with a small penalty on lowering.
    Lock the original corners except the signed crossings and kerb return.
    Test the vertices of every projected intersection, including slivers.
    """
    mm, keys = np.unique(millimetres(mesh.reshape(-1, 3)), axis=0, return_inverse=True)
    old = set(map(tuple, millimetres(source.reshape(-1, 3)[:, ::2])))
    locked = old - set(map(tuple, movable))
    held = np.array([tuple(p[::2]) in locked for p in mm])
    idx = keys.reshape(-1, 3)
    points = mm * .001
    n = len(points)

    def sparse(w, ids):
        return coo_matrix((w.ravel(), (np.repeat(np.arange(len(w)), 3), ids.ravel())), shape=(len(w), n))

    xz, gap, owner = constraints(paving, mesh)
    hit = gap > -CLEARANCE
    xz, gap, owner = xz[hit], gap[hit], owner[hit]
    inverse = np.linalg.inv(mesh[:, 1:, ::2] - mesh[:, :1, ::2])
    uv = np.einsum("nk,nkj->nj", xz - mesh[owner, 0, ::2], inverse[owner])
    weights = np.c_[1 - uv.sum(1), uv]
    rows = [sparse(weights, idx[owner])]
    rhs = [-gap - CLEARANCE]
    # Bound directional derivatives; a steep unedited triangle can keep
    # its grade but must not force a cliff on a formerly flat neighbour.
    grad = inverse @ np.array([[-1, 1, 0], [-1, 0, 1]])
    prior = np.einsum("ikj,ij->ik", grad, mesh[:, :, 1])
    limit = np.maximum(np.linalg.norm(prior, axis=1), .84) if slope_limit is None else slope_limit
    for angle in np.arange(12) * np.pi / 6:
        u = np.array([np.cos(angle), np.sin(angle)])
        rows.append(sparse(u @ grad, idx))
        rhs.append(limit - prior @ u)
    low = np.where(held, 0., -1.)
    desired = np.clip(grade(points) - .005 - points[:, 1], low, 0)
    matrix = hstack([vstack(rows), csr_matrix((sum(map(len, rhs)), n))])
    matrix = vstack([matrix, hstack([eye(n), -eye(n)]), hstack([-eye(n), -eye(n)])])
    result = linprog(
        np.r_[np.full(n, -.05), np.ones(n)], A_ub=matrix, b_ub=np.r_[np.concatenate(rhs), desired, -desired],
        bounds=[(v, 0) for v in low] + [(0, None)] * n, method="highs",
    )
    if not result.success or not np.isfinite(result.x).all():
        raise ValueError("cannot fit grass below paved walk")
    out = mesh.copy()
    ys = points[:, 1].copy()
    ys[~held] = np.rint((ys[~held] + result.x[:n][~held]) * 500) * .002
    out[:, :, 1] = ys[idx]
    slope = np.linalg.norm(np.einsum("ikj,ij->ik", grad, out[:, :, 1]), axis=1)
    clearance = -constraints(paving, out)[1].max()
    if np.any(slope > limit * 1.05 + .01) or not np.isfinite(clearance) or clearance < .010:
        raise ValueError("unsafe verge gradient or clearance")
    return out


def install(surface, rows, faces, parents):
    for key, edit, section in rows:
        piece = faces[(parents >= section.start) & (parents < section.stop)]
        if not len(piece) % 2 or len(piece) > 127:
            raise ValueError("paved walk exceeds parent fan capacity")
        old = surface.local(key, surface.v["p"][key].astype(float))
        new = surface.local(key, piece)
        if edit is not None:
            edit[2] = new.ravel().tolist()
        elif not np.array_equal(old, new.reshape(-1, 3)):
            surface.repairs[surface.chunks[key]].append(
                [int(surface.ordinal[key]), old.ravel().tolist(), new.ravel().tolist()]
            )


def fit_walks(atlas, parts, grade, surface, blocks, flags, reserved):
    plan = read(Path(__file__).with_name("paved_walks.json"))
    changes = {p["part"]: p for p in parts}
    loaded, report = {}, {}
    for rec in plan["walks"]:
        x0, z0, x1, z1 = rec["bounds"]
        lo, hi = [x0, -30, z0], [x1, 30, z1]
        deck = []
        for name, asset in rec["parts"].items():
            if name not in loaded:
                recipe = {**plan["sources"][asset], "part": name}
                part = road_primitive(ENGINE, atlas, recipe)
                loaded[name] = graded(part, changes.get(name))
            t = loaded[name]
            deck.append(t[inside_box(t, lo, hi)])
        if "paving" in rec:
            _, asphalt = read_faces(surface, blocks, rec["paving"], flags, reserved, ink=5)
            deck.append(asphalt)
            deck.append(sidewalk(surface, blocks, rec["sidewalk"], flags, reserved))
        paving = np.concatenate(deck)
        if "retiredBy" in rec:
            import gzip
            import json
            ref, = [q for q in atlas["layers"] if q["path"] == "campus/sitefit.bin.gz"]
            packet = (ENGINE / "public" / ref["path"]).read_bytes()
            if ref["sha256"] != rec["retiredBy"] or sha256(packet).hexdigest() != ref["sha256"] or not len(paving):
                raise ValueError("review the replacement paving and owner of " + rec["id"])
            raw = gzip.decompress(packet)
            cuts = json.loads(raw[4:4+int.from_bytes(raw[:4],"little")])["fit"]["display"]
            for group in rec["soil"]:
                page, chunk, _, first, size = group["block"]
                ix, = [i for i, b in enumerate(blocks) if b[:5] == group["block"]]
                claim, = [r for r in cuts if [r["page"],r["chunk"],r["fragment"],r["faces"]] ==
                          [page,chunk,first,size]]
                exposed = set(surface.ordinal[surface.chunks == ix])
                if any(face in exposed or not any(a <= face < a+n for a,n in claim.get("omit", []))
                       for face in group["faces"]):
                    raise ValueError("a retired slab returned to the scene")
            report[rec["id"]] = {"retiredBy": ref["sha256"], "parents": 0, "added": 0}
            continue
        rows, source = read_faces(surface, blocks, rec["soil"], flags, reserved)
        peak = constraints(paving, source)[1].max()
        if abs(peak * 1000 - rec["peakMM"]) > 1.:
            raise ValueError("different crossing height at " + rec["id"])
        base = joint(source, rec.get("jointXZmm", []), grade)
        mesh, parents = split(base, paving, rec["openBorders"])
        final = settle(base, mesh, paving, grade, rec.get("underXZmm", []))
        kerb = None
        if "kerb" in rec:
            from huashan_kerb import align
            kerb = align(surface, blocks, rec["kerb"], flags, reserved, rows, base, final, parents)
        before = overlap(paving, source, lo, hi)
        after = overlap(paving, final, lo, hi)
        if before["aboveM2"] <= 0 or after["highestM"] > -.01:
            raise ValueError("unconfirmed walk interference at " + rec["id"])
        install(surface, rows, final, parents)
        report[rec["id"]] = {"parents": len(rows), "added": len(final) - len(source),
                             "before": before, "after": after}
        if kerb is not None:
            install(surface, *kerb)
            report[rec["id"]]["kerbSides"] = len(kerb[1]) - 1
    from court_lawn import restore

    deck = []
    for name in ("hslane-road_mesh-0", "hslane-entries-mesh", "hslake-road_mesh-0"):
        if name not in loaded:
            recipe = {**plan["sources"][name.split("-")[0]], "part": name}
            loaded[name] = graded(road_primitive(ENGINE, atlas, recipe), changes.get(name))
        deck.append(loaded[name])
    report["d03.1"]["lawn"] = restore(surface, blocks, flags, reserved, plan["courtLawn"], grade, deck)
    from huashan_notch import rejoin
    report["d02.2"] = rejoin(surface, blocks, flags, reserved, plan["lakeNotch"], grade)
    return report
