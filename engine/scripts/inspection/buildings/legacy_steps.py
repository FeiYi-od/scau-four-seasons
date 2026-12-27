# SPDX-License-Identifier: GPL-3.0-only
"""Resolve the original R74.4 porch accessories in an exteriors.plots.Survey.

Only the upper tread pairs belong to architecture. Recover their original
solid sides, the four underlying footing blocks and the indexed flight.
Never infer a building perimeter, approach slab or path from a door colour.
The local frames below come from terrain744/footings.py and returns74.py.
"""
from functools import lru_cache
from pathlib import Path
from runpy import run_path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import maximum_bipartite_matching
from scipy.spatial import cKDTree

from common import DATUM, binary
from inspection.districts.seams import decode
from inspection.shells import scene_frames
from structures.layer import pair

_TREAD, _BASE, _STRIP = 0xa19f9728, 0x807a6e29, 0x4e50512a
_RETURN, _IRON, _STEEL = 0x7e776a29, 0x515b5c00, 0x8f949400
_EMPTY = np.empty(0, dtype=np.int64)
# Native steps up to 2 mm, ENU to XYZ transform and the original float export.
_TOL = .004


@lru_cache(maxsize=1)
def _railing_type():
    script = Path(__file__).resolve().parents[4] / 'src/campus/terrain743/rails.py'
    return run_path(str(script))['Railing']


def _bounds(entry):
    p = np.array(entry['route']['centers'])[:, [0, 2]]
    margin = entry['width'] / 2 + .8
    return np.r_[p.min(0) - margin, p.max(0) + margin]


def _near(boxes, x, z, right, bottom):
    return np.any((boxes[:, 0] <= right) & (boxes[:, 1] <= bottom) &
                  (boxes[:, 2] >= x) & (boxes[:, 3] >= z))


def _mesh(survey, boxes):
    """Use page bounds for I/O only. Retain global face numbers across LODs."""
    at = first = 0
    indices, triangles, colours = [], [], []
    for page in survey.wsp['pages']:
        n, x, _, z, right, _, bottom, size = page[3:11]
        if _near(boxes, x, z, right, bottom):
            data = binary(dict(pages=[page]), survey.buffer[at:at + size])
            start = first
            for _, q, c, step, rgb, ink in scene_frames(data):
                candidate = np.isin(ink, [40, 41, 42]) | ((ink == 0) & np.isin(rgb[:, 0, 0], [81, 143]))
                ids = np.flatnonzero(candidate)
                if len(ids):
                    paint = np.column_stack((rgb[ids, 0], ink[ids])).view('>u4').ravel()
                    live = np.isin(paint, [_TREAD, _BASE, _STRIP, _RETURN, _IRON, _STEEL])
                    ids = ids[live]
                    indices.append(ids + start)
                    triangles.append(q[ids] * step + c)
                    colours.append(paint[live])
                start += len(q)
        at += size
        first += n
    if not indices:
        raise ValueError('No original entrance geometry')
    return tuple(map(np.concatenate, (indices, triangles, colours)))


def _tops(survey, host, entry):
    starts, counts, parts = survey.owners.channels['mesh']
    role = 'entry-' + str(entry['index'])
    claims = [i for i in survey.owners.owned.get(host, [])
              if tuple(survey.owners.parts[i][1:3]) == (role, 'ground')]
    keep = np.isin(parts, claims)
    if len(claims) != 1 or int(counts[keep].sum()) != len(entry['faces']):
        raise ValueError(f'{host}.{role}: missing or retired source treads')
    return np.concatenate([np.arange(int(a), int(a) + int(n)) for a, n in zip(starts[keep], counts[keep])])


def _no_foreign(survey, host, channel, indices):
    first, count, owner = survey.owners.channels[channel]
    i = np.searchsorted(first, indices, side='right') - 1
    found = (i >= 0) & (indices < first[i] + count[i])
    if not np.isin(owner[i[found]], survey.owners.owned[host]).all():
        raise ValueError(f'{host}: foreign {channel} ownership')


