# SPDX-License-Identifier: GPL-3.0-only
"""Hidden shared turf stations at the 0cbe/47e7 page boundary."""
import unittest

import numpy as np
import shapely as sh
from engineering_soil import lower, western_edge
from rim_geometry import Unbound


def flat(pts):
    return np.zeros(pts.shape[:-1])


class EngineeringSoil(unittest.TestCase):
    def setUp(self):
        # A .5 m square with a complete centre ring. Each outer edge is
        # shared with a second, uncovered triangle on the same grass bed.
        ring = np.array([[-125, -2, -125], [-125, -2, 125], [125, -2, 125], [125, -2, -125]])
        middle = [0, -2, 0]
        sides = np.roll(ring, -1, axis=0)
        self.soil = np.array(
            [[middle, p, q] for p, q in zip(ring, sides, strict=True)]
            + [[q, p, p + q + [0, 2, 0]] for p, q in zip(ring, sides, strict=True)]
        )
        self.grass = np.ones(len(self.soil), dtype=bool)
        self.zone = sh.box(-500, -500, 500, 500)

    def test_one_closed_ring_all_copies_no_exposed_changes(self):
        original = self.soil.copy()
        after, moved, count = lower(self.soil, self.grass, self.zone, flat)
        self.assertEqual(count, 1)
        np.testing.assert_array_equal(moved, np.arange(8) < 4)
        np.testing.assert_array_equal(original, self.soil)
        original[:4, 0, 1] = -16  # Exactly 32 mm beneath the contact bed.
        np.testing.assert_array_equal(after, original)
        retry, touched, count = lower(after, self.grass, self.zone, flat)
        self.assertFalse(touched.any() or count)
        np.testing.assert_array_equal(retry, after)

    def test_even_a_submillimetre_exposed_wedge_protects_the_ring(self):
        zone = self.zone.difference(sh.box(-81, 0, -80, 1))
        after, moved, count = lower(self.soil, self.grass, zone, flat)
        self.assertFalse(moved.any() or count)
        np.testing.assert_array_equal(after, self.soil)

    def test_other_material_or_flipped_neighbour_cannot_move(self):
        for flip in (False, True):
            soil, grass = self.soil.copy(), self.grass.copy()
            if flip:
                soil[1] = soil[1, ::-1]
            else:
                grass[1] = False
            after, moved, count = lower(soil, grass, self.zone, flat)
            self.assertFalse(moved.any() or count)
            np.testing.assert_array_equal(after, soil)

    def test_missing_or_double_owner_rejected(self):
        for idx in ([1, 2, 3, 4, 5, 6, 7], [*range(8), 1]):
            with self.assertRaisesRegex(Unbound, "open"):
                lower(self.soil[idx], self.grass[idx], self.zone, flat)

    def test_station_where_two_layers_touch_cannot_be_reseated(self):
        second = self.soil.copy()
        second[np.any(second[:, :, ::2] != 0, axis=2), 1] -= 2
        with self.assertRaisesRegex(Unbound, "open"):
            lower(np.vstack((self.soil, second)), np.tile(self.grass, 2), self.zone, flat)

    def test_signed_west_edge_requires_contact_without_overlap(self):
        west = np.array([
            [-1362000, -75600], [-1361730, -71010], [-1361730, -71000],
            [-1361776, -71000], [-1361776, -70986], [-1361770, -70862], [-1361800, -70500],
        ])
        a, b = west[:2] * 2
        road = sh.Polygon([a, b, b + [200, 0], a + [200, 0]])
        self.assertEqual(western_edge(road, west).area - road.area, 221464 * 4)
        for site, line in (
            (road, west + [0, 1]),
            (road, west.astype(float)),
            (road.buffer(1), west),
            (road.buffer(-1), west),
        ):
            with self.assertRaisesRegex(Unbound, "west"):
                western_edge(site, line)
