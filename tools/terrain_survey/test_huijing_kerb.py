# SPDX-License-Identifier: GPL-3.0-only
import unittest
from copy import deepcopy
from unittest.mock import patch

import huijing_kerb as kerb
import numpy as np
from rim_geometry import Unbound

# Stone 526 and the four actual adjacent asphalt faces. The middle knot
# is 3 mm lower than a straight interpolation of the original stone edge.
CELLS = {
    526: [[-12200, 2298, 19400], [-7600, 2282, 19100], [-12200, 2296, 19100]],
    847: [[-8413, 2285, 19694], [-7600, 2282, 19100], [-8750, 2283, 19175]],
    867: [[-9900, 2287, 19250], [-9562, 2289, 19769], [-8750, 2283, 19175]],
    870: [[-11050, 2292, 19325], [-10712, 2294, 19844], [-9900, 2287, 19250]],
    892: [[-12200, 2298, 19400], [-11288, 2297, 19881], [-11050, 2292, 19325]],
}


@patch.object(kerb, "CHAINS", {526: kerb.CHAINS[526]})
class Kerb(unittest.TestCase):
    def test_follow_four_untouched_segments_inside_original_stone(self):
        pieces = kerb.split_stones(CELLS)[526]
        self.assertEqual(pieces.shape, (4, 3, 3))
        for tri, donor in zip(pieces, reversed(kerb.CHAINS[526]), strict=True):
            a, b, c = tri.tolist()
            self.assertEqual(CELLS[donor][CELLS[donor].index(a) - 1], b)
            self.assertEqual(c, CELLS[526][2])

        def area(batch):
            return np.cross(batch[:, 1] - batch[:, 0], batch[:, 2] - batch[:, 0])[:, 1]

        self.assertTrue((area(pieces) > 0).all())
        self.assertEqual(area(pieces).sum(), area(np.array([CELLS[526]]))[0])

    def test_refuse_disconnected_knots_new_outline_or_higher_step(self):
        for pointers, axis, delta in (
            ([(847, 2)], 1, 1),
            ([(867, 0), (870, 2)], 2, 1),
            ([(867, 0), (870, 2)], 1, -1),
        ):
            edited = deepcopy(CELLS)
            for face, i in pointers:
                edited[face][i][axis] += delta
            with self.assertRaises(Unbound):
                kerb.split_stones(edited)
