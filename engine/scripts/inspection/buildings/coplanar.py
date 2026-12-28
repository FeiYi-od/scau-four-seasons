# SPDX-License-Identifier: MIT
"""Audit original building triangles and excise only reviewed, hidden surfaces.

Use audit(parts) to find candidates. prepare(parts, spec, cuts, sockets)
signs the selected source geometry for spec["coplanar"]. Keep the uncropped
parts for contact.select. resolve() returns render parts in the original order.
For an independently signed foundation, use resolve_seated() on the final
geometry only, after grading and contact selection, before collecting draws.
"""
import json
from collections import defaultdict
from dataclasses import replace
from graphlib import CycleError, TopologicalSorter
from hashlib import sha256

import numpy as np
import shapely as sh

# Metres. A few float32 ulps in the small, building-local source frame.
PLANE = 2e-6
AREA = 1e-8


def _check(value, message):
    if not value:
        raise ValueError(message)


def _normals(t):
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    size = np.linalg.norm(n, axis=1)
    return n / np.maximum(size[:, None], 1e-30), size


def _precision(parts, source_ulp):
    """One float32 step at the signed source extent, capped at eight microns."""
    _check(type(source_ulp) is bool, "Invalid source precision")
    if not source_ulp:
        return PLANE
    # Local coordinates, before site rotation or translation. Do not use
    # scene bounds, apron or other parts to enlarge the authorised extent.
    extent = max(float(abs(p.position).max()) for p in parts)
    return max(PLANE, min(8e-6, float(np.spacing(np.float32(extent)))))


def audit(parts, *, source_ulp=False):
    """Yield part keys, source face indices, signed axis, opposition and m².

    Keep opposite windings in this report. They frequently mark the touching
    backs of two solids and never by themselves authorise removal.
    """
    if not parts:
        return
    plane = _precision(parts, source_ulp)
    triangles = np.concatenate([p.triangles for p in parts]).astype(float)
    count = [len(p.faces) for p in parts]
    index = np.repeat(np.arange(len(count)), count)
    local = np.arange(len(index)) - np.repeat(np.cumsum([0, *count[:-1]]), count)
    normals, size = _normals(triangles)
    axes = abs(normals).argmax(1)
    for axis in range(3):
        ids = np.flatnonzero((axes == axis) & (size > AREA * 2))
        xy = np.delete(triangles[ids], axis, axis=2)
        boxes = sh.box(*xy.min(1).T, *xy.max(1).T)
        tree = sh.STRtree(boxes)
        for start in range(0, len(ids), 128):
            a, b = tree.query(boxes[start:start + 128])
            a += start
            i, j = ids[a], ids[b]
            valid = (i < j) & (abs((normals[i] * normals[j]).sum(1)) > 1 - 1e-11)
            i, j, a, b = (v[valid] for v in (i, j, a, b))
            if not len(i):
                continue
            # Both entire triangles must lie in the other's plane. A line
            # crossing or two sloped surfaces meeting at one end do not count.
            close = np.ones(len(i), bool)
            for u, v in ((i, j), (j, i)):
                h = np.einsum("ij,ikj->ik", normals[u], triangles[v] - triangles[u, :1])
                close &= abs(h).max(1) <= plane
            if not close.any():
                continue
            i, j = i[close], j[close]
            poly = sh.intersection(sh.polygons(xy[a[close]]), sh.polygons(xy[b[close]]))
            area = sh.area(poly) / abs(normals[i, axis])
            for k in np.flatnonzero(area > AREA):
                u, v = i[k], j[k]
                sign = "+" if normals[u, axis] > 0 else "-"
                yield (parts[index[u]].key, int(local[u]), parts[index[v]].key, int(local[v]),
                       sign + "xyz"[axis], bool(normals[u] @ normals[v] < 0), float(area[k]))


def _block(part, start):
    """Verify a closed, convex six-plane box, including pitched roof sheets."""
    _check(type(start) is int and 0 <= start <= len(part.faces) - 12, "Invalid solid range")
    t = part.position[part.faces[start:start + 12]].astype(float)
    nodes, at = np.unique(t.reshape(-1, 3), axis=0, return_inverse=True)
    n, size = _normals(t)
    _check(len(nodes) == 8 and min(size) > AREA, "Invalid solid vertices")
    edges = at.reshape(-1, 3)
    edges = np.concatenate([edges[:, [j, (j+1) % 3]] for j in range(3)]).tolist()
    _check(len(set(map(tuple, edges))) == 36 and sorted(edges) == sorted([b, a] for a, b in edges),
           "Open clipping body")
    distance = np.einsum("ij,ikj->ik", n, nodes[None] - t[:, :1])
    _check(distance.max() < 1e-8 and np.all((abs(distance) < 1e-8).sum(1) == 4),
           "Non-convex clipping body")
    _, first = np.unique(abs(distance) < 1e-8, axis=0, return_index=True)
    _check(len(first) == 6, "Invalid clipping planes")
    return t, list(zip(n[first], t[first, 0], strict=True))


