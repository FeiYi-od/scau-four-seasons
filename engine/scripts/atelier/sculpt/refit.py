# SPDX-License-Identifier: MIT
# Adaptive remeshing in the authoring step; a cut edge always belongs to
# both adjacent faces. Only the cranium and sparsely sampled silhouette
# are refined. The eyelid, muzzle and topology of all joints stay intact.
import math

import numpy as np
from scipy.interpolate import LinearNDInterpolator, PchipInterpolator
from scipy.sparse import coo_matrix
from topology import line

# Three extra 42-vertex bands are reserved at the end of the cage.
NECK_TAIL = 3 * 42


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def bell(x):
    return np.exp(-x * x)


def lobe(x, y, a, b):
    return bell(x / a) * bell(y / b)


def scan(side, guide):
    def pchip(x, y):
        j = np.argsort(x)
        return PchipInterpolator(x[j], y[j])

    def section(key, i):
        x, y, s = guide[key]
        row, a, b = np.transpose(guide["rows"][i])
        return (pchip((y - row) / s, (x - a) / s), pchip((y - row) / s, (b - x) / s))

    f1, f2 = section("front", 0)
    t, b = section("profile", 2)
    b1, b2 = section("rear", 3)
    # Fit an ellipsoidal section to the four projections in millimetres.
    # Above the ear only. Below it the rear and frontal contours include
    # the helix and individual necks, neither of which belong to the skull.
    y = np.arange(-118, 111, 1, dtype=float)
    u = np.clip(y, -108, 106)
    half = 0.25 * (f1(u) + f2(u) + b1(u) + b2(u))
    pen = np.array(guide["noEar"])
    _, cy, s = guide["front"]
    noears = pchip((cy - pen[:, 0]) / s, pen[:, 1] / s)
    zf = t(np.clip(u, -104, 106))
    zb = -b(np.clip(u, -85, 106))
    half = half * ease(y, 10, 25) + noears(np.clip(y, -95, 30)) * (1 - ease(y, 10, 25))

    # Smooth the antialiasing and background outline, preserve the front
    # projection of nose and lips by measuring those on a finer grid.
    def fair(v):
        return np.convolve(np.pad(v, (4, 4), mode="edge"), np.array([1, 2, 3, 4, 5, 4, 3, 2, 1]) / 25, "valid")

    zf = zf * ease(y, 6, 14) + (31.65 - 1.55 * side) * (1 - ease(y, 6, 14))
    # The pole of a smooth skull tends to a point. Fit squared radii,
    # which are differentiable at the pole.
    w = fair(half)
    z0 = fair((zf + zb) * 0.5)
    length = fair((zf - zb) * 0.5)
    end = 108.1 + 0.2 * side
    return tuple(PchipInterpolator(y, z) for z in (w**2, z0, length**2)) + (end,)


# The source has a 24-knot ear attachment and 313 interior samples per
# side. Rebuild all 313 as an editable concha, helix and ear lobe while
# keeping exactly the original attachment perimeter and named landmarks.
def ear_map(order, mirror, edges):
    side = set(range(12011, 12143)) | set(range(12163, 12368))
    rim = line(12364, 12353, edges)
    available = sorted(side - set(rim))
    if len(rim) != 24 or len(available) != 313:
        raise ValueError("Pinna attachment loop changed")
    for k, idx in [(4 * 24 + 5, 12038), (6 * 24 + 2, 12046), (6 * 24 + 11, 12093), (10 * 24 + 18, 12199)]:
        j = available.index(idx)
        available[j], available[k] = available[k], available[j]
    lookup = {i: j for j, i in enumerate(order)}
    tab = np.array(rim + available)
    flip = mirror[tab]
    return [np.array([lookup[k] for k in u]) for u in (tab, flip)]


