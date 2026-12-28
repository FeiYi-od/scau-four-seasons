# SPDX-License-Identifier: GPL-3.0-only
"""The hsarch-banks lowering may not leave a gap under the stone path."""

import unittest
from collections import Counter

import numpy as np

from huashan_kerb import close


# b3405fd77b75ca5d / 7 / 79 after fit to the signed Blender bank. All
# coordinates are in the source 2 mm frame at (-1221, -9, -357).
VERTICES = np.array([
    [-7100, 1875, -5750], [-6879, 1866, -5850], [-6657, 1859, -5950],
    [-6436, 1855, -6050], [-6214, 1860, -6150], [-6000, 1850, -6000],
    [-5993, 1865, -6250], [-5771, 1825, -6350], [-5550, 1837, -6450],
    [-5500, 1832, -6000], [-5450, 1840, -6267], [-5350, 1839, -6083], [-5250, 1823, -5900],
])
FAN = VERTICES[np.array([
    [12, 5, 0], [9, 5, 12], [5, 1, 0], [11, 9, 12], [3, 2, 5], [2, 1, 5], [4, 3, 5],
    [6, 4, 5], [9, 7, 5], [7, 6, 5], [7, 10, 8], [10, 7, 9], [11, 10, 9],
])]
TURF = np.array([[-5550, 1876, -6450], VERTICES[0], VERTICES[-1]])
SLAB = np.array([[-5750, 1899, -6650], TURF[1], TURF[0]])


def edges(triangles):
    return Counter((tuple(p), tuple(q)) for tri in triangles for p, q in zip(tri, np.roll(tri, -1, axis=0)))


class HuashanKerb(unittest.TestCase):
    def test_vertical_returns_join_all_seven_edges_without_moving_the_top_or_heights(self):
        lawn, path = close(TURF, SLAB, FAN)
        np.testing.assert_array_equal(path[0], SLAB)
        np.testing.assert_array_equal(lawn[:, :, 1], FAN[:, :, 1])
        changed = np.any(lawn != FAN, axis=2)
        moved = np.unique(FAN[changed], axis=0)
        np.testing.assert_array_equal(moved, VERTICES[[1, 2, 3, 4, 6, 7]])
        # Every exposed lower edge has one precise reverse twin on the
        # return. There is no projected apron and no second top triangle.
        bank, kerb = edges(lawn), edges(path[1:])
        self.assertEqual(sum(kerb[q, p] == 1 for p, q in bank), 7)
        self.assertEqual(kerb[tuple(TURF[0]), tuple(TURF[1])], 1)
        self.assertEqual(len(path), 9)
        a, b, c = path[1:].transpose(1, 0, 2)
        self.assertTrue((np.cross(b - a, c - a)[:, 1] == 0).all())
        all_edges = edges(np.concatenate((lawn, path)))
        self.assertTrue(all(n == 1 for n in all_edges.values()))
        self.assertEqual(sum((b, a) not in all_edges for a, b in all_edges), 8)

    def test_reject_stale_ownership_split_or_depth(self):
        with self.assertRaisesRegex(ValueError, "unmatched"):
            close(TURF, SLAB[::-1], FAN)
        with self.assertRaisesRegex(ValueError, "subdivision"):
            close(TURF, SLAB, FAN[:-2])
        changed = FAN.copy()
        changed[2, 1, 2] += 1
        with self.assertRaisesRegex(ValueError, "directed"):
            close(TURF, SLAB, changed)
        changed = FAN.copy()
        changed[(FAN == VERTICES[7]).all(2), 1] -= 2
        with self.assertRaisesRegex(ValueError, "depth"):
            close(TURF, SLAB, changed)


if __name__ == "__main__":
    unittest.main()