def _inside(tri, planes, retain_boundary):
    """Intersect a donor with a verified volume by successive half spaces."""
    ring = tri
    for n, origin in planes:
        d = (ring - origin) @ n
        d[abs(d) < 1e-10] = 0
        if (d == 0).all() and retain_boundary:
            return None
        if (d <= 0).all():
            continue
        if (d >= 0).all():
            return None
        output = []
        for j, a in enumerate(d):
            b = d[j - 1]
            if a * b < 0:
                output.append(ring[j-1] + b / (b-a) * (ring[j] - ring[j-1]))
            if a <= 0:
                output.append(ring[j])
        ring = np.asarray(output)
    return ring


def _address(parts, spec, cuts, sockets, *, seated=False):
    pool = {p.key: p for p in parts}
    _check(isinstance(cuts, list) and isinstance(sockets, list) and
           len(pool) == len(parts) and (cuts or sockets), "Empty plan or duplicate part")
    seen = set()
    used = set()
    priority = TopologicalSorter()
    for rule in cuts:
        _check(isinstance(rule, list) and len(rule) in (2, 3) and
               all(isinstance(x, str) for x in rule[:2]) and
               (len(rule) == 2 or rule[2] in ("+x", "-x", "+y", "-y", "+z", "-z")),
               "Expected [lower, upper, optional signed axis]")
        pair = frozenset(rule[:2])
        _check(pair not in seen, "Ambiguous material priority")
        seen.add(pair)
        used.update(pair)
        if len(pair) > 1:
            priority.add(*rule[:2])
    try:
        priority.prepare()
    except CycleError as err:
        raise ValueError("Circular material priority") from err
    solids = set()
    for rule in sockets:
        _check(isinstance(rule, list) and len(rule) == 4 and rule[0] != rule[2] and
               all(isinstance(k, str) for k in rule[::2]) and
               all(type(i) is int for i in rule[1::2]), "Invalid joint")
        _check(frozenset(rule[::2]) not in seen, "Mixed volume and surface priority")
        for key, start in (rule[:2], rule[2:]):
            span = {(key, start+i) for i in range(12)}
            _check(not solids.intersection(span), "Overlapping solid ranges")
            solids.update(span)
        used.update(rule[::2])
    foundation = set(spec.get("foundation", []))
    apron = spec.get("apron", {})
    exclusions = set(apron.get("parts", []))
    exclusions.update(apron.get("following", []))
    for group in apron.get("fittings", []):
        exclusions.update(group["parts"])
    exclusions.update(spec.get("glass", {}))
    if seated:
        # This is not permission to carve a stair, a buried underside or a
        # ramp. One signed, seated foundation loses only a named exterior
        # face. The other member may be an unaltered interior floor finish.
        _check(not sockets and all(len(r) == 3 and r[0] in foundation and
               r[0] != r[1] and r[2] != "-y" for r in cuts), "Invalid seated foundation rule")
        exclusions.update(spec.get("contacts", {}).get("steps", []))
        exclusions.update(p.key for p in parts if p.finish)
        first = spec.get("coplanar") or {}
        exclusions.update(k for r in first.get("cuts", []) for k in r[:2])
        exclusions.update(k for r in first.get("sockets", []) for k in r[::2])
    else:
        exclusions.update(foundation)
    _check(used <= pool.keys() and not exclusions.intersection(used), "Unbound or graded part")
    return {key: pool[key] for key in sorted(used)}


def _seal(pool, source, cuts, sockets, source_ulp):
    h = sha256(json.dumps([source, cuts, sockets], separators=(",", ":")).encode())
    if source_ulp:
        h.update(b"float32:one-local-ulp:8um-cap")
    for key, part in pool.items():
        h.update(json.dumps([key, part.material, part.name, part.finish]).encode())
        for field in ("position", "faces", "normal", "uv", "colors"):
            data = getattr(part, field)
            if data is None:
                h.update(b"-")
                continue
            # Bind vertex channels and indexing as little-endian arrays.
            a = np.asarray(data, dtype="<i8" if field == "faces" else "<f8")
            _check(np.isfinite(a).all(), "Non-finite source")
            h.update(str(a.shape).encode())
            h.update(a.tobytes())
    return h.hexdigest()


