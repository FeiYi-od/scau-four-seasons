# SPDX-License-Identifier: GPL-3.0-only
"""宁荫湖西步桥 693383709. One saddle, a wheeling strip and four stair runs.

bridge.install fixes the arch plan. The later terrain bake draped the
first four western stones down to the water. Sample the live WSP, including
its join with the paved bed, instead of imposing the original Blender Z.
"""
from collections import defaultdict
from hashlib import sha256

import numpy as np

from street_clearance import constraints

X, Z = -576.812, -335.4524
A = 15.29
LANE, HALF, MEDIAN = .951, 1.361 / 2, .273
WEST, EAST = -594, -560  # first whole ground columns outside both springings
PAGES = {
    "6ba5be77c2a2c5c2", "7b8e5a43d92c0c1e", "bbfe9f69c04a8e1c",
    "6bac425436d77ad5", "d81a5173d1e25ecb",
}
ANCHOR = ["7b8e5a43d92c0c1e", 24, 922, 1189]


def faces(site):
    """Collect upward cuts by width, material and page. Bind original local
    coordinates, not capture indices (a local survey has different indices)."""
    members = defaultdict(list)
    signature = {}
    for i, (page, chunk, band, fragment, *_) in enumerate(site.blocks):
        if page not in PAGES:
            continue
        rows = site.faces[site.rows(i)]
        p = rows["p"].astype(float)
        v = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        width = np.ptp(p[:, :, 2], axis=1)
        cx, _, cz = p.mean(axis=1).T
        for j in np.flatnonzero((v[:, 1] > .0008) & (abs(cx-X) < 29) & (abs(cz-Z) < 1.7)):
            ink = bytes(rows["ink"][j]).hex()
            if abs(width[j]-2*HALF) < .006 and ink in ("cfbfac00", "c6c7bf00"):
                label = "step"
            elif abs(width[j]-2*MEDIAN) < .005 and ink == "cfbfac00":
                label = "track"
            elif band == 0 and ink == "d8ceba00":
                label = "bed"
            else:
                continue
            idx = int(site.start[i]+j)
            ordinal = int(site.ids[idx])
            if ordinal != int(rows["face"][j]):
                raise ValueError("derived bridge face")
            members[label].append(p[j])
            local, colour = site.sample(i, idx)
            signature[page, chunk, fragment, ordinal] = colour + local
    stamp = sha256(repr(sorted(signature.items())).encode("ascii")).hexdigest()
    if (stamp != "87c4374c785f2d93d2eec2da4171ec5cf06a52c37c804b4702c387cb1271f444"
            or {k: len(v) for k, v in members.items()} != {"bed": 100, "step": 272, "track": 720}):
        raise ValueError("changed Ningyin bridge " + stamp)
    return {k: np.array(pts) for k, pts in members.items()}


def stones(caps):
    """Match the actual four slab corners on both stairs of each half arch."""
    bounds = np.c_[caps[:, :, 0].min(1), caps[:, :, 0].max(1)]
    slabs = []
    for side in (-1, 1):
        for i in range(34):
            a, b = np.sort(X + side * A * np.arccos(2*np.array([i, i+1])/34-1) / np.pi)
            at = caps[np.max(abs(bounds-[a, b]), axis=1) < .003]
            pair = []
            for edge in (-1, 1):
                t = at[(at[:, :, 2].mean(1)-Z)*edge > 0]
                if len(t) != 2:
                    raise ValueError("missing Ningyin stone")
                q = np.unique(t.reshape(-1, 3), axis=0)
                up = np.array([[x, Z+edge*LANE+d] for x in (a, b) for d in (-HALF, HALF)])
                dist = np.max(abs(q[:, None, ::2]-up), axis=2)
                if np.any(dist.min(1) > .003) or np.any(dist.min(0) > .003):
                    raise ValueError("altered Ningyin stone corners")
                pair.append(np.array([q[dist.argmin(1) == j].mean(0) for j in range(4)]))
            slabs.append(((a+b)/2, *pair))
    return sorted(slabs, key=lambda t: t[0])


def top(p, x, z):
    a, d, e = p[:, 0], p[:, 1]-p[:, 0], p[:, 2]-p[:, 0]
    h = np.array([x, 0, z])-a
    det = d[:, 2]*e[:, 0] - d[:, 0]*e[:, 2]
    u = (h[:, 2]*e[:, 0] - h[:, 0]*e[:, 2])/det
    v = (d[:, 2]*h[:, 0] - d[:, 0]*h[:, 2])/det
    take = (u >= -.00001) & (v >= -.00001) & (u+v <= 1.00001)
    return (a[:, 1]+d[:, 1]*u+e[:, 1]*v)[take].max(initial=-np.inf)


