# SPDX-License-Identifier: GPL-3.0-only
"""Independent checks of the street clearance projection."""
import unittest
from types import SimpleNamespace

import numpy as np

from paving_soil import prepare, top
from rim_geometry import Unbound


def level(pts):
    return np.zeros(len(pts))


def plaza(y=0):
    p = np.array([[0, y, 0], [0, y, 1], [1, y, 1], [1, y, 0]], dtype=float)
    return p[[[0, 1, 2], [2, 3, 0]]]


class PavingSoilTest(unittest.TestCase):
    def test_read_actual_top_not_original_plane_or_vertical_return(self):
        raw = np.array([*plaza(.012)[0], [1, .012, 1], [1, 0, 1], [0, .012, 1]])
        tape = SimpleNamespace(
            frames=[[1, -750, -2, 25, .0005, 1, False]], chunk=[0],
            patches={0: {0: np.rint(raw * 2000).astype(int).ravel().tolist()}},
        )
        self.assertTrue(np.allclose(top(tape, [0]), plaza(.012)[:1] + [-750, -2, 25]))
        tape.patches[0][0] = tape.patches[0][0][9:]
        with self.assertRaisesRegex(Unbound, "inverted"):
            top(tape, [0])
        del tape.patches[0][0]
        with self.assertRaisesRegex(Unbound, "missing"):
            top(tape, [0])

    def test_only_shared_point_needs_to_drop(self):
        for scale in (500, 1000, 2000):
            soil = np.rint(plaza(-.016) * scale).astype(int)
            soil[[0, 1], [0, 2], 1] = int(.042 * scale)
            s = prepare(plaza(), soil, level, scale)
            self.assertFalse(s.conflicts().size)
            result = s.solve()
            expected = soil.copy()
            expected[[0, 1], [0, 2], 1] = -int(.008 * scale)
            np.testing.assert_array_equal(result, expected)
            self.assertEqual(len(s.vertices), 4)
            np.testing.assert_array_equal(prepare(plaza(), result, level, scale).solve(), result)
            s.limits[:] = 0
            with self.assertRaisesRegex(Unbound, "subdivision"):
                s.solve()

    def test_contact_at_a_single_edge_does_not_lower_a_bank(self):
        soil = np.rint((plaza(.020) + [1, 0, 0]) * 1000).astype(int)
        s = prepare(plaza(), soil, level)
        self.assertEqual(len(s.faces), 0)
        np.testing.assert_array_equal(s.solve(), soil)

    def test_narrow_wedge_needs_local_subdivision_not_an_exposed_drop(self):
        bank = np.rint(plaza(.015) * 1000).astype(int)
        thin = plaza() * [.002, 1, .25] + [.49, 0, .4]
        s = prepare(thin, bank, level)
        self.assertTrue(s.conflicts().size)
        self.assertFalse(np.any(s.limits))
        with self.assertRaisesRegex(Unbound, "subdivision"):
            s.solve()

    def test_bed_is_a_hard_limit(self):
        soil = np.rint((plaza(.012) * [.5, 1, .5] + [.25, 0, .25]) * 1000).astype(int)
        s = prepare(plaza(-.033), soil, level)
        self.assertTrue(s.conflicts().size)
        with self.assertRaisesRegex(Unbound, "subdivision"):
            s.solve()
