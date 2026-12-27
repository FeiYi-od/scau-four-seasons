# SPDX-License-Identifier: GPL-3.0-only
"""The rounding pass must not introduce an intersection with a third floor."""

import unittest

import numpy as np
from edge_cover import crossing, separates
from ground_edges import PAVING, pairs, returns, reunite


def panel(verts, y=0):
    return [(x, y, z) for x, z in verts]


FINE = panel([(0, 0), (0, 2000), (2000, 0)], 1)
COARSE = panel([(2000, 0), (0, 2000), (2000, 2000)])
ENTER = [(50, 20), (60, 200), (400, 90)]


class Crossings(unittest.TestCase):
    def test_welding_both_ends_to_the_bed_can_worsen_the_interior(self):
        # A half-metre contact crest under an old edge. After the
        # proposed weld each endpoint is perfect but the gap at its
        # midpoint goes from 155 mm to 255 mm. Keep the two courses.
        def grade(p):
            x, z = p[..., 0], p[..., 2]
            return 0.255 * np.maximum(0, 1 - abs(2 * x - 1) - abs(2 * z))

        points = np.array([[[0, 0, 0], [0, 0, 2000], [2000, 400, 0]]])
        corners = np.array([2])
        shift = np.array([-400])
        np.testing.assert_array_equal(separates(points, corners, shift, grade, 2000), [0])
        # Same corners on a uniform support can and should meet.
        np.testing.assert_array_equal(
            separates(points, corners, shift, lambda p: np.zeros(p.shape[:-1]), 2000), []
        )
        self.assertEqual(points[0, 2, 1], 400)

    def test_only_real_area_overlap_inside_swept_height_interval(self):
        # A neighbour shares no corner with the two courses. Verify both
        # slopes of a split edge, touching only, and two disjoint levels.
        for other, change, guard in [
            (panel(ENTER, -8), -1, True),
            (panel(ENTER, -9), -1, False),
            (panel(ENTER, 4000), -1, False),
            (panel(ENTER, 15), 9, True),
            (panel([(0, 0), (-50, -4), (-100, 0)]), 1, False),
            (panel([(10, 0), (200, 0), (100, -100)]), -1, False),
            (panel([(100, -100), (100, 100), (200, 0)]), -1, True),
            (COARSE, 1, False),
        ]:
            pts = np.array([FINE, other], dtype="i8")
            hold = crossing(pts, np.array([1]), np.array([change]))
            self.assertEqual(hold.tolist(), [guard, False])

    def test_read_only_soil_blocks_weld_without_adding_a_corner_or_a_return(self):
        pts = np.array([FINE, COARSE], dtype="i8")
        vertices = np.array([[0, 1, 2], [2, 1, 3]])
        context = np.array([panel(ENTER)], dtype="i8")
        i, j = pairs(vertices)
        changed, _, _ = reunite(
            vertices, pts, np.full(2, PAVING[0]), np.array([1, 2]),
            np.zeros(2, dtype=bool), lambda q: np.full(q.shape[:-1], 0.005), i, j, context=context,
        )
        self.assertEqual(len(changed), 0)
        np.testing.assert_array_equal(pts, [FINE, COARSE])
        np.testing.assert_array_equal(context, [panel(ENTER)])
        self.assertEqual(len(crossing(pts, i, np.array([-1]), context=context)), len(pts))

    def test_welds_open_ground_and_returns_the_protected_edge(self):
        for protected in (False, True):
            pts = np.array([FINE, COARSE, panel(ENTER, 0 if protected else 300)], dtype="i8")
            vertices = np.array([[0, 1, 2], [2, 1, 3], [4, 5, 6]])
            step = np.array([1, 2, 1])
            ink = np.array([PAVING[0]] * 3)
            locked = np.zeros(3, dtype=bool)

            def grade(q):
                return np.full(q.shape[:-1], 0.005)

            i, j = pairs(vertices)
            changed, _, _ = reunite(vertices, pts, ink, step, locked, grade, i, j)
            wall, a, b = returns(pts, step, locked, ink, grade, i, j)
            if protected:
                self.assertEqual(len(changed), 0)
                self.assertEqual(len(wall), 1)
                self.assertEqual(pts[0].tolist(), [list(v) for v in FINE])
                self.assertEqual((abs(a[0]), abs(b[0])), (1, 1))
            else:
                self.assertEqual(len(changed), 2)
                self.assertEqual(len(wall), 0)
                self.assertEqual(pts[0, :, 1].tolist(), [1, 0, 0])

    def test_crossing_slivers_in_both_directions(self):
        # The long horizontal strip crosses the vertical strip in the
        # middle. No vertex of either lies inside the other.
        x = panel([(-900, 0), (900, 0), (900, -8)])
        z = panel([(0, -900), (0, 900), (8, 900)])
        pts = np.array([x, z], dtype="i8")
        self.assertEqual(crossing(pts, np.array([2, 3]), np.array([1, -1])).tolist(), [True, True])
        self.assertFalse(crossing(pts, np.array([], dtype=int), np.array([])).any())


if __name__ == "__main__":
    unittest.main()