def pinna(W, faces, ears, n):
    # Profile landmarks travel from the attached upper root over the
    # top, around the free posterior edge and lobe, then over the tragus.
    ring = np.array(
        [
            [73.7, 4.7, -70.3],
            [76.4, 6.8, -74.9],
            [78.4, 7.25, -79.6],
            [80.4, 6.1, -84.1],
            [82.4, 3.7, -88.6],
            [83.95, -0.2, -92.1],
            [84.93, -5.3, -94.3],
            [85.44, -11.33, -95.1],
            [84.88, -18.66, -94.6],
            [83.08, -25.66, -92.4],
            [80.93, -31.4, -89.76],
            [78.51, -36.25, -86.72],
            [76.33, -40.8, -82.85],
            [74.59, -45.05, -78.9],
            [72.23, -47.35, -74.32],
            [69.03, -47.8, -70.28],
            [66.32, -46.18, -66.1],
            [64.7, -41.83, -62.6],
            [64.07, -35.47, -60.7],
            [64.81, -26.9, -60.21],
            [65.94, -18.7, -60.61],
            [67.23, -11.03, -61.7],
            [69.27, -4.26, -63.57],
            [71.51, 0.97, -66.34],
        ],
        dtype=float,
    )
    ring[:, 1] += 0.45 * n
    ring[:, 2] -= 1.2 * n
    ring[:, 0] += 0.5 * n - 1.05
    P = np.arange(24)

    # Localized folds in the cartilage. The lower lobe is solid,
    # the back joins the head, and the front curls back into the bowl.
    def bump(j, r):
        return bell(((P - j + 12) % 24 - 12) / r)

    lobe = bump(14.5, 2.7)
    tragus = bump(19.8, 1.37)
    ridge = bump(1.1, 3.68)
    centre = np.array([69.4 + n, -20.24, -74.85 - 1.2 * n])
    normal = np.array([0.888, 0, 0.46])
    ridge2 = bump(7.2, 4.47)

    def contour(frac, relief, reach=0):
        return (
            centre
            + (ring - centre) * np.broadcast_to(frac, (24,))[:, None]
            + np.broadcast_to(relief, (24,))[:, None] * normal
            + np.array([0, 0, 1]) * np.broadcast_to(reach, (24,))[:, None]
        )

    for h, keys in enumerate(ears):
        reflect = [1.0 - 2 * h, 1.0, 1.0]
        rim = keys[:24]
        edge = W[rim, :3] * reflect
        y = edge[:, 1]
        edge[:, 0] = np.interp(y, [-53, -36, -12, 5, 21], [57.49, 61.1, 66.59, 68.66, 70.53]) + n * 0.82
        edge[:, 1] = y * 0.938 - 1.02
        edge[:, 2] = (edge[:, 2] + 73.6) * 0.874 - 73.05
        # Nest the auricle behind the temple. Align the rear fold to the
        # mastoid without creating a flat shelf on either outer cheek.
        edge[:, 0] -= 1.38 * bump(8, 3.2)
        base = contour(0.81, -6.9 + 4.2 * tragus + 1.5 * lobe)
        W[rim, :3] = edge * reflect
        rings = [
            edge * 0.55 + base * 0.45,
            base * 0.66 + contour(0.87, -5.33) * 0.34,
            contour(0.93, -3.72 + 1.83 * lobe + 0.83 * tragus),
            contour(0.987, -1.72 + 1.3 * lobe + 0.77 * tragus),
            ring,
            contour(0.934, 2.04 + 1.28 * lobe + 1.49 * tragus),
            contour(0.826, 3.29 + 1.9 * lobe + 2.01 * tragus),
            contour(0.74, 2.11 + 2.96 * lobe + 2.15 * tragus),
            contour(0.667, -0.67 + 5.72 * lobe + 3.93 * tragus + 1.38 * ridge2),
            contour(0.565, 1.16 + 3.1 * ridge2 + 3.67 * lobe + 4.17 * tragus + 1.96 * ridge),
            contour(0.456, 1.06 + 2.57 * ridge2 + 2.97 * lobe + 4.22 * tragus + 2.76 * bump(23.7, 1.61)),
            contour(0.343, -0.68 + 0.79 * ridge2 + 1.78 * lobe + 2.26 * tragus + 2.6 * bump(23.0, 1.71)),
            contour(0.183, -3.47 + 1.12 * bump(0.0, 3.6)),
        ]
        # A dimple slightly forward and below centre opens under the
        # antihelix. Both sides use the same construction and orientation.
        center = centre - 4.18 * normal + [0, -3.42, 2.54]
        new = []
        row = rim
        keep = ~np.isin(faces, keys[24:]).any(axis=1)
        if not np.all(np.isin(faces[~keep], keys)):
            raise ValueError("An outer scalp face crosses the pinna boundary")
        faces = faces[keep]
        # Pick the same winding as the adjacent scalp.
        same = any(
            any(a == row[0] and b == row[1] for a, b in zip(f, [*f[1:], f[0]], strict=True)) for f in faces
        )
        for j, r in enumerate(rings):
            row2 = keys[24 * (j + 1) : 24 * (j + 2)]
            W[row2, :3] = (r + np.array([0, -3.42, 2.54]) * ease(j, 8, 13)) * reflect
            for k in range(24):
                new.append([row[k - 1], row[k], row2[k], row2[k - 1]])
            row = row2
        W[keys[-1], :3] = center * reflect
        if same:
            new = [r[::-1] for r in new]
        for k in range(24):
            edge = [row[k - 1], row[k]]
            new.append((edge[::-1] if same else edge) + [keys[-1], keys[-1]])
        # Leave the seven neck bands at their original indices.
        faces = np.vstack([faces[:-NECK_TAIL], np.array(new), faces[-NECK_TAIL:]])
    return W, faces


