# SPDX-License-Identifier: GPL-3.0-only
"""Call fit(parts, ground, spec) once on the original loaded parts before adapt.

The two authored frontage modules retain the original local frame. Their
part keys, contact roles and old 3.2 cuts remain valid after the stair repair.
"""
from dataclasses import replace

import numpy as np

from . import ys002, ys008, ys008_repair
from .source import require


def _shenyuan(part):
    before = part.triangles
    faces, source = ys008_repair.repair_with_source(part.node, part.primitive, before)
    if faces is before:
        return part
    require(part.colors is None and part.uv is not None, "Review YS-008 material attributes")
    uv = ys008_repair.repair_uv(before, part.uv[part.faces], faces, source)
    normals = np.cross(faces[:, 1]-faces[:, 0], faces[:, 2]-faces[:, 0])
    lengths = np.linalg.norm(normals, axis=1)
    require(lengths.min() > 1e-10, "Collapsed YS-008 component "+part.key)
    normals /= lengths[:, None]
    return replace(part, position=faces.reshape(-1, 3),
                   normal=np.repeat(normals, 3, axis=0), uv=uv.reshape(-1, 2),
                   faces=np.arange(len(faces)*3, dtype=np.int32).reshape(-1, 3))


def fit(parts, ground, spec):
    if spec["id"] == "YS-002":
        return ys002.fit(parts, ground, spec)
    if spec["id"] != "YS-008":
        return parts
    require(spec["glb"]["sha256"] == ys008_repair.SOURCE_SHA256, "Review YS-008 registration")
    fixed = [_shenyuan(p) for p in parts]
    require(sum(a is not b for a, b in zip(parts, fixed, strict=True)) == 8,
            "Incomplete YS-008 repair")
    from . import facade, ys008_nosings
    fixed = [facade.edit(ys008_nosings, p) if p.key in ("4.3", "4.4") else p for p in fixed]
    return ys008.fit(fixed, ground, spec)
