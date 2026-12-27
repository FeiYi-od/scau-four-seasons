# SPDX-License-Identifier: GPL-3.0-only
"""Shared edge under the east stair's two wall bases, WSP fragment 6191."""

from copy import deepcopy
from types import SimpleNamespace
import unittest

import numpy as np

from faculty_walk import MAIN, finish


class FacultyWalk(unittest.TestCase):
    def setUp(self):
        # World millimetres of the two apron corners and two survey probes.
        raw = {
            1359: [[-92500, 2972, 352000], [-92500, 2969, 352250], [-92250, 3011, 352000]],
            1360: [[-92500, 2972, 352000], [-92250, 3011, 352000], [-92375, 2988, 351875]],
            730: [[-94875, 2775, 349875], [-94875, 2764, 350000], [-94750, 2780, 349875]],
            1121: [[-93500, 2910, 351250], [-93500, 2878, 351500], [-93250, 2894, 351250]],
        }
        self.old = {k: (np.array(t) - [-72000, 11000, 360000]).ravel().tolist()
                    for k, t in raw.items()}
        self.site = SimpleNamespace(
            index={MAIN: 0}, frames=[[2312, -72, 11, 360, .001, 2324, False]],
            blocks=[[*MAIN, 0, 6191, 2312, 2324]], face=lambda key: (0, key[-1]),
            sample=lambda _, face: (self.old[face], [153, 183, 97, 4]),
        )
        self.limits = {1359: np.array([2947, 2932, 2949]), 1360: np.array([2947, 2949, 2936]),
                       730: np.array([2717, 2751, 2748]), 1121: np.array([2867, 2878, 2879])}

        def edit(k, y):
            previous = self.old[k].copy()
            previous[1::3] = [h - 11000 for h in y]
            return [k, self.old[k], previous]

        self.fans = [[*MAIN, 6191, 2312, 2324, 0, [], [edit(1360, self.limits[1360])]]]
        self.edits = [[*MAIN, 6191, *edit(1359, [2972, 2945, 3011])],
                      [*MAIN, 6191, *edit(730, [2775, 2745, 2780])]]

    def test_weld_without_replacing_earlier_cuts(self):
        fans = deepcopy(self.fans)
        finish(self.site, self.fans, self.limits, self.edits)
        rows = {r[3]: r[-1] for r in self.edits}
        self.assertEqual(set(rows), {1359, 730, 1121})
        for face, row in rows.items():
            np.testing.assert_array_equal(np.reshape(row, (3, 3))[:, ::2],
                                          np.reshape(self.old[face], (3, 3))[:, ::2])
        self.assertEqual(rows[1359][:3], fans[0][-1][0][-1][:3])
        self.assertEqual(rows[1359][6:], fans[0][-1][0][-1][3:6])
        self.assertEqual([h + 11000 for h in rows[730][1::3]], [2717, 2745, 2748])
        self.assertEqual([h + 11000 for h in rows[1121][1::3]], self.limits[1121].tolist())
        snapshot = deepcopy(self.edits)
        finish(self.site, self.fans, self.limits, self.edits)
        self.assertEqual(self.edits, snapshot)
        self.assertEqual(self.fans, fans)

    def test_stale_asphalt_or_split_edge_is_rejected(self):
        for axis, delta, error in [(1, 1, "stale"), (1, -1, "split"), (2, 1, "stale")]:
            fans = deepcopy(self.fans)
            fans[0][-1][0][-1][axis] += delta
            with self.assertRaisesRegex(ValueError, error):
                finish(self.site, fans, self.limits, deepcopy(self.edits))


if __name__ == "__main__":
    unittest.main()