def refine_pattern(P, c, Q, ears):
    pinnae = set(np.concatenate(ears))
    # Adaptive cross-patch subdivision, with polyline continuity where the
    # coarser cheek meets the finer mouth, eye, or orbital loops.
    n = len(P) - NECK_TAIL
    edges = {}
    for row in Q[:-NECK_TAIL]:
        for a, b in zip(row, np.roll(row, -1), strict=True):
            if a == b or c[a] or c[b] or a in pinnae or b in pinnae:
                continue
            if a > b:
                a, b = b, a
            if (a, b) in edges:
                continue
            x, y, z = (P[a, :3] + P[b, :3]) * 0.5
            # Most rim edges benefit from extra samples; dense central
            # feature loops use the sculptor's original resolution.
            d = 10.35 if z < 0 or y > 34 or y < -76 or abs(x) > 46 else 13.6
            if np.linalg.norm(P[a, :3] - P[b, :3]) > d:
                edges[(a, b)] = n + len(edges)
    add = list(edges)
    faces = []

    def poly(*ids):
        if len(ids) == 3:
            ids = (*ids, ids[-1])
        faces.append(ids)

    for row in Q[:-NECK_TAIL]:
        corners = list(dict.fromkeys(row))
        cuts = [
            edges.get((min(a, b), max(a, b))) for a, b in zip(corners, corners[1:] + corners[:1], strict=True)
        ]
        count = sum(k is not None for k in cuts)
        if not count:
            faces.append(row)
            continue
        if count == 1:
            j = next(i for i, a in enumerate(cuts) if a is not None)
            points = (corners + corners)[j : j + len(corners)]
            poly(points[0], cuts[j], points[-1])
            poly(cuts[j], *points[1:])
            continue
        if len(cuts) == 4 and count == 2 and (all(cuts[::2]) or all(cuts[1::2])):
            j = 0 if cuts[0] else 1
            a, b, d, e = (corners + corners)[j : j + 4]
            poly(a, cuts[j], cuts[j + 2], e)
            poly(cuts[j], b, d, cuts[j + 2])
            continue
        centre = n + len(add)
        add.append(tuple(corners))
        for j, a in enumerate(corners):
            lo, hi = cuts[j - 1], cuts[j]
            if lo and hi:
                poly(a, hi, centre, lo)
            else:
                if hi:
                    poly(a, hi, centre)
                else:
                    poly(a, corners[(j + 1) % len(corners)], centre)
                if lo:
                    poly(a, centre, lo)
    faces = np.vstack((np.array(faces), Q[-NECK_TAIL:] + (Q[-NECK_TAIL:] >= n) * len(add)))
    edges = np.vstack([faces[:, [i, i - 1]] for i in range(4)])
    edges = np.unique(np.sort(edges[edges[:, 0] != edges[:, 1]], axis=1), axis=0)
    a, b = np.vstack([edges, edges[:, ::-1]]).T
    v = len(c) + len(add)
    # The same adjacency matrix smooths all four registered surfaces.
    vals = 1 / np.bincount(a, minlength=v)[a]
    A = coo_matrix((vals, (a, b)), (v, v)).tocsr()
    return add, faces, A, ears


