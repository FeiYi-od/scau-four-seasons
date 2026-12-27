# SPDX-License-Identifier: GPL-3.0-only
"""Regression measurements for the entrance retaining beams of plot 969710168."""

import unittest
from itertools import pairwise

import numpy as np
import shapely as sh
from game_relief import FACES
from yanshan_bed import FINE, PAGE, footings, tie


class BeamSource:
    def __init__(self):
        self.faces = np.zeros(7, dtype=FACES)
        self.faces["ink"] = [126, 119, 106, 41]
        self.rows = {}

        def pair(number, a, b):
            row = len(self.rows)
            address = (
                (FINE, 13, 168, number) if number == 172 else (PAGE, 3, 306, number)
            )
            self.rows[address] = row
            self.faces[row]["p"] = np.array([a, b, [b[0], 3272, b[2]]]) / 1000

        # WSP back-edge coordinates in mm, before the apron repair.
        for number, (a, b) in zip(
            (1859, 1863, 1867),
            (
                ([133931, 1499, -580295], [135975, 1499, -580289]),
                ([135961, 1644, -580289], [138005, 1600, -580283]),
                ([137991, 1600, -580283], [140035, 1550, -580275]),
            ),
            strict=True,
        ):
            pair(number, a, b)
            pair(number + 2, [b[0], b[1], b[2] - 102], [a[0], a[1], a[2] - 102])
        pair(172, [140035, 1550, -580275], [140035, 1550, -580377])

    def face(self, address):
        return address[1], self.rows[address]


def measured(points):
    # Original GROUND samples on the inner ring, outside both 7 mm returns.
    np.testing.assert_allclose(
        points[:, :, 0], [[133.938, 135.968], [135.968, 137.998], [137.998, 140.028]]
    )
    np.testing.assert_allclose(
        points[:, :, 2],
        [[-580.346, -580.340], [-580.340, -580.334], [-580.334, -580.326]],
    )
    return np.array([[1.50747, 1.40362], [1.40362, 1.30642], [1.30642, 1.25735]])


class YanshanBed(unittest.TestCase):
    def test_extend_the_two_original_sides_once_and_retain_the_end(self):
        site = BeamSource()
        panels = {}
        footings(site, measured, {}, panels)
        self.assertEqual(len(panels), 7)
        for i, tri in panels.items():
            np.testing.assert_array_equal(
                np.rint(tri[0] * 1000), np.rint(site.faces["p"][i] * 1000)
            )
            norm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            self.assertTrue(np.all(np.abs(norm[:, 1]) < 1.0e-10))
            self.assertTrue(np.all(norm @ norm[0] > 0))
        for band in (0, 1):
            side = [panels[k] for k in (band, band + 2, band + 4)]
            for a, b in pairwise(side):
                # An original 14 mm overlap must not be repeated below.
                np.testing.assert_array_equal(a[1, 1 - band], b[1, band])
            windows = np.vstack([v[1:] for v in side])
            faces = sh.polygons(windows[:, :, :2])
            self.assertAlmostEqual(sh.area(faces).sum(), sh.union_all(faces).area, 9)
        end = panels[6]
        np.testing.assert_array_equal(end[1, :2], [panels[4][1, 1], panels[5][1, 0]])
        np.testing.assert_allclose(end[1, :2, 1], 0.947)
        self.assertAlmostEqual(end[1, 0, 2] - end[1, 1, 2], 0.102, 9)

    def test_reject_different_corner_paint_width_or_support(self):
        site = BeamSource()
        site.faces[0]["ink"][3] = 4
        with self.assertRaisesRegex(ValueError, "different Yanshan plinth"):
            footings(site, measured, {}, {})
        site = BeamSource()
        site.faces[2]["p"][0, 2] += 0.002
        with self.assertRaisesRegex(ValueError, "footing width"):
            footings(site, measured, {}, {})
        with self.assertRaisesRegex(ValueError, "foundation"):
            footings(BeamSource(), lambda p: measured(p) + 0.01, {}, {})

    def test_turf_stations_keep_parent_area_and_winding(self):
        # Source 1434 shares its long edge with the sparse lawn.
        tri = np.array([[137, 1.017, -581], [137, 0.785, -582], [136.5, 0.987, -581.5]])
        fan = tie(
            tri, [(-581.75, 0.849), (-581.5, 0.912), (-581.2, 0.989), (-581.1, 1.003)]
        )
        self.assertEqual(len(fan), 5)
        self.assertTrue(
            np.all(np.cross(fan[:, 1] - fan[:, 0], fan[:, 2] - fan[:, 0])[:, 1] > 0)
        )
        self.assertTrue(
            sh.union_all(sh.polygons(fan[:, :, ::2])).equals(sh.Polygon(tri[:, ::2]))
        )
        lip = fan[np.isclose(fan[:, :, 2], -581.2, rtol=0, atol=1e-7)]
        np.testing.assert_array_equal(lip, [[137, 0.989, -581.2], [137, 0.989, -581.2]])


if __name__ == "__main__":
    unittest.main()