def prepare(parts, spec, cuts, sockets=None, *, source_ulp=False):
    """Sign explicit choices. cuts are [under, over, optional signed axis].
    Within one primitive, later faces (e.g. a nosing) precede earlier ones.
    sockets are [part, first triangle, part, first triangle] for two boxes.
    Only opt in to source_ulp when coincident authoring dimensions are known.
    """
    sockets = sockets or []
    source = spec["glb"]["sha256"]
    pool = _address(parts, spec, cuts, sockets)
    _check(type(source_ulp) is bool and (not source_ulp or cuts), "Invalid source precision")
    plan = {"schema": 1, "source": source, "cuts": cuts, "sockets": sockets,
            "seal": _seal(pool, source, cuts, sockets, source_ulp)}
    if source_ulp:
        plan["sourceUlp"] = True
    return plan


def _masks(pool, cuts, sockets, source_ulp):
    masks = defaultdict(lambda: defaultdict(list))
    plan = {frozenset(c[:2]): (i, c) for i, c in enumerate(cuts)}
    counts = [0] * (len(cuts) + len(sockets))
    selected = sorted({k for c in cuts for k in c[:2]})
    for a, i, b, j, direction, opposed, _ in audit([pool[k] for k in selected], source_ulp=source_ulp):
        pair = frozenset((a, b))
        if opposed or pair not in plan:
            continue
        group, rule = plan[pair]
        if len(rule) == 3 and direction != rule[2]:
            continue
        if a != rule[0]:
            a, b, i, j = b, a, j, i
        # Store the actual source triangle. Its projection is evaluated
        # on the lower triangle's own basis during subtraction.
        masks[a][i].append((b, j, pool[b].position[pool[b].faces[j]]))
        counts[group] += 1
    for group, (a, i, b, j) in enumerate(sockets, len(cuts)):
        source, inside_a = _block(pool[a], i)
        target, inside_b = _block(pool[b], j)
        for key, start, faces, planes, other, offset, retain in (
            (a, i, source, inside_b, b, j, False),
            (b, j, target, inside_a, a, i, True),
        ):
            _check(all(((faces - origin) @ n).min() < -1e-9 for n, origin in planes),
                   "Disjoint or merely touching solids")
            for local, face in enumerate(faces):
                ring = _inside(face, planes, retain)
                if ring is not None:
                    masks[key][start + local].append((other, offset, ring))
                    counts[group] += 1
    _check(all(counts), "Rule without a source intersection")
    return masks, counts


def _clip(part, masks):
    fields = ("position", "normal", "uv", "colors")
    additions = {f: [] for f in fields if getattr(part, f) is not None}
    faces, records = [], []
    for index, ids in enumerate(part.faces):
        if index not in masks:
            faces.append(ids)
            continue
        tri = part.position[ids].astype(float)
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])
        axis = int(abs(n).argmax())
        xy = np.delete(tri, axis, axis=1)
        donor = sh.Polygon(xy)
        masks_here = sorted(masks[index], key=lambda m: m[:2])
        projected = [sh.Polygon(np.delete(p, axis, axis=1)) for _, _, p in masks_here]
        remaining = donor.difference(sh.union_all(projected))
        scale = np.linalg.norm(n) / abs(n[axis])
        removed = (donor.area - remaining.area) * scale
        _check(removed > 0, "Vanished intersection")
        cut = sh.get_parts(sh.constrained_delaunay_triangles(remaining))
        # An interpolated knot exactly on a long donor diagonal can differ
        # by a double-precision ulp. Its zero-width strip must never become
        # a visible, reversed triangle when the GPU rounds the three corners.
        cut = cut[sh.area(cut) * scale > 1e-11]
        _check(abs(sh.area(cut).sum() - remaining.area) <= 1e-9, "Lost triangle area")
        inverse = np.linalg.inv(np.column_stack((xy - xy[0], np.ones(3))))
        new = {}
        first = len(faces)
        for t in cut:
            p = sh.get_coordinates(t)[:3]
            weights = np.column_stack((p - xy[0], np.ones(3))) @ inverse
            _check(weights.min() >= -1e-7 and weights.max() <= 1 + 1e-7, "Cut escaped its donor")
            weights = weights.clip(0, 1)
            weights /= weights.sum(1)[:, None]
            xyz = weights @ tri
            cross = np.cross(xyz[1] - xyz[0], xyz[2] - xyz[0])
            gpu = xyz.astype("<f4").astype(float)
            _check(np.cross(gpu[1]-gpu[0], gpu[2]-gpu[0]) @ cross > 0, "Unsafe float32 triangle")
            if cross @ n < 0:
                weights = weights[::-1]
                p = p[::-1]
            row = []
            for pt, w in zip(p, weights, strict=True):
                if w.max() > 1 - 1e-12:
                    row.append(int(ids[w.argmax()]))
                    continue
                key = tuple(pt)
                if key not in new:
                    new[key] = len(part.position) + len(additions["position"])
                    for field, values in additions.items():
                        x = w @ getattr(part, field)[ids]
                        if field == "normal":
                            length = np.linalg.norm(x)
                            _check(length > 1e-8, "Invalid interpolated normal")
                            x /= length
                        values.append(x)
                row.append(new[key])
            _check(len(set(row)) == 3, "Collapsed remnant")
            r = row.index(min(row))
            faces.append(row[r:] + row[:r])
        faces[first:] = sorted(faces[first:])
        records.append([index, first, len(faces) - first, round(float(removed), 10),
                        [[a, b] for a, b, _ in masks_here]])
    _check(faces, "Would retire a whole registered part")
    vertices = {k: np.vstack([getattr(part, k), v]) for k, v in additions.items() if v}
    out = replace(part, faces=np.array(faces, dtype=np.int32), **vertices)
    return out, {"inputFaces": len(part.faces), "outputFaces": len(faces), "material": part.material,
                 "removedM2": round(sum(t[3] for t in records), 8), "faces": records}


