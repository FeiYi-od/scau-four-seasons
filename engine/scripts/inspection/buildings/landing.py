# SPDX-License-Identifier: GPL-3.0-only
"""Resolve a requested entrance on its actual contact surface after quantization."""
import gzip
from functools import lru_cache

import numpy as np

from inspection.districts.seams import decode
from inspection.shells import unpack
from .source import ROOT, body, read, require


@lru_cache(maxsize=4)
def installed(path):
    atlas = read(ROOT/"content/campus/atlas.json")
    ref = next(row for row in atlas["layers"] if row["path"] == path)
    return unpack(gzip.decompress(body(ROOT/"public"/path, ref)))


def apron(key, parcel):
    ledger, raw = installed("campus/sitefit.bin.gz")
    name = "sitefit-"+key+"-floor"
    a = next((q for q in ledger["fit"]["aprons"] if q["id"] == key), None)
    require(a and "campus.plot."+parcel in a["hosts"] and name in ledger["supports"],
            "Paving host changed: "+key)
    offset, pieces = 0, []
    for i, j, kind, n, *_ in ledger["pages"]:
        if kind == name:
            pieces.append(decode(raw[offset:offset+18*n], n, i, j))
        offset += n*18
    require(sum(map(len, pieces)) == a["contacts"], "Incomplete approach "+key)
    return np.concatenate(pieces)


def project(t, target, tolerance=.12):
    """Check the centre and a standing disc against real upward triangles only."""
    coords = np.asarray(t, float)
    x, y, z = target
    plane = coords[:, :, [0, 2]] - [x, z]
    live = ((plane.max(axis=1) >= -.3) & (plane.min(axis=1) <= .3)).all(axis=1)
    q = plane[live]
    require(len(q), "The planned arrival misses the declared support")
    matrix = np.concatenate((q, np.ones((*q.shape[:2], 1))), axis=2)
    require((np.linalg.det(matrix) < -1e-9).all(), "Arrival needs upward triangles")
    theta = np.arange(8)*np.pi/4
    foot = np.vstack(([0., 0.], .29*np.column_stack((np.cos(theta), np.sin(theta)))))
    bary = np.column_stack((foot, np.ones(len(foot)))) @ np.linalg.inv(matrix)
    y_hits = (bary @ coords[live, :, 1:2])[:, :, 0]
    found = (bary >= -1e-7).all(axis=2) & (abs(y_hits-y) < tolerance)
    require(found.any(axis=0).all(), "Arrival over a void, wrong floor or insufficient clearance")
    heights = np.where(found, y_hits, -np.inf).max(axis=0)
    require(np.ptp(heights) < .09, "Arrival on a step edge")
    return [x, round(float(heights[0]), 4), z]


def settle(spec, target, header, bodies):
    support = spec.get("support")
    if not support:
        return target
    if support.startswith("frontage:"):
        t = apron(support.split(":", 1)[1], spec["parcel"])
    else:
        key = "buildings-"+spec["asset"]+"-"+support
        require(key in header["supports"], "No source landing "+key)
        t = np.concatenate([decode(data, n, i, j)
                            for (i, j, kind, n, *_), data in zip(header["pages"], bodies, strict=True)
                            if kind == key])
    return project(t, target)
