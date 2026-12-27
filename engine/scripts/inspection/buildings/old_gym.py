# SPDX-License-Identifier: GPL-3.0-only
"""Rejoin orphaned shed panels and the original R74.4 retaining beams.

The old roof follows the minimum rectangle in campus/design.py. The
architecture owner stops at a slanted plot line across that rectangle.
Resolve only fragments physically connected to the signed owner. The
replacement's footprint, terrain, trees and sight lines are not selectors.
"""
import numpy as np
import shapely as sh
from scipy.spatial import cKDTree

from common import binary
from inspection.shells import scene_frames
from .legacy_steps import _contacts, _near
from .source import ROOT, digest, read, require

_PALETTE = (0x958e8100, 0xb5bbb400, 0xd8ceba00)
_SOURCE = "369a2f4d06efc6095b9e13c76ff94821998e9690db74bf59b55c92625e505e0c"


# The retired second landing cut two otherwise continuous paving faces.
# The five lifted cut parts run 242..250 mm above these same planes.
# Bind both originals, both removed landing tops and all five clipped faces.
_CLIPS = "ca9625a31af65cdfb9f2556529006ae0eacde8d5afa9f2a702b7e97ee6e2f7d4"


def _cutouts(survey, first, xyz, ink):
    order = np.array([323, 324, 1928, 1929, *range(1932, 1937)])
    ids = first + order
    p = xyz[order]
    record = np.c_[ids, ink[order], np.rint(p.reshape(-1, 9) * 2000)]
    require(len(xyz) == 2348 and digest(record.astype("<i8").tobytes()) == _CLIPS,
            "Changed gym landing or original paving")
    starts, counts, owner = survey.owners.channels["mesh"]
    i = np.searchsorted(starts, ids, side="right") - 1
    taken = (i >= 0) & (ids < starts[i] + counts[i])
    require(np.array_equal(np.flatnonzero(taken), [2, 3]) and
            all(list(survey.owners.parts[j][:3]) == ["campus.plot.1091015028", "apron-2", "ground"]
                for j in owner[i[taken]]), "Changed former stair ownership")
    # A fractional millimetre at the quantised diagonal is allowed. The
    # originals must cover all five clipped faces, not just their centres.
    footprint = sh.union_all(sh.polygons(p[:2, :, ::2]))
    add = sh.polygons(p[4:, :, ::2])
    require(sh.covers(footprint.buffer(.001), add).all(), "Unbacked gym paving")
    for tri, pieces in ((p[0], p[4:7]), (p[1], p[7:])):
        w = np.linalg.solve(np.c_[tri[:, ::2], np.ones(3)], tri[:, 1])
        gap = pieces[:, :, 1] - (pieces[:, :, ::2] @ w[:2] + w[2])
        require(np.all((gap > .241) & (gap < .251)), "Changed pavement rebate")
    return ids[4:]


# The same apron was partitioned between the near and middle bands.
# The starts below are local, post-indexing WSP ordinals, not source order
# in the current filtered draw call.
_SECONDARY = {
    ("4b2b7a624f57779f", 25): (159, 170),
    ("68fcc1489840a0a6", 2): (132, 140),
}
_BAND = "7f1a3192b2fdfda8b0bb727ecca984eab0a17b6d627215379f4573abb858bb2c"


def _secondary(survey, base, pieces):
    '''Bind the rest of the lifted wedges and all four old landing sides.'''
    require(set(pieces) == set(_SECONDARY), "Missing former stair panel")
    ids, xyz, ink = map(np.concatenate, zip(*(pieces[key] for key in _SECONDARY)))
    record = np.c_[ids, ink, np.rint(xyz.reshape(-1, 9)*2000)]
    require(digest(record.astype("<i8").tobytes()) == _BAND, "Changed former landing parts")
    starts, counts, _ = survey.owners.channels["mesh"]
    pos = np.searchsorted(starts, ids, side="right") - 1
    require(not np.any((pos >= 0) & (ids < starts[pos]+counts[pos])), "Claimed gym apron detail")
    # Every cut still lies 242..250 mm above the same two L0 backers.
    footprint = sh.union_all(sh.polygons(base[:2, :, ::2]))
    require(sh.covers(footprint.buffer(.001), sh.polygons(xyz[:11, :, ::2])).all(),
            "Gym stair surface no longer backed")
    for tri, wedge in ((base[0], xyz[:10]), (base[1], xyz[10:11])):
        w = np.linalg.solve(np.c_[tri[:, ::2], np.ones(3)], tri[:, 1])
        gap = wedge[:, :, 1] - (wedge[:, :, ::2] @ w[:2] + w[2])
        require(np.all((gap > .241) & (gap < .251)), "Changed gym edge lift")
    # Match the four upper corners of the eight sides to the two signed
    # apron-2 tops. No other tread, road, wall or contact is selected.
    sides = xyz[11:].reshape(-1, 3)
    ring = np.unique(sides[sides[:, 1] > sides[:, 1].min()], axis=0)
    known = np.unique(base[2:].reshape(-1, 3), axis=0)
    dist, nearest = cKDTree(known).query(ring, p=np.inf)
    require(len(ring) == len(known) == len(set(nearest)) == 4 and max(dist) <= .0015,
            "Detached original stair sides")
    return ids


