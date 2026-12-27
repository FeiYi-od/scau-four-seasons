# SPDX-License-Identifier: GPL-3.0-only
"""Huashan 2–3, split paving and a continuous single-surface ramp."""
import unittest
import numpy as np

from game_relief import field
from lake_court import base_mesh, landing, rows, tie_in
from street_clearance import constraints

# Captured parent survey in cm. Half-metre knots include the legacy folds
# at z=-306 so this regression does not require another installed world.
GRID = np.array([
    [-136, -137.5, -144.5, -154, -164.5, -170, -174, -178, -182, -187, -191, -195, -199, -203],
    [-131.5, -133, -142.5, -152, -163.5, -171, -175, -179, -183, -187, -191, -195, -199, -203],
    [-125.75, -128, -138.5, -151, -157.5, -158.5, -162.5, -164.5, -166.5, -170.5, -173.5, -177.5, -180.5, -183.75],
    [-118.75, -124, -135.5, -141, -141, -142, -144, -145, -148, -151, -154, -157, -159.25, -161.5],
    [-111.75, -119, -123.5, -122.5, -120.5, -120.5, -120.5, -122.5, -124.5, -127.5, -130.5, -130.75, -132, -133.25],
    [-104.75, -105, -103, -101, -99, -97, -99, -101, -103, -105, -105.25, -105.5, -105.75, -106],
    [-99.25, -99, -97, -95, -93, -86.5, -88.5, -90.5, -92.5, -98, -98.25, -98.5, -98.75, -97.75],
])


def grade(points):
    frame = {"cell": .5, "x": -1168.5, "z": -308.5}
    return field(GRID, points[..., 0], points[..., 2], frame) * .01


class LakeCourt(unittest.TestCase):
    def test_contact_is_bound_to_the_survey_and_has_no_exposed_edge(self):
        x, z = np.meshgrid(np.linspace(-1162.22, -1168.32, 12), np.linspace(-309.35, -295.9, 33)[3:10])
        p = np.stack([x, 0 * x, z], 2).astype("<f4").astype(float)
        a, b, c, d = p[:-1, :-1], p[:-1, 1:], p[1:, :-1], p[1:, 1:]
        mesh = np.stack([a, b, c, c, b, d], 2).reshape(-1, 3, 3)
        contact = landing(mesh, grade)
        self.assertEqual(len(contact), 132)
        self.assertFalse((contact % 10).any())
        self.assertEqual(len(np.unique(contact.reshape(-1, 3), axis=0)), 84)
        xz, rise, _ = constraints(base_mesh(grade), contact * .001)
        border = ((np.abs(xz - [-1168.32, -308.09]) < .00001) |
                  (np.abs(xz - [-1162.22, -305.57]) < .00001)).any(1)
        self.assertLessEqual(rise[border].max(), .0001)
        self.assertAlmostEqual(rise.max(), .09965, places=4)
        with self.assertRaisesRegex(ValueError, "paving stations"):
            landing(mesh[1:], grade)

    def test_underlap_preserves_the_kerb_and_rejects_a_different_crossing(self):
        stone = np.array([[0., .020, 0], [0., .020, 1], [1., .020, 0], [0., -.85, 0]])
        tri = np.array([[0, 1, 2]])
        walk = np.array([[[0., 0., 0.], [0., 0., .5], [1., 0., 0.]]])
        paver = np.array([True, True, True, False])
        result = tie_in(stone, tri, paver, walk)
        self.assertAlmostEqual(result[0, 1] - result[3, 1], .87)
        np.testing.assert_array_equal(result[1], stone[1])
        self.assertLess(constraints(walk, result[tri])[1].max(), -.010)
        self.assertEqual([r[0] for r in rows(stone, result)], [0, 2, 3])
        with self.assertRaisesRegex(ValueError, "approach"):
            tie_in(stone, tri, paver, walk + [2., 0., 0.])


if __name__ == "__main__":
    unittest.main()