def lateral(v, c, A, n):
    # Connect measured front widths and diagonal support distances to
    # recover a curved surface at oblique angles. The support
    # distance H of a superellipse in direction (cos,sin) satisfies
    # (H-z0*sin)^q = (W*cos)^q + (D*sin)^q, q=p/(p-1). Solve for the
    # depth D, then radially re-project the temples and cheek pad.
    # The central nose, lids, mouth and mobile ear remain independent.
    controls = np.array(
        [
            [-98, 23, 2, 23, 2.02],
            [-87, 36, -22, 29, 2.04],
            [-79, 44.4, -31, 33.7, 2.03],
            [-70, 49.8, -34, 37.3, 2.04],
            [-60, 54.2, -37.4, 40.3, 2.06],
            [-50, 58.1, -40, 43.0, 2.11],
            [-40, 61.1, -42.7, 44.9, 2.17],
            [-30, 63.8, -45, 45.75, 2.25],
            [-22, 65.3, -46, 45.8, 2.27],
            [-12, 66.77, -47, 44.6, 2.24],
            [-1, 68.2, -48, 43.26, 2.2],
            [11, 69.9, -49, 45.15, 2.22],
            [21, 71.6, -50.6, 46.72, 2.25],
            [32, 72.68, -52, 46.52, 2.25],
            [46, 72.5, -53, 44.0, 2.18],
            [60, 69.6, -55, 39.0, 2.06],
            [72, 64.0, -56, 33.0, 2.0],
        ]
    )
    x, y, z = v.T.copy()
    X = np.abs(x)
    t = np.clip(y, -98, 72)
    W, T, H, p = PchipInterpolator(controls[:, 0], controls[:, 1:], axis=0)(t).T
    # More angular lower face, with a separate chin pad on the second form.
    W += n * (1.1 + 4.42 * ease(y, -44, -71))
    H += n * (0.34 + 0.37 * ease(y, -24, -64))
    p += n * 0.024
    psi = 0.70685835
    bx, bz = math.cos(psi), math.sin(psi)
    q = p / (p - 1)
    D = (np.maximum(1.0, (H - bz * T) ** q - (bx * W) ** q)) ** (1 / q) / bz
    radius = np.maximum(0.001, (X / W) ** p + (np.abs((z - T) / D)) ** p) ** (1 / p)
    # Smoothly diminish the constraints before reaching an authored
    # feature. This does not move the eyelid margins of the actor.
    lim = 24 + 17.0 * bell((y - 2.0) / 16.0) + 4 * bell((y + 62) / 12)
    reach = 17 - 7 * bell((y - 2.0) / 17.0)
    k = ease(X, lim, lim + reach) * ease(z, -67, -49) * ease(y, -94, -69) * ease(y, 71, 50) * (c == 0)
    adjust = np.clip(1 / radius - 1, -0.235, 0.23) * k
    v[:, 0] += x * adjust
    v[:, 2] += (z - T) * adjust
    # y-levels can otherwise align into planar bands along the sideburns.
    # Fair tangent spacing on the full patch, and fair position on the
    # seam between orbit, zygomatic arch and the broad temple polygons.
    orbital = ease(y, -25, -5) * ease(y, 30, 13) * ease(X, 44, 55)
    strength = ease(X, 32, 54) * ease(y, -90, -52) * ease(y, 71, 50) * ease(z, -66, -48)
    strength = np.maximum(strength, orbital * ease(z, -65, -33))
    strength = np.maximum(
        strength, 0.71 * ease(X, 13, 34) * ease(y, -69, -52) * ease(y, -7, -24) * ease(z, -48, -12)
    )
    strength *= c == 0
    for amount in [0.48, 0.54, 0.53, 0.42, -0.25, 0.42, 0.46, -0.41]:
        v += (A @ v - v) * (amount * strength)[:, None]
    x, y, z = v.T.copy()
    X = np.abs(x)
    # Rounded upper helix with a small lobule. The original anatomical
    # asset has a creased, almost square border; fit it to an oval rim.
    ear = ease(z, -50, -65) * ease(z, -116, -91) * ease(y, 24, 8) * ease(y, -62, -46) * ease(X, 56, 67)
    top = ease(y, -3, 7)
    v[:, 1] += ear * (top * (2.42 - 0.044 * (X - 76.0) ** 2) - 1.72 * ease(y, -23, -43) * ease(X, 79, 71))
    v[:, 0] += (
        np.sign(x)
        * ear
        * (0.92 * ease(y, -26, 1) + 1.33 * ease(y, -28, -45) - 0.38 * (X - 82) * ease(X, 76, 85))
    )
    v[:, 2] += ear * (0.09 * (X - 72))
    for amount in [0.27, 0.24, -0.196, 0.31, 0.26, -0.178]:
        v += (A @ v - v) * (amount * ear)[:, None]
    return v


