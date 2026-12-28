# SPDX-License-Identifier: GPL-3.0-only
"""Mechanical 34. Replay the two grass tips against the installed road tops."""

import gzip
import json
import unittest
from hashlib import sha256

import numpy as np

from game_relief import ENGINE
from mechanical_soil import KEY, PROFILE, SOURCE, TIPS, WALK, settle
from paving_profiles import CATALOGUE, normal
from rim_geometry import SCALE, Unbound
from street_clearance import constraints
from survey import read

# Surveyed pre-fan turf relative to (-1364, 0, 105) in mm. Column 4 is the
# separate, unedited ground at the same XZ in micrometres.
OBSERVED = np.array([
    [-2000, -6305, 625, -6291875], [-2000, -6303, 500, -6292500],
    [-1875, -6275, 625, -6299375], [-1750, -6413, 750, -6306250],
    [-1750, -6312, 500, -6307500], [750, -6582, 750, -6308750],
    [750, -6327, 1000, -6322500], [750, -6321, 875, -6315625],
    [875, -6610, 1125, -6347500], [875, -6589, 750, -6312500],
    [875, -6331, 1000, -6326250], [875, -6324, 875, -6319375],
    [1000, -6615, 1125, -6361250], [1000, -6496, 750, -6316250],
    [1000, -6335, 1000, -6330000], [1000, -6328, 875, -6323125],
    [1125, -6624, 1125, -6400000], [1125, -6504, 750, -6362500],
    [1125, -6374, 875, -6369375], [1125, -6374, 1000, -6368750],
])
VERTICES = OBSERVED[:, :3] + [-1364000, 0, 105000]
CELLS = np.array([
    [1, 0, 2], [4, 1, 2], [3, 4, 2], [5, 7, 11], [9, 5, 11],
    [13, 9, 11], [7, 6, 11], [15, 13, 11], [6, 10, 11], [10, 14, 11],
    [10, 8, 14], [14, 15, 11], [14, 8, 12], [13, 15, 17], [17, 15, 18],
    [15, 14, 18], [18, 14, 19], [14, 12, 16], [19, 14, 16],
])
ROOTS = np.array([[-1369.61, -6.09, 106.34], [-1358.31, -6.77, 105.49]])


def grade(p):
    heights = dict(zip(map(tuple, VERTICES[:, ::2]), OBSERVED[:, 3], strict=True))
    return np.array([heights[tuple(xz)] for xz in np.rint(p[:, ::2] * 1000)]) / 1e6


def installed():
    path = ENGINE / "public/campus/relief.bin.gz"
    with gzip.open(path) as stream:
        meta = json.loads(stream.read(int.from_bytes(stream.read(4), "little")))
    rims = {tuple(r[:2]): r for r in meta["relief"]["groundEdges"]["rims"]}
    origin = {KEY: [-1367, 0, 112], WALK: [-1364, -6, 106], (WALK[0], 42): [-1353, -7, 107]}
    site, = [s for s in read(CATALOGUE) if s["site"] == "mechanical-34"]
    triangles = []
    for page, chunk, parents in site["blocks"]:
        row = rims[page, chunk]
        commands = {n: xyz for owner, n, _, xyz in row[6] if owner == n}
        for n in parents:
            p = np.array(commands[n]).reshape(-1, 3, 3)
            triangles.append(p[normal(p[:, :, ::2]) > 0] * (row[5] / 1e6) + origin[page, chunk])
    return np.vstack(triangles)


class MechanicalSoil(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.deck = installed()

    def test_two_tips_follow_the_installed_profile_and_move_all_incident_copies(self):
        stamp = sha256(np.rint(self.deck * SCALE).astype("<i4").tobytes()).hexdigest()
        self.assertEqual(stamp, PROFILE)
        soil = VERTICES[CELLS]
        _, dz, face = constraints(self.deck, soil / 1000)
        self.assertEqual(tuple(np.array(SOURCE[1])[np.unique(face[dz > 0])]), TIPS)
        self.assertAlmostEqual(1000 * dz.max(), 21.81594, places=4)
        after = settle(self.deck, soil, ROOTS, grade)
        expected = VERTICES.copy()
        expected[[2, 11, 14, 15], 1] -= [31, 4, 8, 9]
        np.testing.assert_array_equal(after, expected[CELLS])
        _, dz, face = constraints(self.deck, after / 1000)
        self.assertLess(dz.max(), 0)
        self.assertLess(dz[np.isin(np.array(SOURCE[1])[face], TIPS)].max(), -.008)

    def test_uncovered_triangle_or_new_root_invalidates_the_fix(self):
        with self.assertRaisesRegex(Unbound, "bank"):
            settle(self.deck[self.deck[:, :, 0].min(1) > -1365], VERTICES[CELLS], ROOTS, grade)
        with self.assertRaisesRegex(Unbound, "planting"):
            settle(self.deck, VERTICES[CELLS], VERTICES[[2]] / 1000, grade)
