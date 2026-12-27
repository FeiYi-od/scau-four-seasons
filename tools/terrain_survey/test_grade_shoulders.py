# SPDX-License-Identifier: GPL-3.0-only
"""Soil shared by multiple authors and clipped by independently mounted decks."""

import unittest

import numpy as np

from grade_shoulders import add_pegs, fit_bank
from street_clearance import constraints
from west_bank_grade import _boundary, refine


def flat(p):
    return np.zeros(p.shape[:-1])


def lawn():
    a, b, c, d = (0, -600, 0), (0, -600, 4000), (4000, -600, 0), (4000, -600, 4000)
    return np.array([[a, b, c], [c, b, d]])


def strip():
    # Slender approach: all of its intersections lie between source vertices.
    return np.array(
        [
            [[0.81, -0.064, -0.1], [0.81, -0.064, 2.1], [0.94, -0.064, -0.1]],
            [[0.94, -0.064, -0.1], [0.81, -0.064, 2.1], [0.94, -0.064, 2.1]],
        ]
    )


class GradeShoulders(unittest.TestCase):
    def test_raise_exposed_soil_below_every_clipped_deck_and_keep_shared_copies(self):
        mesh = lawn()
        keys = set(map(tuple, mesh.reshape(-1, 3)))
        original = mesh.copy()
        fitted = fit_bank(mesh, strip(), keys, flat)
        np.testing.assert_array_equal(mesh, original)
        np.testing.assert_array_equal(fitted[:, :, ::2], mesh[:, :, ::2])
        np.testing.assert_array_equal(fitted[0, 1], fitted[1, 1])
        np.testing.assert_array_equal(fitted[0, 2], fitted[1, 0])
        self.assertLessEqual(constraints(strip(), fitted / 2000)[1].max(), -0.01199)
        self.assertGreater(fitted[:, :, 1].max(), -120)
        self.assertFalse((fitted % 2).any())
        self.assertTrue((fitted[:, :, 1] >= mesh[:, :, 1]).all())

    def test_the_line_of_an_existing_crest_cannot_advance_into_a_hollow(self):
        mesh = lawn()
        mesh[0, 0, 1] = 100
        # Holding only the exposed tip would move the intersection line
        # between it and the two buried corners. Keep the entire facet.
        deck = strip().copy()
        deck[:, :, 1] += 1
        fitted = fit_bank(mesh, deck, set(map(tuple, mesh.reshape(-1, 3))), flat)
        np.testing.assert_array_equal(fitted[0], mesh[0])
        np.testing.assert_array_equal(fitted[1, :2], mesh[1, :2])
        self.assertGreater(fitted[1, 2, 1], mesh[1, 2, 1])

    def test_fixed_corner_and_other_floor_do_not_follow_the_fill(self):
        mesh = lawn()
        locked = tuple(mesh[0, 0])
        keys = set(map(tuple, mesh.reshape(-1, 3))) - {locked}
        fitted = fit_bank(mesh, strip(), keys, flat)
        self.assertEqual(tuple(fitted[0, 0]), locked)
        np.testing.assert_array_equal(fit_bank(mesh, strip(), set(), flat), mesh)
        with self.assertRaisesRegex(ValueError, "different support"):
            fit_bank(mesh, strip(), keys, lambda p: flat(p) + 3)

    def test_interior_knots_preserve_the_entire_original_perimeter(self):
        mesh = lawn()
        children, owner, extra = add_pegs(mesh, [0], flat, set(map(tuple, mesh[0])))
        self.assertTrue(extra)
        self.assertEqual(_boundary(children), _boundary(mesh))
        self.assertTrue((np.bincount(owner) % 2 == 1).all())
        for v in extra:
            self.assertGreater(v[0], 0)
            self.assertGreater(v[2], 0)
            self.assertLess(v[0] + v[2], 4000)

    def test_neighbour_across_a_long_edge_gets_the_same_two_stations(self):
        a, b, c, d = (0, -600, 0), (0, -600, 2000), (2000, -600, 0), (-8000, -600, 0)
        mesh = np.array([[a, b, c], [b, a, d], [a, (0, -600, -2000), d]])
        children, owner, _ = add_pegs(mesh, [0], flat, {a})
        self.assertEqual(_boundary(children), _boundary(mesh))
        self.assertEqual(np.bincount(owner)[1:].tolist(), [3, 3])
        self.assertIn((-2000, -600, 0), set(map(tuple, children.reshape(-1, 3))))

    def test_a_park_bend_never_inherits_the_west_bank_lip_rule(self):
        a, b = (-4000, 0, 0), (4000, 0, 0)
        mesh = np.array([[a, b, (0, 0, -4000)], [b, a, (0, 0, 4000)]])
        split = {}

        def sag(p):
            return -0.15 * np.maximum(0.0, 1.0 - abs(p[..., 0]) / 2)

        refine(mesh, [3, 4], split, sag)
        self.assertFalse(split)
        refine(mesh, [3, 4], split, lambda p: -2 * sag(p))
        self.assertEqual(set(split), {3, 4})
        self.assertEqual(_boundary(np.vstack(list(split.values()))), _boundary(mesh))