def deck(site, parts):
    # Retain the ~54 cm track. Blend the step noses into its two edges,
    # leaving the middle of each broad stair at that stone's own height.
    zz = np.round([Z-1.6, Z-LANE, -336, Z-MEDIAN, Z+MEDIAN, Z+round(2*MEDIAN, 2), -334, Z+1.6], 2)
    stations = []

    def add(x, north, south, lip=-np.inf):
        y = np.array([north]*3 + [top(parts["track"], x, Z)]*2 + [south]*3)
        bed = [top(parts["bed"], x, z) for z in zz]
        stations.append((x, np.maximum(np.maximum(y, bed), lip)))

    slabs = stones(parts["step"])
    for x, north, south in slabs:
        add(x, north[:, 1].mean(), south[:, 1].mean())
    for _, north, south in slabs[:4]:
        # The transverse riser is the high point of the descending saddle.
        a, b = north[:2, 1].mean(), south[:2, 1].mean()
        add(north[:2, 0].mean(), a, b, (a+b)/2)
    _, north, south = slabs[-1]
    a, b = north[2:, 1].mean(), south[2:, 1].mean()
    add(X+A, a, b, (a+b)/2)
    q = parts["track"].reshape(-1, 3)
    first = q[q[:, 0] < X-A+1.6]
    add(first[first[:, 1].argmax(), 0], -np.inf, -np.inf)
    add(X, -np.inf, -np.inf, top(parts["track"], X, Z))

    # Tie both ends to unchanged ground, rounding up by less than 1 cm.
    f = site.meta["frame"]
    for x in (WEST, EAST):
        k = (x-f["x"])//2 + ((zz-f["z"])//2).astype(int)*f["cols"]
        t = (zz%2)/2
        grade = (1-t)*site.grid[k] + t*site.grid[k+f["cols"]]
        stations.append((x, np.ceil(grade-1e-6)*.01))
    ribbons = [[[x, y, z] for y, z in zip(heights, zz)] for x, heights in sorted(stations)]
    tri = []
    for u, v in zip(ribbons, ribbons[1:]):
        for a, b, c, d in zip(u, u[1:], v, v[1:]):
            tri.extend([[a, b, c], [c, b, d]])
    return np.round(tri, 3)


def trim(site, mesh):
    """Remove only the dry grid peaks which protrude through the stones.

    On each triangle intersection, use the extrema of the affine height
    difference and the minimum-norm correction at that constraint. Wet
    neighbours and approach edges are pinned. Verify again after packing.
    """
    f = site.meta["frame"]
    c = f["cols"]
    cells = []
    for z in range(-338, -332, 2):
        for x in range(WEST, EAST, 2):
            k = (z-f["z"])//2*c + (x-f["x"])//2
            cells.extend([[k, k+c, k+1], [k+1, k+c, k+c+1]])
    cells = np.array(cells)
    xx, zz = f["x"] + 2*(cells % c), f["z"] + 2*(cells//c)
    bed = np.stack((xx, site.grid[cells]*.01, zz), axis=2)
    src = np.rint(mesh*100)*.01
    xz, dy, j = constraints(src, bed)
    take = dy > 1e-6
    xz, dy, j = xz[take], dy[take], j[take]
    t = bed[j][:, :, [0, 2]]
    uv = np.einsum("nk,nkj->nj", xz-t[:, 0], np.linalg.inv(t[:, 1:]-t[:, :1]))
    w = np.clip(np.c_[1-uv.sum(1), uv], 0, 1)
    w *= (t[:, :, 0] > WEST) & (t[:, :, 0] < EAST) & np.isin(t[:, :, 1], [-336, -334])
    den = np.sum(w*w, axis=1)
    if np.any(den < 1e-5):
        raise ValueError("conflict at a pinned Ningyin abutment")
    nodes, hits = np.unique(cells, return_inverse=True)
    correction = np.zeros(len(nodes))
    np.maximum.at(correction, hits.reshape(cells.shape)[j], (dy[:, None]+.003)*w/den[:, None])
    delta = np.ceil(correction*100).astype(int)
    bed[:, :, 1] -= delta[hits.reshape(cells.shape)]*.01
    if delta.max() > 43 or constraints(src, bed)[1].max() > 1e-6:
        raise ValueError("changed dry bridge grade")
    return [[int(k), int(site.grid[k]), int(site.grid[k]-d)] for k, d in zip(nodes, delta) if d]


def crossing(site):
    if site.meta["frame"]["cell"] != 2:
        raise ValueError("unexpected Ningyin terrain resolution")
    mesh = deck(site, faces(site))
    return dict(host="campus.landmark.ningyin", key="693383709",
                source="src/campus/bridge.py#install", anchor=ANCHOR,
                triangles=mesh.tolist(), coarse=trim(site, mesh))
