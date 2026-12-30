# SPDX-License-Identifier: GPL-3.0-only
"""Existing verge 314 and the 16 bordering soil faces in f6df.../19."""

import unittest
from hashlib import sha256

import numpy as np

from songshan_trough import FRONT, reunite

# Surveyed Y is recorded separately. Retain every original XZ and face.
VERTICES = np.array(
    [
        [-30200, 1452, -172600],
        [-29400, 1550, -168800],
        [-29200, 1548, -168800],
        [-29100, 1608, -165000],
        [-28700, 1425, -165000],
        [-28300, 1597, -164900],
        [-28200, 1644, -161200],
        [-28000, 697, -161200],
        [-27900, 1661, -159300],
        [-27400, 1628, -161100],
        [-27340, 899, -158820],
        [-27300, 413, -157300],
        [-26700, 1725, -153500],
        [-26500, 667, -153500],
        [-26500, 1669, -157200],
        [-25900, 1592, -153400],
        [-25800, 1006, -149700],
        [-25500, 1763, -147800],
        [-25400, 1597, -149600],
        [-25100, 1405, -145900],
        [-24900, 1750, -145800],
        [-24400, 1738, -142000],
        [-24300, 1706, -153200],
        [-23800, 1741, -149400],
        [-23300, 1643, -156800],
    ]
)
INDEX = np.array(
    [
        [4, 2, 1],
        [1, 2, 0],
        [14, 13, 15],
        [19, 21, 20],
        [11, 14, 9],
        [2, 4, 5],
        [11, 10, 7],
        [18, 19, 20],
        [13, 14, 11],
        [7, 5, 4],
        [15, 16, 18],
        [19, 18, 16],
        [5, 7, 9],
        [16, 15, 13],
        [10, 9, 7],
        [14, 15, 24],
        [18, 22, 15],
        [22, 24, 15],
        [18, 20, 23],
        [22, 18, 23],
        [11, 6, 8],
        [8, 12, 11],
        [12, 17, 16],
        [21, 19, 17],
        [19, 16, 17],
        [16, 13, 12],
        [13, 11, 12],
        [3, 6, 4],
        [11, 7, 6],
        [7, 4, 6],
        [4, 1, 3],
    ]
)
FACES = VERTICES[INDEX]


def measured(p):
    np.testing.assert_array_equal(
        np.rint(p * 1000), VERTICES[[4, 7, 11, 13, 15, 16, 18, 19]]
    )
    return np.array([1.607, 1.648, 1.6835, 1.7275, 1.725, 1.752, 1.751, 1.765])


class SongshanVergeTest(unittest.TestCase):
    def test_match_every_copy_and_leave_the_kerb_fixed(self):
        self.assertEqual(sha256(FACES.astype("<i4").tobytes()).hexdigest(), FRONT)
        unique = VERTICES.copy()
        unique[[4, 7, 10, 11, 13, 15, 16, 18, 19], 1] = [
            1602,
            1643,
            1658,
            1678,
            1722,
            1720,
            1747,
            1746,
            1760,
        ]
        result = reunite(FACES, measured)
        self.assertEqual(np.count_nonzero(FACES != result), 49)
        np.testing.assert_array_equal(FACES[:, :, ::2], result[:, :, ::2])
        np.testing.assert_array_equal(result, unique[INDEX])
        # The active edge of 314 is whole on one triangle and divided
        # into a 2:3 pair on the other. Both sides stay collinear.
        np.testing.assert_array_equal(
            3 * result[4, 0] + 2 * result[4, 2], 5 * result[6, 1]
        )
        np.testing.assert_array_equal(result[6, 1], result[14, 0])
        normal = np.cross(result[:, 1] - result[:, 0], result[:, 2] - result[:, 0])
        self.assertTrue((normal[:, 1] / np.linalg.norm(normal, axis=1) > 0.98).all())

    def test_reject_an_incomplete_corner_star(self):
        for row, column in ((6, 1), (28, 0), (30, 0)):
            changed = FACES.copy()
            changed[row, column, 1] += 1
            with self.assertRaisesRegex(ValueError, "unpaired"):
                reunite(changed, measured)


if __name__ == "__main__":
    unittest.main()