def fit_cranium(v, c, A, n, section):
    x, y, z = v.T.copy()
    # Round all coarse planes, preserving feature edges and the nape seam.
    X = np.abs(x)
    feature = ease(z, -22, 7) * ease(X, 60, 43) * ease(y, 40, 24) * ease(y, -94, -78)
    ear = ease(X, 62, 69) * ease(z, -44, -68) * ease(y, 22, 8) * ease(y, -62, -43)
    soft = (1 - feature) * (1 - 0.84 * ear) * (c == 0)
    for t in [0.55, 0.47, -0.42, 0.48, -0.36]:
        v += (A @ v - v) * (soft * t)[:, None]

    # Use a compliant skull envelope. Full conformity at the scalp,
    # tapering into the temples, pinna and the jaw. Displacements are
    # baked in the *rest* body, upstream of all user sliders and LODs.
    x, y, z = v.T.copy()
    X = np.abs(x)
    W2, C, L2, top = section

    def field(x, y, z):
        s = np.clip(y, -86, 102)
        taper = np.clip((top - y) / (top - 102), 0.0, 1.0)
        exp = 2.0 + 0.28 * ease(y, 70, 16)
        d = np.abs(x) / np.sqrt(W2(s))
        u = np.abs(z - C(s)) / np.sqrt(L2(s))
        return d**exp + u**exp - taper + (y > top) * (y - top) * 0.03

    # Sphere tracing from the temporal axis keeps the crest rounded.
    a = np.zeros(len(x))
    b = np.zeros(len(x)) + 2
    for _ in range(14):
        r = (a + b) * 0.5
        outside = field(x * r, 19 + (y - 19) * r, -56 + (z + 56) * r) > 0
        a = np.where(outside, a, r)
        b = np.where(outside, r, b)
    occiput = ease(z, -59, -115) * ease(y, -111, -67)
    temple = ease(X, 42, 67) * ease(y, -20, 22) * ease(z, 13, -19)
    scalp = np.maximum.reduce([ease(y, 20, 50), occiput, temple])
    wgt = np.clip(scalp * (1 - ear) * (c == 0), 0, 1)
    shift = np.clip((a + b) * 0.5 - 1, -0.22, 0.24) * wgt
    v[:, 0] += x * shift
    v[:, 1] += (y - 19) * shift * ease(y, -35, 24)
    v[:, 2] += (z + 56) * shift
    # Specifically constrain the back of the occiput on each horizontal
    # section. A head that grows rearwards with the neck looks hunched.
    x, y, z = v.T.copy()
    s = np.clip(y, -86, 102)
    back = C(s) - np.sqrt(L2(s)) * np.maximum(0.001, 1.0 - (np.abs(x) / np.sqrt(W2(s))) ** 2.19) ** 0.4566
    goal = ease(z, -83, -117) * ease(y, 30, -5) * (1 - ear) * ease(y, -112, -65)
    v[:, 2] += np.clip(back - z, -12, 24) * goal * (c == 0)
    # The nape blends to a separate soft-tissue neck. Its centre lies
    # slightly forward of the old full-sized model's shoulder pivot.
    neck = ease(z, -43, -109) * ease(y, -39, -72)
    v[:, 2] += neck * ease(y, -163, -114) * np.where(c >= 40, 12.0 - 3 * n, 1.21) * (1 - 0.76 * ear)
    v[:, 0] *= 1.0 - 0.034 * ease(y, -62, -98) * ease(z, 8, -27) * (1.0 - 0.6 * ear)
    # Match a younger frontal arc with less brow shelf and a continuous
    # cheek. Attenuate the reference body's prominent muzzle as one unit.
    x, y, z = v.T.copy()
    X = np.abs(x)
    front = ease(z, -26, 9)
    cheek = lobe(X - 38, y + 34, 21, 29)
    muzzle = lobe(X, y + 60, 27, 20)
    chin = lobe(X, y + 92, 24, 15)
    bridge = lobe(X, y - 6, 12, 27)
    orbit = lobe(X - 31, y + 1, 21, 15)
    v[:, 2] += front * (3.02 * orbit - 2.18 * bridge + 1.8 * cheek - 2.23 * muzzle + 1.53 * chin)
    v[:, 2] -= lobe(X - 54, y, 13, 23) * ease(z, -32, 2) * 5.25
    v[:, 2] += lobe(X - 35, y - 19, 21, 9) * front * 0.86
    v[:, 0] += np.sign(x) * lobe(X - 53, y + 34, 23, 34) * ease(z, -67, -25) * (1.7 - 0.74 * n)
    # Form the angle and the submental break before the sternocleidomastoid.
    sub = ease(z, -61, 2) * ease(y, -71, -102) * ease(y, -117, -102)
    v[:, 1] -= sub * (0.98 - 0.15 * n)
    # Very gentle corrective fairing restores a rounded, uninterrupted
    # arc where the cage switches from broad to small quads.
    m = np.clip(soft * (0.36 + 0.15 * ease(y, 42, 85)) * (1 - 0.7 * ear), 0, 1)
    for t in (1.0, -0.61, 1.0, -0.77):
        v += (A @ v - v) * (m * t)[:, None]
    return ear


