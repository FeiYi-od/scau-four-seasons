# SPDX-License-Identifier: GPL-3.0-only
"""The two edge profiles and the end of the older #492 cap, in mm."""

import unittest

import numpy as np
import shapely as sh
from paving_fillets import triangulate, west_line
from rim_geometry import Unbound


class EngineeringWedge(unittest.TestCase):
    ring = np.array(
        [
            [-1362000, 2096, -75600],
            [-1361938, 2072, -74546],
            [-1361906, 2064, -74002],
            [-1361884, 2060, -73628],
            [-1361876, 2070, -73492],
            [-1361800, 2068, -72200],
            [-1361744, 2054, -71248],
            [-1361730, 2044, -71010],
            [-1361730, 2044, -71000],
            [-1361750, 2044, -71000],
            [-1361776, 2042, -71000],
            [-1361776, 2042, -70986],
            [-1361770, 2040, -70862],
            [-1361800, 1994, -70500],
            [-1361820, 2038, -71010],
            [-1361828, 2048, -71214],
            [-1361864, 2064, -72132],
            [-1361916, 2068, -73458],
            [-1361920, 2062, -73560],
            [-1361936, 2064, -73968],
            [-1361960, 2074, -74580],
        ]
    )

    @classmethod
    def setUpClass(cls):
        cls.panels = np.stack([cls.ring, np.roll(cls.ring, -1, axis=0), cls.ring], axis=1)

    def test_keeps_every_corner_exactly(self):
        tri = triangulate(self.panels)
        self.assertEqual(len(tri), 19)
        np.testing.assert_array_equal(tri, triangulate(self.panels[::-1]))
        self.assertSetEqual(set(map(tuple, tri.reshape(-1, 3))), set(map(tuple, self.ring)))
        panels = sh.polygons(tri[:, :, ::2])
        self.assertEqual(sh.area(panels).sum(), 221464)
        self.assertTrue(sh.union_all(panels).equals(sh.Polygon(west_line)))

    def test_rejects_stale_lip_or_new_neighbour(self):
        for axis in range(3):
            changed = self.panels.copy()
            copies = (changed == self.ring[3]).all(axis=-1)
            changed[:, :, axis][copies] += 2
            with self.subTest(axis=axis), self.assertRaises(Unbound):
                triangulate(changed)
        with self.assertRaisesRegex(Unbound, "occupies"):
            triangulate(np.concatenate([self.panels, self.ring[[[0, 4, 16]]]]))