class _Flight:
    def __init__(self, entry, data, box):
        self.entry = entry
        ids, p, ink = data
        mid = p.mean(1)[:, [0, 2]]
        local = ((mid >= box[:2]) & (mid <= box[2:])).all(1)
        self.ids, self.p, self.ink = ids[local], p[local], ink[local]
        self.part = np.full(len(self.ids), -1, np.int64)
        self.tops = []
        self.beams = []

    def check(self, ok, name):
        if not ok:
            raise ValueError(f"Unverified R74.4 entrance {self.entry['row']}: {name}")

    def take(self, ids, count, name):
        self.check(len(ids) == count and np.all(self.part[ids] < 0), f'{name} {len(ids)}/{count}')
        self.part[ids] = self.ids[ids].min()

    def box(self, colour, center, axis, depth, width, top):
        """A top rectangle and four complete wall pairs. threshold744.tuck
        can lower the buried corners, so do not invent a constant bottom."""
        ids = np.flatnonzero(self.ink == colour)
        basis = np.stack([axis, axis[::-1] * [1, -1]])
        uv = (self.p[ids][:, :, [0, 2]] - center) @ basis.T
        xy = (abs(abs(uv) - np.array([depth, width]) / 2) < _TOL).all((1, 2))
        y = self.p[ids, :, 1] - top
        high = abs(y) < _TOL
        keep = xy & high.any(1) & (high | (y < -.02)).all(1)
        ids, uv, high = ids[keep], uv[keep], high[keep]
        lip = colour == _STRIP
        self.take(ids, 2 if lip else 10, hex(colour))
        roof = high.all(1)
        self.check(roof.sum() == 2, 'missing top')
        corner = (uv[:, :, 0] > 0).astype(int) + 2 * (uv[:, :, 1] > 0)
        self.check(len(np.unique(corner[roof])) == 4, 'incomplete rectangle')
        if not lip:
            for c in range(4):
                bottom = self.p[ids, :, 1][(corner == c) & ~high]
                self.check(len(bottom) == 3 and np.ptp(bottom) < _TOL, 'unpaired buried corner')
            for side in (0, 1):
                for sign in (-1, 1):
                    wall = (uv[:, :, side] * sign > 0).all(1)
                    self.check(wall.sum() == 2 and high[wall].sum() == 3, 'incomplete side')
        if colour == _TREAD:
            self.tops.extend(self.ids[ids[roof]])

    def resolve(self, expected):
        e = self.entry
        toe = np.array(e['toe']) * [1, -1]
        axis = np.array(e['axis']) * [1, -1]
        h = e['base'] - DATUM - .0705
        width = e['width']
        # Four original porch surfaces, including the three hidden under
        # a return landing. The level in the source catalogue is absolute.
        for setback, depth, rise, trim in ((1.47, 1.56, .5105, .07), (.62, .32, .342, 0),
                                            (.31, .32, .171, 0), (0, .32, 0, 0)):
            self.box(_TREAD, toe - axis * setback, axis, depth, width - trim, h + rise)
        for a, b, rise in ((-1.92, -.945, .176), (-.944, -.62, .154),
                           (-.62, -.31, .009), (-.31, -.018, -.116)):
            self.box(_BASE, toe + axis * (.16 + (a + b) / 2), axis, b - a + .008, width - .074, h + rise)
        if e['extra']:
            self.extension(axis, h)
        self.check(np.array_equal(np.sort(self.tops), expected), 'entry owner or tread address')
        live = self.part >= 0
        return self.ids[live], self.p[live], self.part[live]

    def extension(self, axis, h):
        e = self.entry
        turn = 'bridge' in e
        centers = np.array(e['route']['centers'])
        width = min(e['width'] - .08, 2.4)
        path = centers[2 if turn else 4:]
        self.check(len(path) == e['extra'], 'flight count')
        # The four source depths and the occasional long rest determine
        # the exact positions of the strip and all posts. Recover the
        # pitch from successive stations, not a bounding rectangle.
        allowance = .015 if turn else .003
        measured = (np.linalg.norm(path[1, [0, 2]] - path[0, [0, 2]]) if len(path) > 1
                    else 2 * e['route']['halfDepth'] - allowance)
        choices = (.307, .281, .257, .232) if turn else (.31, .287, .256, .232)
        pitch = min(choices, key=lambda d: abs(d - measured))
        self.check(abs(pitch - measured) < _TOL, 'flight pitch')
        depths = np.full(len(path), pitch)
        if turn:
            if len(path) >= 16:
                depths[13] = .841
            if len(path) >= 30:
                depths[27] = .841
        elif len(path) >= 14:
            depths[13] = .90
        normal = axis
        if turn:
            axis = normal[::-1] * [1, -1]
            if axis @ e['route']['outside'] < 0:
                axis = -axis
            landing = centers[1, [0, 2]]
            h += .515
            self.box(_TREAD, landing, normal, 1.896, e['width'] + .030, h)
            self.box(_RETURN, landing, normal, 1.868, e['width'], h - .071)
            start = (path[0, [0, 2]] - landing) @ normal
            lane, width = min(((.146, 1.32), (-.069, 1.14), (-.146, 1.03)),
                              key=lambda q: abs(q[0] - start))
            self.check(abs(lane - start) < _TOL, 'return lane')
            a = landing - axis * (e['width'] / 2)
            b = landing + axis * (e['width'] / 2)
            self.capline(a + .888 * normal, b + .888 * normal, h, h)
            self.capline(a + .88 * normal, a - .825 * normal, h, h)
        origin = path[0, [0, 2]] - axis * (depths[0] / 2)
        rise = (h - path[-1, 1]) / len(path)
        stations = np.r_[0., depths.cumsum()]
        for j, ((x, y, z), d) in enumerate(zip(path, depths)):
            pos = np.array([x, z])
            self.check(abs(y - (h - (j + 1) * rise)) < _TOL and
                       np.linalg.norm(pos - origin - axis * (stations[j] + d / 2)) < _TOL,
                       'flight station')
            self.box(_TREAD, pos, axis, d + allowance, width + (.026 if turn else 0.), y)
            if turn:
                self.box(_RETURN, pos, axis, d + .003, width, y - .019)
                self.box(_STRIP, pos + axis * (d / 2 - .029), axis, .025, width - .13, y + .003)
            else:
                self.box(_STRIP, pos + axis * (d / 2 - .039), axis, .022, width - .19, y + .002)
        if turn:
            k = 0
            for j in [*np.flatnonzero(depths > .61), len(depths)]:
                if j > k:
                    for sign in (-1, 1):
                        p = origin + sign * (width / 2 - .064) * normal
                        self.capline(p + axis * stations[k], p + axis * stations[j], h - k * rise, h - j * rise)
                        if j < len(depths):
                            self.capline(p + axis * stations[j], p + axis * stations[j + 1],
                                         h - j * rise, h - (j + 1) * rise)
                k = j + 1
            self.match_rails()
        elif len(path) >= 4:
            self.straight_rails(origin, axis, width, h, rise, depths)

    def capline(self, a, b, y0, y1):
        # Return flights use closed rectangular beams with sloping ends.
        # All three corners of every face must be on this single beam.
        def beam(left, right, low, high, width):
            axis = right - left
            length = np.linalg.norm(axis)
            axis /= length
            normal = axis[::-1] * [1, -1] * (width / 2)
            corners = np.array([left - normal, right - normal, right + normal, left + normal])
            p = np.column_stack((np.tile(corners, (2, 1)), np.r_[low, high][[0, 1, 1, 0, 2, 3, 3, 2]]))
            quad = np.array([[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
                             [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
            self.beams.append(p[:, [0, 2, 1]][quad[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3)])

        for height, thickness in ((.921, .049), (.492, .028)):
            low = np.array([y0, y1]) + height
            beam(a, b, low, low + thickness, thickness)
        length = np.linalg.norm(b - a)
        step = (b - a) * (.022 / length)
        for f in np.linspace(0, 1, 1 + int(np.ceil(length / 1.06))):
            p = a + f * (b - a)
            y = y0 + f * (y1 - y0)
            beam(p - step, p + step, [y - .141] * 2, [y + .936] * 2, .044)

    def match_rails(self):
        # A long landing has coincident end caps, and the original can
        # repeat a post at the joint. Require a bijection on actual faces,
        # including multiplicity, rather than choosing an arbitrary copy.
        ids = np.flatnonzero(self.ink == _IRON)
        expected = np.concatenate(self.beams)
        seek = cKDTree(expected.mean(1))
        found = cKDTree(self.p[ids].mean(1))
        near = seek.sparse_distance_matrix(found, _TOL * np.sqrt(3), output_type='coo_matrix')
        a, b = near.row, near.col
        distance = abs(expected[a, :, None] - self.p[ids[b], None, :]).max(3)
        ok = ((distance.min(2).max(1) < _TOL) &
              (np.sort(distance.argmin(2), axis=1) == np.arange(3)).all(1))
        unique, inverse = np.unique(ids[b[ok]], return_inverse=True)
        n = len(expected)
        self.check(len(unique) == n, f'return rail {len(unique)}/{n}')
        matrix = csr_matrix((np.ones(len(inverse)), (a[ok], inverse)), shape=(n, n))
        self.check((maximum_bipartite_matching(matrix) >= 0).all(), 'missing rail facet')
        self.take(unique, n, 'return rail')

    def straight_rails(self, origin, axis, width, h, rise, depths):
        # Reuse the upstream bar layout (no model export). Its first two
        # coordinates run in the ground plane. Check each twelve-sided
        # cylinder against its own end planes and radius, including caps.
        railing_type = _railing_type()
        railing = railing_type()
        railing.stairs(self.entry['key'], origin, axis, axis[::-1] * [1, -1], width, h, rise, depths)
        for x, z, y, u, v, w, radius, material in railing.bars:
            ids = np.flatnonzero(self.ink == (_IRON if material == 3 else _STEEL))
            p = self.p[ids] - [x, y, z]
            axis3 = np.array([u - x, w - y, v - z])
            length = np.linalg.norm(axis3)
            axis3 /= length
            d = p @ axis3
            r = np.linalg.norm(p - d[:, :, None] * axis3, axis=2)
            ok = (np.minimum(abs(d), abs(d - length)) < _TOL) & (abs(r - radius) < _TOL)
            self.take(ids[ok.all(1)], 44, 'tube')


def _contacts(survey, boxes, p, source):
    # The existing surface.bin encodes wall projections in centimetres.
    # pair() tests the complete ordered 3-D corners in that same projection.
    # A centimetre wall can be matched by two successive facets of a
    # round rail. Transfer the authored solid's unique source ID, never a
    # replacement elevation. Ambiguity across solids is still an error.
    owners = np.broadcast_to(source[:, None], p.shape[:2])
    result = []
    at, first = survey.offset, 0
    for i, j, kind, count, x, z, right, bottom in survey.header['pages']:
        if kind == 'wall-ground' and _near(boxes, x, z, right, bottom):
            walls = decode(survey.contact[at:at + count * 18], count, i, j)
            _, matched, _ = pair(p, walls, owners)
            result.append(matched + first)
        first += count
        at += count * 18
    return np.unique(np.concatenate(result)).astype(np.int64) if result else _EMPTY.copy()


def entrance_accessories(survey, parcel: str):
    """Return sorted global WSP and surface.bin indices, including the
    original tread tops. Union with the existing plot claims and subtract
    previously retired ranges at assembly. Other layers (e.g. relief steps)
    have no source address here and are never inferred from proximity."""
    host = 'campus.plot.' + parcel
    entries = [e for e in survey.entries if e['key'] == parcel and e['status'] == 'exterior']
    if not entries:
        return _EMPTY.copy(), _EMPTY.copy()
    boxes = np.array([_bounds(e) for e in entries])
    data = _mesh(survey, boxes)
    rows = []
    for e, box in zip(entries, boxes):
        expected = _tops(survey, host, e)
        rows.append(_Flight(e, data, box).resolve(expected))
    ids = np.sort(np.concatenate([r[0] for r in rows])).astype(np.int64)
    if not np.all(np.diff(ids) > 0):
        raise ValueError('Overlapping doorway claims for ' + host)
    contacts = _contacts(survey, boxes, np.concatenate([r[1] for r in rows]),
                         np.concatenate([r[2] for r in rows]))
    _no_foreign(survey, host, 'mesh', ids)
    _no_foreign(survey, host, 'contact', contacts)
    return ids, contacts
