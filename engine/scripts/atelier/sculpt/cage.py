# SPDX-License-Identifier: MIT
"""Create the four morph-compatible WSFC geometry blocks in runtime order."""

import json
import math
import struct
from pathlib import Path

import numpy as np
from fit import fit
from refit import ear_map, headroom, refine_pattern, scan
from topology import Source, line

FORMS = ("qiao", "lin", "ning", "jun")


def check_landmarks(guide: dict, indices: dict, remap: dict) -> None:
    # The viewer resolves the original OBJ indices *after* the face cut.
    # Checking only array bounds would silently accept a swapped anchor.
    ids = [row[0] for feature in ("profile", "jaw") for row in guide[feature]]
    if len(set(ids)) != len(ids) or set(indices) != {str(i) for i in ids}:
        raise ValueError(f"Landmarks disagree with {guide['file']}")
    for i in ids:
        j = indices[str(i)]
        if type(j) is not int or remap.get(i) != j:
            raise ValueError(f"{guide['file']}: landmark {i} maps to {remap.get(i)}, expected {j}")


def shape(form: int, guide: dict, indices: dict, sources: tuple[Source, Source]):
    n = form % 2
    w, order, quads, lids, lip, neck, blink = fit(form, guide, sources[n])
    P = np.c_[w[order], blink[order, 1:]]
    categories = [0] * len(P)
    remap = {i: j for j, i in enumerate(order)}
    check_landmarks(guide, indices, remap)
    # Tag every variant using the same reference topology. Lids use
    # 10..15, lips 20..36 and the seven neck bands 40..46.
    v, _, edge, mirror = sources[0]
    for k, j in enumerate([455, 466, 467, 468, 474, 520, 537]):
        ring = line(j, next(i for i in edge[j] if v[i, 0] > 0), edge)
        for i, idx in enumerate(ring):
            categories[remap[idx]] = 20 + k + (10 if 11 < i < 27 else 0)
    for i, idx in enumerate(line(509, next(i for i in edge[509] if v[i, 0] > 0), edge)):
        categories[remap[idx]] = 22 + (10 if 11 < i < 27 else 0)
    for k, (a, b) in enumerate([(6785, 6784), (11465, 11466), (6787, 6786)]):
        for j, i in enumerate(line(a, b, edge)):
            for idx in [i, mirror[i]]:
                categories[remap[idx]] = 10 + k + (3 if 7 < j < 21 else 0)
    neck_width, front, back, left, right = guide["neck"]
    rad = (neck_width + right - left) / 4 / guide["pixelsPerMm"]
    depth = (back - front) * 0.5 / guide["pixelsPerMm"]
    axis = (guide["centres"][2] - (back + front) * 0.5) / guide["pixelsPerMm"]
    rings = [line(j, next(i for i in edge[j] if v[i, 0] > 0), edge) for j in [787, 791, 797, 803]]

    def collar(j, k):
        t = k * math.pi * 2 / len(neck)
        u = math.cos(t)
        side = math.sin(t)
        f = (1 - u) * 0.5
        x = side * rad * (1 + [0.01, -0.018, -0.018, -0.012, 0, 0.04, 0.11][j])
        z = axis + (5 - j * 1.6) + u * (depth + 3 + j * 0.91)
        y = [-104, -111, -118, -124, -134, -148, -170][j] + [42, 34, 27, 20, 14, 6, 0][j] * f
        if j < 3:
            # Use the oblique mandibular loop before blending to the
            # nape ellipse. Never let the first band turn up into the jaw.
            a = rings[0][k]
            start = list(edge[a] - set(rings[0]) - set(rings[1]))
            if start:
                px, py, pz = w[start[0]]
                e = [0.22, 0.54, 0.81][j]
                y = min(y, py - 5 - 6 * j)
                x = px * (1 - e) + x * e
                z = (pz - 3 - j * 3) * (1 - e) + z * e
        return [x, y, z]

    for k, ring in enumerate(rings):
        if len(ring) != len(neck):
            raise ValueError("Unequal neck ring sizes")
        for a, i in enumerate(ring):
            P[remap[i], :3] = collar(k, a)
            categories[remap[i]] = 40 + k
    pts = list(P)
    faces = [[remap[x] for x in q] for q in quads]

    def append(p, category):
        pts.append(p)
        categories.append(category)
        return len(pts) - 1

    for s, loop in zip([1, -1], lids, strict=True):
        # Curved eye surface under the moving tarsal edge. Keep the limbus
        # separate from the eyelids so gaze doesn't distort the skin.
        apex = np.array([(31 + n) * s, -0.6, 15.68 + n * 0.85, 0, 0])
        prev = None
        for j in range(4):
            t = j / 4
            row = []
            for k in loop:
                p = P[remap[k]].copy()
                p[3:] = 0
                q = p * (1 - t) + apex * t
                q[2] += 0.022 * ((q[0] - p[0]) * (apex[0] - q[0]) + (q[1] - p[1]) * (apex[1] - q[1]))
                row.append(append(q, 1))
            if j:
                for k, b in enumerate(row):
                    face = [prev[k], prev[k - 1], row[k - 1], b]
                    faces.append(face if s > 0 else face[::-1])
            prev = row
        c = append(apex, 1)
        for j, b in enumerate(prev):
            face = [b, prev[j - 1], c]
            faces.append(face if s > 0 else face[::-1])
    # Inner labial shadow, never a floating painted ellipse.
    centre = np.mean(w[lip], 0)
    centre[2] -= 6
    c = append([*centre, 0.0, 0.0], 2)
    mouth = [append(P[remap[i]], 2) for i in lip]
    for j, b in enumerate(mouth):
        faces.append([b, mouth[j - 1], c])
    # The four retained loops and three extensions form seven neck bands.
    # The last three must remain at the tail of every packed form.
    prev = [remap[i] for i in neck]
    for j in (1, 2, 3):
        row = []
        for k, vertex in enumerate(neck):
            p = P[remap[vertex]].copy()
            p[:3] = collar(j + 3, k)
            row.append(append(p, 43 + j))
        for k, b in enumerate(row):
            faces.append([prev[k], prev[k - 1], row[k - 1], b])
        prev = row
    # CCW perimeters for all surfaces. Repeated final edge encodes a triangle.
    return (
        np.array(pts),
        np.array(categories, dtype="u1"),
        np.array([q + [q[-1]] * (4 - len(q)) for q in faces], dtype="<u2"),
        order,
    )


