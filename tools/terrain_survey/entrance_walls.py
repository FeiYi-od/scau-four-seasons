# SPDX-License-Identifier: GPL-3.0-only
"""Pair a shifted stair/ramp abutment with the existing collision triangles.

The active ordinal refers to the installed contact page after earlier
cuts (never to a Blender triangle ordinal). Bounds, winding and ownership
must stay the same. All dimensions below use world centimetres.
"""

import numpy as np
import lecture_steps
from survey import read


def wall_plan(capture, sources):
    updates = [(kind, item) for kind, rows in sources for item in rows]
    if not updates:
        return []
    pages = {}
    offset = 0
    for key, count, family, load_bearing in read(capture / "active.json"):
        if not load_bearing and (family == "wall-built" or
                                 (key in lecture_steps.LEGACY and family in ("wall-urban", "wall-urban_near"))):
            if key in pages:
                raise ValueError(f"ambiguous entrance wall {key}")
            pages[key] = (offset, count)
        offset += count
    mesh = np.memmap(capture / "active.bin", mode="r", dtype="<f4").reshape(-1, 9)
    if len(mesh) != offset:
        raise ValueError("incomplete wall capture")
    edits = {}
    for kind, (page, index, expected, target) in updates:
        base, size = pages[page]
        if not 0 <= index < size or len(expected) != 9 or len(target) != 9:
            raise ValueError(f"unknown wall ordinal {page}/{index}")
        old = np.rint(mesh[base + index].astype(float) * 100).astype(int)
        new = np.asarray(target)
        lecture = page in lecture_steps.LEGACY
        if lecture:
            matches = kind == lecture_steps.KIND and np.array_equal(new, old+np.tile(lecture_steps.SHIFT, 3))
        else:
            matches = kind != lecture_steps.KIND and np.array_equal(new.reshape(3, 3)[:, ::2], old.reshape(3, 3)[:, ::2])
        if (
            not np.array_equal(old, expected)
            or not np.issubdtype(new.dtype, np.integer)
            or not matches
            or np.max(abs(new - old)) > 125
        ):
            raise ValueError(f"stale or displaced abutment {page}/{index}")
        if np.array_equal(old, new):
            continue
        block = edits.setdefault(page, {})
        if index in block:
            raise ValueError(f"two entrance owners for {page}/{index}")
        block[index] = [int(index), kind, old.tolist(), (new if lecture else new[1::3]).astype(int).tolist()]
    return [
        [page, pages[page][1], [block[i] for i in sorted(block)]] for page, block in sorted(edits.items())
    ]


def validate_cut(site, block, part, ink, new, shift):
    """Require a unilateral cut with measured wall contacts on this ramp."""
    if (
        ink not in ([114, 117, 117, 5], [174, 172, 163, 0])
        or not part.get("fillCM")
        or not part.get("walls")
        or shift.min() < -1.06
        or shift.max() > 0
    ):
        raise ValueError("unbound ramp cut")
    _, x, y, z, scale, *_ = site.frames[block]
    pos = np.asarray(new).reshape(3, 3) * scale + [x, y, z]
    edges = np.array([w[3] for w in part["walls"]]).reshape(-1, 3) * 0.01
    distance = np.linalg.norm(pos[:, None, ::2] - edges[None, :, ::2], axis=2).min(1)
    if distance.max() > 6:
        raise ValueError("cut lies outside measured abutments")