def _parts(survey, boxes):
    rows, clips, pieces = [], [], {}
    at = first = 0
    for page in survey.wsp["pages"]:
        n, x, _, z, right, _, bottom, size = page[3:11]
        if _near(boxes, x, z, right, bottom):
            data = binary(dict(pages=[page]), survey.buffer[at:at+size])
            start = first
            for j, (_, q, centre, step, rgb, ink) in enumerate(scene_frames(data)):
                colour = np.ascontiguousarray(np.column_stack((rgb[:, 0], ink))).view(">u4").ravel()
                if page[11] == "9c6cfb3af80027ca" and j == 10:
                    base = q * step + centre
                    clips.append(_cutouts(survey, start, base, colour))
                key = (page[11], j)
                if key in _SECONDARY:
                    a, b = _SECONDARY[key]
                    require(page[0] == 1 and len(q) == b and key not in pieces, "Changed gym detail page")
                    pieces[key] = start + np.arange(a, b), q[a:b]*step + centre, colour[a:b]
                ids = np.flatnonzero(np.isin(colour, (*_PALETTE, 0x7e776a29)))
                if len(ids):
                    rows.append((ids + start, q[ids]*step + centre, colour[ids]))
                start += len(q)
            require(start == first + n, "Incomplete old hall page")
        first += n
        at += size
    require(rows, "Missing R74 gym")
    require(len(clips) == 1, "Missing former gym stair")
    secondary = _secondary(survey, base[[323, 324, 1928, 1929]], pieces)
    return (*map(np.concatenate, zip(*rows)), np.union1d(clips[0], secondary))


def supplement(survey, parcel):
    require(parcel == "1091015028", "Wrong former hall parcel")
    plot, = [row for row in read(ROOT/"content/campus/plots.json") if row["key"] == parcel]
    shape = sh.Polygon(plot["shape"][0][0])
    deck = shape.minimum_rotated_rectangle
    boxes = np.asarray([deck.bounds]) + [-1.1, -1.1, 1.1, 1.1]
    ids, xyz, ink, clips = _parts(survey, boxes)
    starts, counts, owner = survey.owners.channels["mesh"]
    i = np.searchsorted(starts, ids, side="right") - 1
    owned = (i >= 0) & (ids < starts[i] + counts[i])
    roofs = [j for j in survey.owners.owned[plot["id"]] if survey.owners.parts[j][1] == "roof"]
    seed = owned & np.isin(owner[i], roofs)
    require(len(roofs) == 1 and seed.sum() == 2705, "Review R74 roof seed")
    outer = sh.distance(sh.points(xyz[:, :, [0, 2]]), deck).max(1)
    candidate = ~owned & np.isin(ink, _PALETTE) & (outer <= 1.)
    joined = seed.copy()
    while candidate.any():
        k = np.flatnonzero(candidate)
        dist = cKDTree(xyz[joined].reshape(-1, 3)).query(xyz[k])[0]
        add = k[dist.min(1) <= .002]
        if not len(add):
            break
        joined[add] = True
        candidate[add] = False

    # terrain744/footings.py:walls. Surveyed top datum, not the replacement
    # slab. Retaining beams at offsets .841/.27 and deep returns at .107.
    # Original half widths .051 and .165, with up to 2 mm quantisation.
    h = -16.930
    top = xyz[:, :, 1].max(1)
    d = sh.distance(sh.points(xyz[:, :, [0, 2]]), shape.boundary).max(1)
    beam = ~owned & (ink == 0x7e776a29)
    rim = beam & (abs(top - (h-.062)) <= .002) & (d <= .894)
    pier = beam & (abs(top - (h-.140)) <= .002) & (d <= .274)
    footing = rim | pier
    take = (joined & ~seed) | footing
    require(((joined & ~seed).sum(), rim.sum(), pier.sum()) == (619, 390, 60),
            "Review shed panels and footing groups")
    # Bind ordered XYZ, RGBA and original face address as well as the
    # facade's independent global mesh/contact seal. WSP quantum >= .5 mm.
    record = np.c_[ids[take], ink[take], np.rint(xyz[take].reshape(-1, 9)*2000)]
    require(digest(record.astype("<i8").tobytes()) == _SOURCE, "Changed old gym geometry")
    walls = _contacts(survey, boxes, xyz[footing], np.ones(footing.sum(), dtype=np.int64))
    return np.union1d(ids[take], clips), walls
