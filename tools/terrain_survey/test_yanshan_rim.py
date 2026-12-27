# SPDX-License-Identifier: GPL-3.0-only
"""The sloping grass return is not a walkable horizontal plane."""

import unittest
from collections import Counter
from itertools import pairwise

import numpy as np
import shapely as sh
from yanshan_rim import bridge, contour

# db327f2c07a2981a /11:21,22 and /10:36,37,39,40,41,42,51
BANK = np.array(
    [
        [144800 + 3400 * i, h, -583000 - 100 * min(i, 7)]
        for i, h in enumerate([240, 92, -84, -288, -658, -1266, -1520, -1466, -1446])
    ]
)
THIRD = np.array(
    [[149000, -6, -583700]] * 2
    + [[153700, -240, -583600]] * 2
    + [[160500, -676, -583700]] * 2
    + [[166300, -1064, -583700]] * 2
)
SOURCE = np.array(
    [[a, b, c] for (a, b), c in zip(pairwise(BANK), THIRD, strict=True)]
    + [[[163100, -822, -583200], BANK[-1], BANK[0]]]
)


class RimTest(unittest.TestCase):
    def test_only_the_opening_is_filled(self):
        bank = contour(SOURCE)
        np.testing.assert_array_equal(bank, BANK)
        panels = bridge(bank)
        self.assertEqual(len(panels), 22)
        cells = sh.polygons(panels[:, :, ::2])
        self.assertEqual(sh.area(cells).sum(), 1190000)
        shape = sh.union_all(cells)
        self.assertEqual(shape.area, 1190000)
        self.assertTrue(shape.equals(sh.Polygon(BANK[:, ::2])))
        old = sh.polygons(SOURCE[:, :, ::2])
        self.assertEqual(
            sh.area(sh.intersection(shape, old[sh.area(old) > 0])).sum(), 0
        )

    def test_opposite_edges_cancel_in_xyz_and_no_knots_move(self):
        counts = Counter()
        for tri in bridge(BANK):
            for a, b in zip(tri, np.roll(tri, -1, axis=0), strict=True):
                counts[tuple(a), tuple(b)] += 1
        # Exact midpoint of the short vertical return on 42. No new
        # vertex on the 27.2 m edge retained by the old fan of 51.
        outer = [*BANK[:-1], (BANK[-1] + BANK[-2]) // 2, BANK[-1], BANK[0]]
        for a, b in pairwise(outer):
            counts[tuple(a), tuple(b)] += 1
        for (a, b), count in counts.items():
            self.assertEqual(count, 1)
            self.assertEqual(counts[b, a], 1)

    def test_reject_each_displaced_upstream_face(self):
        for i in range(len(SOURCE)):
            changed = SOURCE.copy()
            changed[i, 2, 1] += 2
            with self.assertRaisesRegex(ValueError, "rim source"):
                contour(changed)


if __name__ == "__main__":
    unittest.main()
