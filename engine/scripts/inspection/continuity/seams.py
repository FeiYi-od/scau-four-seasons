# SPDX-License-Identifier: MIT
"""Cut genuine overlaps at the authoring boundary, never by triangle centre."""
import numpy as np

from roster import areas, to_game


def half(points, distances):
    ring = []
    for i, q in enumerate(points):
        p, a, b = points[i-1], distances[i-1], distances[i]
        if (a < 0) != (b < 0):
            ring.append(p + a/(a-b)*(q-p))
        if b >= 0:
            ring.append(q)
    return [np.array([ring[0], ring[i-1], ring[i]]) for i in range(2, len(ring))]


def first_cut(faces, materials, axis, value):
    # Replay the two existing perpendicular seams, preserving the source fan
    # order. Their triangles are addressed in the signed, installed mesh.
    dest, colors = [], []
    for face, m in zip(faces, materials):
        parts = half(face, face[:, axis]-value)
        dest.extend(parts)
        colors.extend([m]*len(parts))
    return np.array(dest), np.array(colors)


def outside(face, planes):
    """Subtract a convex volume. A corner may be outside on several axes."""
    left = [face]
    keep = []
    for n, intercept in planes:
        rest = []
        for t in left:
            d = t@n+intercept
            if d.max() <= 0:
                keep.append(t)
            elif d.min() >= 0:
                rest.append(t)
            else:
                keep.extend(half(t, -d))
                rest.extend(half(t, d))
        left = rest
    return keep, left


# Same three half spaces as the original R63 replacement boundary, in
# Blender east/north/up. This time do not keep the tips of the old plates.
MARKET = (([-1, 0, 0], -328.5), ([0, -1, 0], -68.6), ([-1, -1, 0], -407.))


def rear_join(t, m, count, survey, shift):
    t, m = first_cut(t, m, 0, -337.3)
    t, m = first_cut(t, m, 1, -79.4)
    x, y, _ = t.mean(1).T
    old = ((x > -328.5) | (y > -68.6) | (x+y > -407.)) & (areas(t) >= .068)
    if old.sum() != count:
        raise ValueError('The R63 rear shell has changed')
    drop, fill, inks = [], [], []
    for face, color in zip(t[old], m[old]):
        if face[:, 2].min()+shift < 2:
            continue
        keep, gone = outside(face, MARKET)
        if not gone or areas(np.array(gone)).sum() < 1e-6:
            continue
        drop.append(face)
        fill.extend(keep)
        inks.extend([color]*len(keep))
    move = survey.locate(np.array(drop), shift, .027)
    if len(move) != len(drop):
        raise ValueError(f'Market join mismatch {len(move)} of {len(drop)}')
    return np.array(fill), np.array(inks), move


def dining_windows(t, m, shift):
    # The inset bronze windows, grilles and glazing are in the original
    # restaurant file (R56). Never restore its superseded exterior wall.
    u = to_game(t, shift)
    use = (np.isin(m, [129, 130, 136]) & (u[:, :, 1].min(1) > 5.12)
           & (u[:, :, 1].max(1) < 8.66) & (u[:, :, 2].min(1) > 117.8)
           & (u[:, :, 2].max(1) < 136.32))
    if not np.all(use[m == 136]):
        raise ValueError('Restaurant glazing no longer fits its frame')
    return t[use], m[use], set()


def wing(t, m, i):
    # The SouthB building runs to northing -87.22. The temporary -79.4
    # clip was intended to admit the corner; it also cut off 40 m of the
    # south elevation. Take only the east side of the joint, never the
    # superseded corner shops, kerbs or street embedded in the frame mesh.
    good = (t[:, :, 0].max(1) > -328.5) & (t[:, :, 1].min(1) < -79.4)
    if i == 89:
        good &= (m >= 177) & (m <= 188)
    src, ink = first_cut(t[good], m[good], 0, -328.5)
    src[:, :, 1] *= -1
    src, ink = first_cut(src, ink, 1, 79.4)
    src[:, :, 1] *= -1
    return src, ink, set()


def cap(t, m, shift):
    # Reuse the side section of the old slab at the cut, down to its public
    # plinth and up to the recessed third floor. This is a neutral end wall,
    # not an invented shop, gate or walkway. Yields no walkable top surface.
    out, paint = [], []

    def side(a, b, h0, h1, j):
        p = np.array([[x, -z, y-shift] for y, (x, z) in
                      ((h0, a), (h0, b), (h1, b), (h1, a))])
        out.extend([p[[0, 1, 2]], p[[0, 2, 3]]])
        paint.extend([j, j])

    # Profile from the clipped SouthB rows 86, 88 and 91. Existing setters
    # finish 0.9 m short of the ends of the original plates.
    profile = [(-1.710, .540, 87.097, 172), (.54, .660, 87.188, 174),
               (.66, 3.890, 86.90, 173), (3.89, 4.33, 87.009, 176),
               (4.33, 7.57, 86.90, 177), (7.57, 7.89, 87.086, 177),
               (7.89, 7.935, 87.041, 178), (7.935, 10.69, 83.39, 177),
               (10.69, 11.04, 83.49, 176), (11.04, 11.09, 83.49, 178)]
    for low, high, end, j in profile:
        side((-328.5, 79.4), (-328.5, end), low, high, j)
        if j in (173, 177) and high-low > 2:
            side((-328.5, end), (-327.28, end+.009), low, high, j)
    # Vertical returns close the space between the diagonal storefront
    # end and the wing. Stop at the existing canopy; never span its opening.
    side((-329.82, 80.42), (-328.5, 80.42), -.3, 3.89, 173)
    side((-329.82, 80.42), (-328.5, 80.42), 3.89, 4.705, 176)
    return np.vstack([t, out]), np.concatenate([m, paint])
