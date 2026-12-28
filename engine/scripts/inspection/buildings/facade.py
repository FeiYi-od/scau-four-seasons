# SPDX-License-Identifier: GPL-3.0-only
"""Source-local facades and stairs. Fitting precedes placement, contacts and painting."""
from dataclasses import replace

import numpy as np

from . import hs031, hs032_fit, hs042, ls017_fit, ss003_fit, yanshan_fit
from .source import Part, require

RECIPES = {
    "HS-031": hs031,
    "HS-032": hs032_fit,
    "HS-042": hs042,
    "LS-017": ls017_fit,
    "SS-003": ss003_fit,
}


def face_normals(t, label):
    normal = np.cross(t[:, 1]-t[:, 0], t[:, 2]-t[:, 0])
    size = np.linalg.norm(normal, axis=1)
    require(np.isfinite(t).all() and np.all(size > 1e-11), "Collapsed face in "+label)
    return np.repeat((normal/size[:, None])[:, None, :], 3, axis=1)


def edit(module, part):
    old = part.triangles
    n, p = part.node, part.primitive
    if module is hs042 and (n, p) == (9, 3):
        return hs042.roof(part)
    weights = uv = None
    if hasattr(module, "repair_with_source"):
        t, parent, *attrs = module.repair_with_source(n, p, old)
        if attrs:
            weights, = attrs
    else:
        t = module.repair(n, p, old)
        if not len(t):
            return None
        if module is hs042 and (n, p) in hs042.KEEP:
            parent = np.concatenate([np.arange(a, b) for a, b in hs042.KEEP[n, p]])
        else:
            parent = np.arange(len(t))
        if hasattr(module, "uv"):
            uv = module.uv(n, p, t)
    if uv is None and (t is old or np.array_equal(old, t)):
        return part
    require(len(t) and len(t) == len(parent), "Untraceable stair correction "+part.key)
    if weights is not None:
        require(weights.shape == (len(t), 3, 3) and np.allclose(weights.sum(axis=2), 1),
                "Bad source weights "+part.key)

    def attributes(src):
        if src is None:
            return None
        require(parent.min() >= 0 and parent.max() < len(old), "Source triangle missing "+part.key)
        values = src[part.faces[parent]]
        if weights is not None:
            values = weights @ values
        return values.reshape(-1, values.shape[-1])

    normal = face_normals(t, part.key)
    # Keep authored corner normals on untouched faces, including smooth trim.
    keep = np.flatnonzero(parent < len(old))
    fixed = keep[np.all(t[keep] == old[parent[keep]], axis=(1, 2))]
    normal[fixed] = part.normal[part.faces[parent[fixed]]]
    return replace(part, position=t.reshape(-1, 3), normal=normal.reshape(-1, 3),
                   uv=attributes(part.uv) if uv is None else uv.reshape(-1, 2),
                   colors=attributes(part.colors),
                   faces=np.arange(t.size//3, dtype=np.int32).reshape(-1, 3))


def fit(parts, ground, spec):
    module = RECIPES.get(spec["id"])
    if not module:
        return yanshan_fit.fit(parts, ground, spec)
    if hasattr(module, "SOURCE"):
        require(module.SOURCE == spec["glb"]["sha256"], "Review threshold source")
    return [out for p in parts if (out := edit(module, p)) is not None]


def stairs(model):
    """Give new exterior runs and shoulders their own spans in the registry."""
    module = RECIPES.get(model.spec["id"])
    if not hasattr(module, "extra"):
        return
    for label, index, kind, t in module.extra():
        raw = model.source.gl["materials"][index]
        normals = face_normals(t, label)
        uv = None
        if "Texture" in str(raw):
            axis = np.argmax(np.abs(normals), axis=-1)
            x, y, z = np.moveaxis(t, -1, 0)
            uv = np.stack((np.where(axis == 0, -z, x), np.where(axis == 1, z, -y)), -1)
            uv = uv.reshape(-1, 2)*.5
        item = Part("entry", label, label, index, t.reshape(-1, 3), normals.reshape(-1, 3),
                    uv, np.arange(t.size//3, dtype=np.int32).reshape(-1, 3))
        yield item, kind