def _render(parts, plan, pool):
    masks, counts = _masks(pool, plan["cuts"], plan.get("sockets", []), plan.get("sourceUlp", False))
    result, records = [], {}
    for part in parts:
        if part.key in masks:
            part, records[part.key] = _clip(part, masks[part.key])
        result.append(part)
    return result, {"source": plan["source"], "seal": plan["seal"], "counts": counts, "parts": records}


def resolve(parts, spec):
    """Return render-only parts and an auditable mapping to the source faces."""
    plan = spec.get("coplanar")
    if plan is None:
        return parts, {}
    _check(isinstance(plan, dict) and set(plan) - {"sourceUlp"} == {"schema", "cuts", "sockets", "source", "seal"}
           and type(plan["schema"]) is int and plan["schema"] == 1, "Invalid surface plan")
    cuts, sockets = plan["cuts"], plan["sockets"]
    source_ulp = "sourceUlp" in plan
    _check(not source_ulp or (plan["sourceUlp"] is True and cuts), "Invalid source precision")
    pool = _address(parts, spec, cuts, sockets)
    source = spec["glb"]["sha256"]
    _check(plan["source"] == source and plan["seal"] == _seal(pool, source, cuts, sockets, source_ulp),
           "Changed source or clipping rule")
    return _render(parts, plan, pool)


def _seated_seal(pool, spec, cuts):
    pose = spec.get("pose")
    _check(isinstance(pose, list) and len(pose) == 4 and
           all(type(v) in (int, float) and np.isfinite(v) for v in pose), "Missing seated pose")
    binding = ["seated", spec["glb"]["sha256"], pose, sorted(set(spec["foundation"]) & pool.keys())]
    return _seal(pool, binding, cuts, [], False)


def prepare_seated(parts, spec, cuts):
    """Sign spec["coplanarSeated"] from the actual post-grade vertex arrays."""
    pool = _address(parts, spec, cuts, [], seated=True)
    return {"schema": 1, "stage": "seated", "source": spec["glb"]["sha256"],
            "cuts": cuts, "seal": _seated_seal(pool, spec, cuts)}


def resolve_seated(parts, spec):
    """Render-only subtraction after final seating. Never feed back to contact."""
    plan = spec.get("coplanarSeated")
    if plan is None:
        return parts, {}
    _check(isinstance(plan, dict) and set(plan) == {"schema", "stage", "cuts", "source", "seal"}
           and type(plan["schema"]) is int and plan["schema"] == 1 and plan["stage"] == "seated",
           "Invalid seated plan")
    pool = _address(parts, spec, plan["cuts"], [], seated=True)
    _check(plan["source"] == spec["glb"]["sha256"] and
           plan["seal"] == _seated_seal(pool, spec, plan["cuts"]), "Changed seated geometry or pose")
    return _render(parts, plan, pool)
