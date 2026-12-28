# SPDX-License-Identifier: GPL-3.0-only
"""The grass cap of Qilin North 55 shares a 19 mm split with the lane."""

import unittest

import numpy as np
from qilin_bank import build, verify_footprints
from qilin_lane import BED, END, LIP, RETURN, matched, settle


class QilinLane(unittest.TestCase):
    def setUp(self):
        self.old = {
            (10, 8): np.array(
                [[[1089300, -15491, -578900], [1088400, -14830, -575300], BED]]
            ),
            (11, 403): np.array(
                [[[1088400, -14830, -575300], [1089300, -13904, -571300], LIP]]
            ),
            RETURN: np.array([[LIP, [1094900, -12755, -574300], END]]),
        }

    @staticmethod
    def grade(p):
        return np.where(p[..., 0] < 1089, -15.336, -14.305)

    def test_joint_uses_the_lower_existing_grass_corner(self):
        new = settle(self.old, self.grade)
        np.testing.assert_array_equal(new[10, 8][0, 1:], new[11, 403][0, [0, 2]])
        self.assertEqual(new[10, 8][0, 1, 1], -15342)
        np.testing.assert_array_equal(new[RETURN][0, [2, 0]], (END, BED))
        np.testing.assert_array_equal(self.old[RETURN][0, 0], LIP)
        with self.assertRaisesRegex(ValueError, "grade"):
            settle(new, self.grade)

    def test_new_stations_remain_paired_and_the_return_keeps_its_address(self):
        old = settle(self.old, self.grade)
        self.assertGreater(verify_footprints(self.old, old), 0)
        matched(old, old)
        stray = {key: tri.copy() for key, tri in old.items()}
        stray[11, 403][0, 2, 1] += 1
        with self.assertRaisesRegex(ValueError, "detached"):
            matched(old, stray)
        stray = {**old, RETURN: np.roll(old[RETURN], 1, axis=1)}
        with self.assertRaisesRegex(ValueError, "return"):
            matched(old, stray)

    def test_return_runs_from_two_to_zero_even_after_split(self):
        # Contact cells are half a metre across. The long edge is a signed
        # return and cannot be replaced with any newly cut interior edge.
        def terrain(p):
            r = abs(p[..., 0] - 1095) + abs(p[..., 2] + 575)
            return (
                -13.4915
                + (p[..., 0] - 1092) * 0.102
                + (p[..., 2] + 575.3) * 0.42
                + 0.15 * np.maximum(0, 1 - r)
            )

        parts = {RETURN: settle(self.old, self.grade)[RETURN]}
        revised, _ = build(parts, terrain, endpoints={RETURN: (2, 0, BED[::2])})
        self.assertGreater(len(revised[RETURN]), 1)
        np.testing.assert_array_equal(revised[RETURN][0, [2, 0]], (END, BED))


if __name__ == "__main__":
    unittest.main()