def fit_neck(v, c, A, n, ear):
    # Fit the sloping rings from sternum to nape. Preserve even spacing
    # through the occipital transition on short necks.
    for j in range(7):
        row = c == 40 + j
        a = v[row]
        k = (a[:, 2] - a[:, 2].min()) / np.ptp(a[:, 2])
        y1 = ([-104, -111, -118, -125, -135, -148, -169], [-111, -117, -123, -130, -139, -150, -170])[n][j]
        y2 = [-64, -77, -90, -104, -121, -142, -170][j]
        yn = y1 * k + y2 * (1 - k)
        yn += 1.25 * (1 - n) * np.sin(k * np.pi)
        # A continuous run under the occiput has no shelf at the hairline.
        b = ([103.6, 98.3, 97.9, 99, 102, 108, 116], [114.7, 113, 113.5, 115, 117, 122, 130])[n][j]
        f = ([14.5, 15.6, 17.5, 18.56, 20, 21.0, 20.0], [12.0, 12.6, 13.0, 14.7, 16.3, 17.0, 17.0])[n][j]
        y = yn if j else np.minimum(a[:, 1] * 0.29 + 0.71 * yn, yn + 1.15)
        v[row, 2] = -b + (b - f) * k
        v[row, 1] = y
        target = [42.6, 41.4, 40.8, 40.9, 41.5, 43.1, 46.2][j] + n * 9.72
        v[row, 0] = a[:, 0] * target / max(a[:, 0])
    _, y, z = v.T.copy()
    # A gentle local relaxation at the mastoid and trapezius transition.
    seam = ease(y, -34, -56) * ease(y, -111, -72) * ease(z, -52, -86) * (1.0 - ear)
    for _ in range(3):
        v += (A @ v - v) * 0.36 * seam[:, None]


