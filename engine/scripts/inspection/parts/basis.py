# SPDX-License-Identifier: MIT
"""Quantised source pairing shared by fixed witnesses and blind scans."""
import numpy as np

from ..shells import DATUM, source_frames


def area(v):
    return np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1) * .5


def paint(q, rgb, kind=0):
    """Ordered vertices, winding, flat paint and material channel."""
    row = np.empty((len(q), 22), 'u1')
    row[:, :18] = np.ascontiguousarray(q, dtype='<i2').view('u1').reshape(-1, 18)
    row[:, 18:21] = rgb
    row[:, 21] = kind
    return row.view('V22').ravel()


def shape(q):
    """An independent lookup ignores colour, vertex start and winding."""
    v = np.ascontiguousarray(q, dtype='<i2').view('V6').reshape(-1, 3)
    return np.sort(v, axis=1).view('V18').ravel()


def lookup(keys, request):
    """Indices into a sorted stream, with -1 for absent and no silent reuse."""
    left = np.searchsorted(keys, request)
    right = np.searchsorted(keys, request, side='right')
    if np.any(right > left + 1):
        raise ValueError('Ambiguous ordered triangles')
    return np.where(right > left, left, -1)


def overlaps(keys, request):
    # Unordered geometry is non-unique at intentional two-sided faces.
    if not len(keys) or not len(request):
        return False
    index = np.searchsorted(keys, request).clip(max=len(keys) - 1)
    return (keys[index] == request).any()


def grid(pair, site):
    centre = step = None
    colored, geometry = [], []
    for tag in ('site-' + site, 'site-base'):
        for _, q, origin, unit, colors, kind in source_frames(pair, tag):
            if centre is None:
                centre, step = origin, unit
            if not (np.array_equal(centre, origin) and np.array_equal(step, unit)):
                if tag != 'site-base':
                    raise ValueError('Mixed detail grids')
                continue
            same = (kind == 0) & (colors == colors[:, :1]).all((1, 2))
            colored.append(paint(q[same], colors[same, 0]))
            geometry.append(shape(q))
    return centre, step, np.sort(np.concatenate(colored)), np.sort(np.concatenate(geometry))


def place(p, matrix, layout):
    art = np.asarray(p) @ matrix[:3, :3].T + matrix[:3, 3]
    angle = layout['angle']
    c, s = layout['scale'] * np.array([np.cos(angle), np.sin(angle)])
    site = art @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + layout['translation']
    return art, site[..., [0, 2, 1]] * [1, 1, -1] - [0, DATUM, 0]
