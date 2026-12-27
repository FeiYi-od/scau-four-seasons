# SPDX-License-Identifier: GPL-3.0-only
import unittest

import numpy as np
import qilin_verge as verge


class QilinVerge(unittest.TestCase):
    def setUp(self):
        self.road = np.array(
            [
                [[0.0, 0.0, 0.0], [0.0, 0.0, 1.0], [1.0, 0.0, 0.0]],
                [[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [1.0, 0.0, 1.0]],
            ]
        )
        self.path = self.road.copy()
        self.path[:, :, 1] = 0.004

    def test_highest_grade_only_and_both_copies(self):
        deck = self.road.copy()
        deck[:, :, 1] = 0.001 + deck[:, :, 2] * 0.002
        joined = verge.course(np.r_[deck, self.road], self.path, [(0, 10)])
        np.testing.assert_array_equal(joined[:, :, ::2], self.path[:, :, ::2])
        np.testing.assert_allclose(joined[:, :, 1], [[0.004, -0.046, 0.004], [0.004, -0.046, 0.004]])
        np.testing.assert_allclose(self.path[:, :, 1], 0.004)

    def test_common_grade_at_half_millimetre_page_boundary(self):
        # Just like the cap on 6a01 and b9f8, these two pages disagree by
        # half a millimetre. Both can encode an integral millimetre exactly.
        self.path[1, 0, 1] += 0.0005
        self.road[:, :, 1] = -11.2074
        self.path[:, :, 1] -= 11.207
        joined = verge.course(self.road, self.path, [(10, 0)])
        np.testing.assert_allclose(joined[[0, 1], [2, 0], 1], [-11.256, -11.256])
        np.testing.assert_array_equal(joined[:, 1], self.path[:, 1])

    def test_vertices_do_not_prove_full_paving_cover(self):
        # All four corners touch the deck, but its centre is a hole.
        left = self.road.copy()
        left[:, :, 0] *= 0.4
        right = left.copy()
        right[:, :, 0] += 0.6
        with self.assertRaisesRegex(ValueError, "covered"):
            verge.course(np.r_[left, right], self.path, [(0, 10)])

    def test_different_level_and_lost_corner(self):
        path = self.path.copy()
        path[0, 1, 1] = 0.07
        with self.assertRaisesRegex(ValueError, "surface conflict"):
            verge.course(self.road, path, [(0, 10)])
        with self.assertRaisesRegex(ValueError, "surface conflict"):
            verge.course(self.road, self.path, [(4, 3)])

    def test_changed_ink_or_old_source(self):
        class Site:
            frames = ((1, 0, 0, 0, 0.001, 1, False),)

            def face(self, key):
                return 0, key

            def sample(self, i, key):
                return [0] * 9, verge.ASPHALT if key[-1] in verge.TOE[2] else self.ink

        site = Site()
        site.ink = [0, 0, 0, 0]
        with self.assertRaisesRegex(ValueError, "material"):
            verge.fit(site)
        site.ink = verge.CONCRETE
        with self.assertRaisesRegex(ValueError, "Stale"):
            verge.fit(site)