def fit_features(v, c, A, n, ear):
    # Slightly deeper philtrum and sublabial fold.
    x, y, z = v.T.copy()
    v[:, 2] += ease(z, 18, 32) * (
        -0.84 * lobe(x, y + 50, 3.9, 5.3)
        - 1.19 * lobe(x, y + 78, 11.6, 4.4)
        + 0.8 * lobe(np.abs(x) - 4.2, y + 52, 1.97, 5.3)
        + 0.76 * lobe(x, y + 68, 11.3, 2.77)
    )
    # Temper the high nasal bridge; keep a rounded, small alar ledge.
    v[:, 2] += ease(z, 15, 29) * (n * 1.4 * lobe(x, y + 31, 16, 20) - 1.45 * lobe(x, y + 19, 11.0, 15.0))
    # Unify the transition into the temples and taper the jaw to a soft
    # oval. Preserve the prominent ridge above the eye, not a broad shelf.
    x, y, z = v.T.copy()
    X = np.abs(x)
    temple = lobe(X - 65, y - 6, 16.5, 21.0) * ease(z, -67, -27)
    v[:, 0] += np.sign(x) * (
        0.8 * temple - (1.41 + 1.38 * n) * lobe(X - 62, y + 42, 17, 26) * ease(z, -68, -24)
    )
    v[:, 2] -= 1.92 * lobe(X - 49, y + 21, 13, 20) * ease(z, -19, 0)
    v[:, 0] -= np.sign(x) * 2.02 * lobe(X - 75, y - 25, 18, 14) * ease(z, -100, -37)
    v[:, 0] += np.sign(x) * 1.67 * lobe(X - 68, y + 5, 17, 13) * ease(z, -101, -60) * (1 - ear)
    # Thicken and roll the lobe; the helix spans the full width at the
    # upper third of the ear, never at its junction to the temple.
    v[:, 0] += np.sign(x) * ear * (2.65 * lobe(y + 18, z + 77, 13, 21) - 1.97 * ease(y, -19, 3))
    v[:, 2] += ear * (1.37 + 1.68 * ease(y, -17, -43))
    v[:, 1] -= ear * ease(y, -24, -45) * (1.05 + ease(X, 62, 78) * 1.48)
    # Fair wide polygons without averaging away the fine folds of the ear.
    fair = np.maximum(temple, ease(X, 61, 74) * ease(z, -26, -45) * ease(y, -60, -40) * ease(y, 19, 9))
    fair = np.maximum(fair, ease(y, -39, -74) * ease(z, -88, -61) * ease(X, 25, 53)) * (c == 0)
    fair = np.maximum(fair, lobe(X - 53, y + 21, 20, 26) * ease(z, -62, -33) * ease(y, -4, -17) * (c == 0))
    for strength in (0.31, 0.18, 0.14):
        v += (A @ v - v) * (fair * strength)[:, None]
    # Plane of the forehead and inner eyebrow.
    v[:, 2] += ease(z, -27, 8) * (0.73 * lobe(X - 12, y - 7, 14, 26) - 1.46 * lobe(X - 42, y - 34, 25, 18))
    # Round the alar wing, shorten the tip and increase the arc of the
    # philtrum. A contiguous form is visible in white clay without pigment.
    v[:, 2] += ease(z, 20, 32) * (
        -1.02 * lobe(X, y + 34, 6, 6) + 1.42 * lobe(X - 8, y + 39, 6.7, 6.0) - 0.86 * lobe(X, y + 42, 4.2, 5.5)
    )
    v[:, 0] += np.sign(x) * ease(z, 18, 27) * 0.65 * lobe(X - 10, y + 36, 4.8, 8.27)
    # Restore volume at the lip cushions. The cavity stays behind them.
    v[:, 2] += ease(z, 13, 27) * (0.88 * lobe(X - 6, y + 60.6, 11, 1.99) + 0.38 * lobe(X, y + 69, 17, 3.8))
    v[:, 1] -= 0.66 * lobe(X - 22, y + 62, 10, 12) * ease(z, 2, 16)


def clear_cornea(W, v, c, A):
    # Each lid follows its own corneal surface. A simple translation of a
    # vertex over the convex apex makes the iris break through mid-blink.
    for sx in (1, -1):
        patch = (c == 1) & (v[:, 0] * sx > 0)
        lens = LinearNDInterpolator(v[patch, :2], v[patch, 2])
        ids = np.where((W[:, 3] != 0) & (v[:, 0] * sx > 0) & (c != 1))[0]
        delta = W[ids, 4].copy()
        for t in np.linspace(0.17, 1.0, 13):
            z = lens(v[ids, 0], v[ids, 1] + t * W[ids, 3])
            gap = np.nan_to_num(z - v[ids, 2], nan=-50.0)
            delta = np.maximum(delta, gap / t + 0.86)
        W[ids, 4] = np.minimum(5.8, delta)
    smooth = A @ W[:, 4]
    W[:, 4] += np.maximum(0, smooth - W[:, 4]) * 0.36 * (c != 1) * ease(v[:, 2], -14, 5)


def headroom(P, tag, form, pattern, section):
    add, faces, A, ears = pattern
    n = form % 2
    extra = [P[list(i)].mean(axis=0) for i in add]
    W = np.vstack((P[:-NECK_TAIL], np.array(extra), P[-NECK_TAIL:]))
    c = np.r_[tag[:-NECK_TAIL], np.zeros(len(add), dtype="u1"), tag[-NECK_TAIL:]]
    v = W[:, :3].copy()
    ear = fit_cranium(v, c, A, n, section)
    fit_neck(v, c, A, n, ear)
    fit_features(v, c, A, n, ear)
    v = lateral(v, c, A, n)
    clear_cornea(W, v, c, A)
    W[:, :3] = v
    W, faces = pinna(W, faces, ears, n)
    return W, c, faces.astype("<u2")