def geometry(art: Path, contours: dict, landmarks: dict, sources: tuple[Source, Source]) -> bytes:
    """Construct the neutral cages. The Node pigment pass upgrades v4 to v6."""
    sections = [scan(i, contours[key]) for i, key in enumerate(FORMS[:2])]
    forms = []
    for form, name in enumerate(FORMS):
        guide = json.loads((art / f"{name}.guides.json").read_bytes())
        if guide["file"] != f"{name}.png":
            raise ValueError(f"Unexpected artwork for {name}")
        points, tags, quads, order = shape(form, guide, landmarks, sources)
        if form == 0:
            reference = order, tags, quads
            ears = ear_map(order, sources[0].mirror, sources[0].edges)
            pattern = refine_pattern(points, tags, quads, ears)
        elif any(not np.array_equal(a, b) for a, b in zip(reference, (order, tags, quads), strict=True)):
            raise ValueError(f"Source topology changed for {name}")
        points, tags, faces = headroom(points, tags, form, pattern, sections[form % 2])
        if form == 0:
            labels, indices = tags, faces
        elif not np.array_equal(labels, tags) or not np.array_equal(indices, faces):
            raise ValueError(f"Refined topology changed for {name}")
        forms.append(points)

    if indices.max() >= len(labels):
        raise ValueError("Invalid face index")
    data = bytearray(struct.pack("<4sHHH", b"WSFC", 4, len(labels), len(indices)))
    for points in forms:
        # XYZ in 0.01 mm, followed by the two eyelid deltas in 0.1 mm.
        positions = np.round(points[:, :3] * 100)
        if not np.isfinite(points).all() or positions.min() < -32768 or positions.max() > 32767:
            raise ValueError("Position out of range")
        data += positions.astype("<i2").tobytes()
        data += np.clip(np.round(points[:, 3:] * 10), -127, 127).astype("i1").tobytes()
    data += labels.tobytes()
    data += indices.tobytes()
    return bytes(data)
