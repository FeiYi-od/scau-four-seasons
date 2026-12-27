# SPDX-License-Identifier: GPL-3.0-only
"""Surveyed tree 2089. Keep the long edges and their pre-existing halves identical."""

import unittest
from hashlib import sha256

import numpy as np

from songshan_root import STITCH, paired_slope

A = [-10400, 1505, -163500]
B = [-3400, 1318, -168400]
C = [-500, 1281, -168400]
ROOT = [-6000, 1374, -166100]
WEST = [-6900, 527, -166000]
EAST = [-5400, 1242, -166000]
LOW = [-8300, 1406, -166000]
HIGH = [-5000, 1401, -164800]
FAR = [300, 1300, -166000]
W = [-8650, 1016, -164750]
E = [-5700, 1308, -166050]
BED = np.array(
    [
        [C, EAST, FAR],
        [A, HIGH, EAST],
        [HIGH, FAR, EAST],
        [C, B, ROOT],
        [A, WEST, LOW],
        [WEST, B, LOW],
        [WEST, W, ROOT],
        [WEST, ROOT, B],
        [W, A, ROOT],
        [EAST, C, ROOT],
        [EAST, E, A],
        [E, ROOT, A],
    ]
)


def measured(points):
    return np.array([{-6.9: 1.3935, -5.4: 1.374}[x] for x, _, _ in points])


class TreeBedTest(unittest.TestCase):
    def test_repair_only_four_levels_and_retain_the_surveyed_root(self):
        self.assertEqual(sha256(BED.astype("<i4").tobytes()).hexdigest(), STITCH)
        result = paired_slope(BED, measured)
        np.testing.assert_array_equal(result[:, :, ::2], BED[:, :, ::2])
        expected = BED.copy()
        for old, level in ((WEST, 1389), (EAST, 1370), (W, 1447), (E, 1372)):
            expected[:, :, 1][(BED == old).all(2)] = level
        np.testing.assert_array_equal(result, expected)
        np.testing.assert_array_equal(result[3], BED[3])
        np.testing.assert_array_equal(result[6, 1] * 2, result[6, 0] + A)
        np.testing.assert_array_equal(result[10, 1] * 2, result[10, 0] + ROOT)
        self.assertEqual(np.count_nonzero(result != BED), 13)

    def test_missing_half_is_rejected_before_the_other_half_is_moved(self):
        for i in [6, 8, 10, 11]:
            with self.assertRaisesRegex(ValueError, "junction"):
                paired_slope(np.delete(BED, i, axis=0), measured)


if __name__ == "__main__":
    unittest.main()
