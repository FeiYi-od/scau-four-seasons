# SPDX-License-Identifier: GPL-3.0-only
"""Apertures in the three measured entrance aprons."""

import unittest
from types import SimpleNamespace

import numpy as np

from pavement import FACULTY, approach, parents, settle
from street_clearance import constraints


class ApronBed(unittest.TestCase):
    def test_cafe_granite_with_one_uncovered_corner(self):
        # R74.3 6b238447cac1d1ff/8 paver 179 over the 125 mm lawn mesh.
        stone = np.array([[[-201.3, 2.48, -662], [-201.7, 2.428, -657.3], [-200.5, 2.58, -662]]])
        turf = np.array([[[-201.5, 2.48, -659.25], [-201.5, 2.48, -659], [-201.25, 2.48, -659.25]],
                         [[-201.25, 2.48, -659.25], [-201.5, 2.48, -659], [-201.25, 2.48, -659]],
                         [[-201.5, 2.48, -659], [-201.5, 2.48, -658.75], [-201.25, 2.48, -659]]])
        before = turf.copy()
        self.assertGreater(constraints(stone, turf)[1].max(), .02)
        fitted = settle(stone, turf, .002, set())
        np.testing.assert_array_equal(turf, before)
        np.testing.assert_array_equal(fitted[:, :, ::2], before[:, :, ::2])
        np.testing.assert_array_equal(fitted[1, :2], fitted[0, 2:0:-1])
        self.assertLessEqual(constraints(stone, fitted)[1].max(), -.003999)
        self.assertTrue((fitted[:, :, 1] <= turf[:, :, 1]).all())

    def test_west_lane_dual_pitch_corner_has_no_slit(self):
        turf = np.array([[[-720.25, 1.94, -22.25], [-720, 1.923, -22], [-720, 1.93, -22.25]],
                         [[-720, 1.93, -22.25], [-720, 1.924, -22], [-719.75, 1.916, -22]]])
        stone = turf.copy()
        stone[:, :, 1] = 1.911
        new = settle(stone, turf, .002, set())
        self.assertEqual(new[0, 1, 1], new[1, 1, 1])
        self.assertEqual(round(new[1, 1, 1] * 1000) % 2, 0)
        self.assertLess(constraints(stone, new)[1].max(), -.003999)
        with self.assertRaises(ValueError):
            settle(stone, turf, .002, {tuple(turf[0, 1])})

    def test_reject_partial_sidewalk_and_missing_anchor(self):
        site = SimpleNamespace(index={(FACULTY, 11): 0}, frames=[[2312, -72, 11, 360, .001, 2324, False]])
        fans = [[FACULTY, 11, 6191, 2312, 2324, 0, [], [[367, [], []]]]]
        self.assertEqual(approach(site, [], None), ([], set()))
        with self.assertRaisesRegex(ValueError, "partial"):
            approach(site, fans, None)
        site.index[FACULTY, 5] = 0
        site.blocks = [[FACULTY, 5, 0, 1376, 3270, 3270]]
        with self.assertRaisesRegex(ValueError, "frame"):
            parents(site, "faculty")


if __name__ == "__main__":
    unittest.main()
