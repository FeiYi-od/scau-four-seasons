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


def _parts(survey, boxes):
    rows = []
    at = first = 0
    for page in survey.wsp["pages"]:
        n, x, _, z, right, _, bottom, size = page[3:11]
        if _near(boxes, x, z, right, bottom):
            data = binary(dict(pages=[page]), survey.buffer[at:at+size])
            start = first
            for _, q, centre, step, rgb, ink in scene_frames(data):
                colour = np.ascontiguousarray(np.column_stack((rgb[:, 0], ink))).view(">u4").ravel()
                ids = np.flatnonzero(np.isin(colour, (*_PALETTE, 0x7e776a29)))
                if len(ids):
                    rows.append((ids + start, q[ids]*step + centre, colour[ids]))
                start += len(q)
            require(start == first + n, "Incomplete old hall page")
        first += n
        at += size
    require(rows, "Missing R74 gym")
    return tuple(map(np.concatenate, zip(*rows)))


def supplement(survey, parcel):
    require(parcel == "1091015028", "Wrong former hall parcel")
    plot, = [row for row in read(ROOT/"content/campus/plots.json") if row["key"] == parcel]
    shape = sh.Polygon(plot["shape"][0][0])
    deck = shape.minimum_rotated_rectangle
    boxes = np.asarray([deck.bounds]) + [-1.1, -1.1, 1.1, 1.1]
    ids, xyz, ink = _parts(survey, boxes)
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
    return ids[take], walls
