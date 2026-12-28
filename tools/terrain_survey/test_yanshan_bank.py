# SPDX-License-Identifier: GPL-3.0-only
"""Yanshan hall 4. Check both tapered ends and the two internal corners."""

import unittest

import numpy as np
import shapely as sh

from game_relief import FACES
from yanshan_bank import open_bank, side


class Bank(unittest.TestCase):
    def test_thin_end_keeps_winding_area_and_exact_profiles(self):
        # Source grid is 2 mm. The two edge profiles meet at either end.
        for rise in [(0, 181), (181, 287), (287, 287), (287, 0)]:
            a, b = np.array([0, 100, 0]), np.array([1450, 160, 500])
            high_a, high_b = a + [0, rise[0], 0], b + [0, rise[1], 0]
            faces = np.asarray(side(a, b, high_a, high_b))
            cross = np.cross(faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0])
            self.assertTrue(np.all(cross[:, 1] == 0))
            self.assertTrue(np.all(cross[:, 0] > 0))
            self.assertTrue(np.all(cross[:, 2] < 0))
            np.testing.assert_array_equal(cross.sum(0), np.array([500, 0, -1450]) * sum(rise))
            np.testing.assert_array_equal(np.unique(faces[:, :, ::2].reshape(-1, 2), axis=0), [a[::2], b[::2]])

    def test_check_uses_all_band_frames_but_not_a_window_above_the_grass(self):
        frames = [[1, 54, 5, -583, .0005, 1, False], [1, 65, 12, -601, .002, 1, False]]
        raw = np.zeros(2, dtype=FACES)
        edges = sh.linestrings([[[62.8, -581.8], [62.8, -580.4]]])
        raw["p"][0] = [[62.8, 5.1, -581.6], [62.8, 5.6, -581.6], [62.8, 5.1, -581.0]]
        raw["p"][1] = [[62.8, 2.1, -581.8], [62.8, 3.3, -580.4], [62.0, 3.3, -580.4]]
        open_bank(raw, frames, [1, 2], edges, 2.008, 4.634)
        raw["p"][0, :, 1] -= 2.9
        with self.assertRaisesRegex(ValueError, "existing"):
            open_bank(raw, frames, [1, 2], edges, 2.008, 4.634)


if __name__ == "__main__":
    unittest.main()
