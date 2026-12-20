# SPDX-License-Identifier: MIT
"""Fit the shared face cage in millimetres to each orthographic guide."""

import math

import numpy as np
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.spatial import cKDTree
from topology import Source, line


def flood(edge, cut, seed):
    stop = set(cut)
    stack = [seed]
    found = set()
    while stack:
        k = stack.pop()
        if k in stop or k in found:
            continue
        found.add(k)
        stack.extend(edge[k] - stop - found)
    return found


def ramp(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


# Measurements are pixel correspondences on the character's three plates.
# Mirrored cheek and jaw anchors avoid perspective bias from the longer fringe.
def landmarks(d):
    cx, cy, cz, _ = d["centres"]
    scale = d["pixelsPerMm"]
    return (
        [(i, (cy - y) / scale, (cz - z) / scale) for i, z, y in d["profile"]],
        [(i, (x - cx) / scale, (cy - y) / scale, (cz - z) / scale) for i, x, y, z in d["jaw"]],
    )


def contour(d):
    cx, cy, *_ = d["centres"]
    scale = d["pixelsPerMm"]
    return [PchipInterpolator(*((np.array(d[name]) - [cx, cy]) * [1, -1] / scale).T) for name in ("eye", "lid")]


def lips(n, w, across, d):
    _, cy, cz, _ = d["centres"]
    scale = d["pixelsPerMm"]
    y0, half, high = d["lip"]
    half = half / scale * (0.95 if n % 2 else 0.977)
    lip_rows = np.array(d["mouth"]) - y0
    x_unit = [
        0,
        0.117,
        0.244,
        0.374,
        0.491,
        0.604,
        0.712,
        0.8,
        0.878,
        0.937,
        0.978,
        1,
        0.971,
        0.918,
        0.841,
        0.728,
        0.596,
        0.422,
        0.221,
        0,
    ]
    # The outer loop gives the cheek its curvature; subsequent loops
    # describe the two cushions and the inner roll. Narrow the two ends
    # smoothly into the cheek instead of extruding a separate muzzle.
    for k, i in enumerate([455, 466, 467, 468, 474, 520, 537]):
        for j, key in enumerate(across(i)):
            u = min(j, 38 - j)
            a = x_unit[u]
            r = k if u < 12 else 13 - k
            lower = u >= 12
            x = half * a * (1 + [0.065, 0.035, 0.012, 0, -0.009, -0.024, -0.05][k])
            crease = (7.8 if n == 2 else 6.4 if not n else 5.4) * a**2.33
            f = max(0.032, 1 - a ** (2.28 if lower else 1.85))
            bow = (0 if lower else 2.61 * math.exp(-(((a - 0.301) / 0.181) ** 2))) * (1 - k / 6)
            y = (cy - y0 + crease + bow - lip_rows[r] * f) / scale
            z = (cz - high) / scale - ([12.4, 14.7, 14.15, 15.5][n]) * a * a
            z += [
                -1.66,
                -0.76,
                -0.06,
                -0.7,
                -1.41,
                -2.38,
                -3.73,
                -3.82,
                -2.64,
                -1.71,
                -1.22,
                -1.41,
                -2.76,
                -4.38,
            ][r] * max(0.085, 1 - a * a)
            z -= a * 0.67 + [1.6, 1.0, 0.48, 0.16, 0, 0.28, 0.54][k] * a**2
            w[key] = [x if j <= 19 else -x, y, z]
    w[across(509)] = (w[across(467)] + w[across(468)]) * 0.5
    # The helper ring slides partly to the side of the crease so that
    # the quads still run outwards at each corner, even in a broad smile.
    for j, k in enumerate(across(362)):
        u = min(j, 38 - j)
        t = x_unit[u]
        x, y, z = w[across(455)[j]]
        w[k] = [x * 1.085, y + (3.55 if u <= 11 else -2.42) * (1 - 0.79 * t**3), z - 0.9 - 1.39 * t]


def planes(form, w, order, e, used, across, d):
    """Fit horizontal sections as well as the sagittal silhouette.
    Interpolate a continuous premolar plane between mouth and cheek; an
    unconstrained RBF pulls the first two rings of cheek into the smile."""
    lip = {k for i in (455, 466, 467, 509, 468, 474, 520, 537) for k in across(i)}
    helper = set(across(362))
    _, cy, cz, _ = d["centres"]
    s = d["pixelsPerMm"]
    seam, half, tip = d["lip"]
    sy = (cy - seam) / s
    centre = (cz - tip) / s - 3.38
    mask = order[~np.isin(order, list(lip))]
    x, y, z = w[mask].T.copy()
    X = np.abs(x)
    L = y - sy
    # Smoothly unfold the sliver of original cheek still behind the lip.
    u = np.isin(mask, list(helper))
    g = np.exp(-(((X - half / s - 1.9) / 7.0) ** 2) - (L / 9.0) ** 2) * ramp(z, -1, 10)
    off = (2.3 if form % 2 == 0 else 4.32) * g * (~u)
    x = np.sign(x) * (X + off)
    y += np.tanh((sy + 1 - y) * -0.33) * 1.43 * g * (~u)
    X = np.abs(x)
    # Tangent cross sections approach the outer cheek obliquely. Preserve
    # the natural subnasal groove above and the hollow beneath the lower lip.
    c = [0.01655, 0.01416, 0.0163, 0.0144][form]
    crown = centre - (0.01 * np.maximum(0, -L - 5) ** 2 + 0.004 * np.maximum(0, L - 8) ** 2)
    tgt = crown - c * X**2 + (0.00009 * np.maximum(0, X - 15) ** 3)
    weight = ramp(z, -8, 6) * ramp(X, 2, 17) * ramp(X, 52, 38) * ramp(L, -21, -7) * ramp(L, 23, 9)
    # Keep the support loop from receding faster than the outer edge.
    z += np.clip(tgt - z, -8, 12) * weight
    z += 1.89 * np.exp(-(((X - 43) / 15) ** 2) - ((y + 48.0) / 20.0) ** 2) * ramp(z, -21, 6)
    w[mask, :] = np.c_[x, y, z]
    # Fair spacing around the corners. A weighted flow preserves lip
    # borders, nostril edges, the tip of the chin, and animated rim pairs.
    region = ramp(z, -18, 6) * ramp(X, 0, 12) * ramp(X, 56, 43) * ramp(L, -27, -10) * ramp(L, 18, 8)
    for _ in range(8):
        dx = []
        for i, a in zip(mask[region > 0.001], region[region > 0.001], strict=True):
            near = [k for k in e[i] if k in used]
            vec = w[near] - w[i]
            # Mix uniform and squared mean curvature fairing.
            inv = 1 / np.maximum(1.8, np.linalg.norm(vec, axis=1)) ** 0.61
            avg = (vec * inv[:, None]).sum(axis=0) / inv.sum()
            dx.append((i, avg * a * (0.29 if i in helper else 0.54)))
        for k, delta in dx:
            w[k] += delta
    # Soften hard planes along the midline while retaining a distinct
    # (slightly wider on the athletic face) mandibular silhouette.
    x, y, z = w[order].T.copy()
    X = np.abs(x)
    mask = ramp(y, -58, -88) * ramp(y, -124, -102) * ramp(z, -72, -9)
    w[order, 0] -= np.sign(x) * mask * (1.32 if not form % 2 else 0.43) * ramp(X, 3, 24)
    w[order, 1] += mask * ramp(X, 4, 29) * (1.68 if not form % 2 else 0.3)
    w[order, 2] += mask * 1.08 * ramp(X, 5, 28)
    # Ears read as a projecting helix, freely tucked under bangs.
    auricle = ramp(y, 21, 4) * ramp(y, -71, -48) * ramp(X, 61, 75) * ramp(z, -44, -67)
    w[order, 0] += np.sign(x) * auricle * (3.63 if not form % 2 else 2.34)
    w[order, 1] += auricle * ramp(y, -31, -48) * 1.72
    w[order, 2] += auricle * (3.7 - 0.16 * (z + 79))


def eyes(form, guide):
    a, b = contour(guide)
    n = form % 2
    # 14/14, shared topological corners at 7 (outer) and 21 (inner).
    p = np.array(
        [
            0.51,
            0.654,
            0.75,
            0.843,
            0.902,
            0.95,
            0.986,
            1,
            0.983,
            0.949,
            0.897,
            0.828,
            0.749,
            0.647,
            0.538,
            0.424,
            0.315,
            0.205,
            0.129,
            0.063,
            0.021,
            0,
            0.023,
            0.064,
            0.126,
            0.199,
            0.299,
            0.402,
        ]
    )
    s = np.arange(28)
    x = a.x[0] + p * (a.x[-1] - a.x[0])
    t = (s <= 7) | (s >= 21)
    y = np.where(t, a(x), b(x))
    z = 15.3 + n * 0.85 - 0.0214 * (x - (31 + n)) ** 2 - 0.185 * (x - 31) - 0.028 * y * y
    return np.c_[x, y, z], t


def restore_pinna(w, order, v, mirror, e):
    # Sculpt the helix in its own local frame. The nonuniform jaw
    # interpolation is much too coarse for this folded patch of the ear.
    islands = {i for i in order if 12011 <= i <= 12142 or 12163 <= i <= 12367}
    edge = {i for i in islands if len(e[i] - islands)}
    steps = dict.fromkeys(edge, 0)
    for k in range(1, 5):
        edge = {j for i in edge for j in e[i] if j in islands and j not in steps}
        steps.update(dict.fromkeys(edge, k))
    ids = np.array(sorted(islands))
    x, y, z = v[ids].T
    U = (x - x.min()) / np.ptp(x)
    A = (y - y.min()) / np.ptp(y)
    Z = (z - z.min()) / np.ptp(z)
    pos = np.c_[
        62 + U * 22.2 + 2.6 * (A - 0.5) - 1.28 * (Z - 0.5),
        -48.3 + 54.3 * A + 1.04 * (1 - Z),
        -98.7 + 37.3 * Z + 3.25 * (1 - A) + 1.71 * U,
    ]
    amount = np.array([0.43 + 0.57 * ramp(steps.get(i, 6), -1, 3) for i in ids])
    w[ids] += (pos - w[ids]) * amount[:, None]
    w[mirror[ids]] = w[ids] * [-1, 1, 1]


def fit_sockets(w, target, upper, e, mirror):
    # Relax eye sockets into a shallow spherical cap and smooth the transition
    # across the tarsal edge. Keep lashes on the moving lid.
    for j, (first, second, amount) in enumerate(
        [
            (6785, 6784, 1),
            (11465, 11466, 1),
            (6787, 6786, 0.91),
            (6789, 6788, 0.88),
            (11515, 11514, 0.81),
            (6874, 6873, 0.73),
            (6930, 6929, 0.61),
            (6947, 6946, 0.18),
        ]
    ):
        ids = line(first, second, e)
        ring = target.copy()
        u = np.clip((ring[:, 0] - 15) / 35, 0, 1)
        f = np.maximum(0.025, np.sin(np.pi * u))
        ring[:, 0] += [0, 0.46, 0.89, 1.45, 2.17, 2.86, 3.65, 4.5][j] * (u - 0.5) * 2
        dy = np.where(
            upper,
            [0, 0.52, 1.23, 2.4, 3.46, 3.96, 5.16, 6.3][j],
            [0, -0.44, -1.16, -2.25, -3.16, -4.05, -5.21, -6.4][j],
        )
        ring[:, 1] += dy * (0.09 + 0.91 * f**0.43)
        relief = np.where(
            upper,
            [0, 0.92, 1.41, 0.94, 0.08, -0.22, 0.42, 1.33][j],
            [0, 0.22, 0.52, 0.26, 0.08, -0.09, -0.18, -0.15][j],
        )
        ring[:, 2] += relief * f**0.51 - 0.076 * (ring[:, 0] - target[:, 0])
        w[ids] = w[ids] * (1 - amount) + ring * amount
        w[mirror[ids]] = w[ids] * [-1, 1, 1]


def fair_jaw(w, order, e, used, across, n):
    # Fair cheek and jaw transitions in tangent space, never averaging across
    # a lip edge or the eyelids. Draw the lobule back against the mastoid.
    x, y, z = w[order].T
    u = np.abs(x)
    s = np.sign(x)
    ear = ramp(u, 66, 75) * ramp(z, -48, -68) * ramp(y, 20, 4)
    w[order, 0] -= ear * s * (1.6 + 2.2 * ramp(y, -8, -48) + 0.11 * (z + 87))
    w[order, 1] += ear * (2.6 * ramp(y, -36, -51) - 2 * ramp(y, -20, -42))
    w[order, 2] -= ear * ramp(y, -14, -46) * 2
    jaw = ramp(u, 13, 44) * ramp(y, -49, -76) * ramp(y, -118, -93) * ramp(z, -72, -44)
    w[order, 0] -= s * jaw * (0.07 if n else 0.92)
    # Sparse cage spacing changes abruptly near the mandibular angle.
    # Gently average in both directions without thinning the bridge.
    for _ in range(3):
        step = []
        for i in order[(jaw + ear) > 0.01]:
            near = [k for k in e[i] if k in used]
            vec = w[near] - w[i]
            d = np.linalg.norm(vec, axis=1)
            a = np.sum(vec / np.maximum(d, 0.2)[:, None], axis=0) / np.sum(1 / np.maximum(d, 0.2))
            x, y, z = w[i]
            strength = 0.40 * ramp(abs(x), 17, 38) * ramp(y, -40, -64) * ramp(z, -63, -39) + 0.25 * ramp(
                abs(x), 69, 76
            ) * ramp(z, -55, -70)
            step.append((i, a * strength))
        for i, a in step:
            w[i] += a
    # Low-frequency cheek, chin, cranium and pinna relaxation.
    protected = {k for i in (455, 466, 467, 509, 468, 474, 520, 537) for k in across(i)}
    for _ in range(5):
        step = []
        for i in order:
            if i in protected:
                continue
            x, y, z = w[i]
            X = abs(x)
            fac = (
                0.46 * ramp(y, 37, 70)
                + 0.43 * ramp(z, -76, -120) * ramp(y, -80, -46)
                + 0.53 * ramp(X, 21, 46) * ramp(y, -19, -51) * ramp(z, -78, -54)
                + 0.32 * ramp(y, -69, -84) * ramp(z, -72, -35)
                + 0.4 * ramp(X, 55, 75) * ramp(z, -46, -67)
            )
            if fac < 0.005:
                continue
            near = [k for k in e[i] if k in used]
            vec = w[near] - w[i]
            length = np.maximum(0.2, np.linalg.norm(vec, axis=1))
            step.append((i, (vec / length[:, None]).sum(axis=0) / np.sum(1 / length) * min(fac, 0.67)))
        for i, delta_i in step:
            w[i] += delta_i
    # In the two frontal drawings the angle of the jaw falls away in
    # one arc. Ease the retained angular template below the masseter.
    for i in order:
        x, y, z = w[i]
        X = abs(x)
        fall = ramp(-y, 40, 73) * ramp(y, -106, -78) * ramp(z, -71, -37)
        if fall:
            # Fullness at the angle is distributed forwards to the cheek.
            w[i, 0] += np.sign(x) * fall * ramp(X, 22, 57) * (1.54 if not n else -0.4)
        # Soften the transition from mouth corner to cheek.
        if i not in protected and z > 4 and 8 < X < 50 and -85 < y < -48:
            q = math.exp(-(((X - 25) / 11) ** 2) - ((y + 63) / 9) ** 2)
            w[i, 2] = z * 0.99 + 0.01 * (32 - 0.021 * X * X) + q * 0.61


def blink_offsets(w, guide, order, lids, mirror, upper):
    # Eyelid closure: analytic fit at the rim, falloff by distance from the rim.
    blink = np.zeros_like(w)
    top, bottom = contour(guide)
    for side in [1, -1]:
        rim = lids if side == 1 else list(mirror[lids])
        r = cKDTree(w[rim])
        d, j = r.query(w[order])
        for i, dist, near in zip(order, d, j, strict=True):
            if dist > 14:
                continue
            x, y, _ = w[i]
            x *= side
            t = np.clip(x, top.x[0], top.x[-1])
            up = top(t)
            lo = bottom(t)
            h = max(0, up - lo)
            # Curve the closed seam along the cheek, meeting the canthi.
            u = (t - top.x[0]) / (top.x[-1] - top.x[0])
            arc = top(top.x[0]) * (1 - u) + top(top.x[-1]) * u - 1.88 * math.sin(math.pi * u)
            seam = lo + min(0.32 * h, max(0.077 * h, arc - lo))
            toward = upper[near] if i in rim else y > 0.5 * (up + lo)
            offset = seam - (up if toward else lo)
            if i in rim:
                offset = seam - y + (-0.053 if toward else 0.053) * min(1, h / 4)
            blink[i, 1] = offset * (1 - ramp(dist, 0.8, 14.3 if toward else 8))
            blink[i, 2] = (1.24 if toward else 1.07) * (1 - ramp(dist, 0.9, 12)) * np.clip(h / 8, 0, 1)
    return blink


def fit(form: int, guide: dict, source: Source):
    n = form % 2
    v, F, e, mirror = source
    tree = cKDTree(v)

    def across(i):
        return line(i, next(k for k in e[i] if v[k, 0] > 0), e)

    lip = across(537)
    neck = across(803)
    lids = line(6785, 6784, e)
    inside = flood(e, lids, 7748)
    used = flood(e, neck, 237) | set(neck)
    used -= inside | set(mirror[list(inside)]) | flood(e, lip, 557)
    if not (
        1700 < len(used) < 6100
        and len(lip) == 38
        and len(lids) == 28
        and len(inside) == 364
        and len(neck) == 42
    ):
        raise ValueError("Face partition, eyelid, lip or neck topology changed")
    order = np.array(sorted(used))
    active = [r for r in F if used.issuperset(r)]
    points = []
    targets = []
    weights = []

    def setpoint(i, x, y, z, smooth):
        if i not in used:
            raise ValueError(f"Guide vertex {i} is outside the face partition")
        points.append(v[i])
        targets.append([x, y, z])
        weights.append(smooth)
        if x:
            points.append(v[i] * [-1, 1, 1])
            targets.append([-x, y, z])
            weights.append(smooth)

    axial, lateral = landmarks(guide)
    for i, *a in axial:
        setpoint(i, 0, *a, 1.8 if i in (520, 523, 455, 468, 494, 747) else 4)
    for i, *a in lateral:
        setpoint(i, *a, 15 if i in (7209, 7198, 7162) else 65)
    target, upper = eyes(form, guide)
    for j in (0, 2, 4, 7, 10, 12, 14, 16, 18, 21, 24, 26):
        setpoint(lids[j], *target[j], 8)
    # Constrain inner brow bridge width and the philtrum separately.
    for p, d in [
        ([10, 8, 13], [11, 10, 23]),
        ([10, -10, 14], [10, -12, 21.5]),
        ([9, -49, 20], [10, -53, 33]),
        ([18, 10, 15], [19, 12, 19]),
        ([23, -24, 15], [26, -26, 19]),
    ]:
        i = tree.query(np.array(p) * (1 + 0.1 * n))[1]
        if i in used:
            setpoint(i, *(np.array(d) + [0, 0, -n]), 80)
    points = np.array(points)
    targets = np.array(targets)
    delta = RBFInterpolator(points, targets - points, smoothing=np.array(weights))
    w = v.copy()
    w[order] += delta(v[order])
    fit_sockets(w, target, upper, e, mirror)
    lips(form, w, across, guide)
    fair_jaw(w, order, e, used, across, n)
    # Establish the open edge before fairing the surrounding head patch.
    for j, i in enumerate(neck):
        f = j / len(neck) * math.pi * 2
        zc = -92 if n else -89
        w[i] = [math.sin(f) * (43 + 5 * n), -148 - n * 8 - 5 * math.cos(f), zc + (46 + n * 5) * math.cos(f)]
    blink = blink_offsets(w, guide, order, lids, mirror, upper)
    # Simplify plane changes around the alar crease, temples and jowl.
    # Normalised measurement space is retained for illustration masks.
    for _ in range(3):
        step = []
        for i in order:
            x, y, z = w[i]
            X = abs(x)
            nose = ramp(X, 0, 10) * ramp(X, 22, 13) * ramp(y, -55, -47) * ramp(y, -20, -30) * ramp(z, 9, 20)
            temple = ramp(X, 34, 58) * ramp(z, -58, -26) * ramp(y, -7, -30) * ramp(y, -95, -75)
            brow = ramp(y, 9, 18) * ramp(y, 49, 32) * ramp(z, -15, 6)
            strength = 0.34 * nose + 0.3 * temple + 0.28 * brow
            if strength < 0.001:
                continue
            near = [k for k in e[i] if k in used]
            step.append((i, (w[near].mean(axis=0) - w[i]) * strength))
        for i, a in step:
            w[i] += a
    planes(form, w, order, e, used, across, guide)
    restore_pinna(w, order, v, mirror, e)
    return w, order, active, [lids, list(mirror[lids])], lip, neck, blink
