# SPDX-License-Identifier: GPL-3.0-only
"""Small geometry-only tests, independent of the installed campus."""
import unittest
from types import SimpleNamespace

import numpy as np
import shapely as sh

import lawn_contacts as audit
import lawn_trials as trial
from rim_geometry import Unbound


def surface(height):
    return np.array([[[0, height, 0], [0, height, 2], [2, height, 0]]], dtype=float)


def edges(a, b):
    return np.array([t for j in range(3) for t in
                     ((a[j-1], a[j], b[j]), (a[j-1], b[j], b[j-1]))])


class Contacts(unittest.TestCase):
    def test_direction_and_parent_corners(self):
        line = sh.LineString([[-4, 0], [4, 0]])
        tri = sh.polygons(surface(0)[:, :, ::2])
        points = audit.survey_points(line, tri, np.array([1., .4]), lambda p: p[:, 1] * .1, 4.)
        turns = [q["point"] for q in points if q["role"] == "approach"]
        self.assertTrue(np.allclose([turns[0], turns[-1]], [[-1, .04, .4], [3, .04, .4]]))
        cross = [q["point"] for q in points if q["role"] == "transverse"]
        self.assertIn([1., 0, 0], cross)
        self.assertGreater(cross[-1][2], 2)
        self.assertEqual(sum(q["role"] == "parent" for q in points), 4)
        reverse = audit.orientation(sh.reverse(line), np.array([1., .4]))
        self.assertTrue(np.allclose(reverse[0], [-1, 0]))

    def test_scope_tree_and_material_are_separate(self):
        site = dict(scope="campus", way={"type": "service"}, edge=False)
        args = [site, {"reason": "ground"}, True, True, [0xB5AD9900], 1.5, False, 0]
        self.assertEqual(audit.screen(*args), "candidate")
        for n, x, reason in ((1, {"reason": "multi"}, "multi"), (1, {"reason": "blocked"}, "blocked"),
                             (2, False, "derived"), (3, False, "material"),
                             (4, [0xE2DFA900], "material"), (5, .9, "tree"),
                             (6, True, "reserved"), (7, .1, "raised")):
            other = args.copy()
            other[n] = x
            self.assertEqual(audit.screen(*other), reason)
        site["way"]["type"] = "steps"
        self.assertEqual(audit.screen(*args), "no-road-or-stairs")

    def test_different_contact_or_plan_invalidates_survey(self):
        hit = dict(id="surface.ground.0.0", clear=True, y=.001)
        row = dict(id=1, point=[1, 0, 1], bed=0, levels=[], hits=[hit] * 3, road=hit, reason="ground")
        sample = dict(rows=[row], source="one", world="a", plan="A")
        self.assertEqual(audit.validate_samples([row], sample, "one", "a", "A"), [row])
        for fields in (("two", "a", "A"), ("one", "a", "B"), ("one", "b", "A")):
            with self.assertRaises(ValueError):
                audit.validate_samples([row], sample, *fields)
        row["levels"].append({"id": "surface.stairs"})
        with self.assertRaisesRegex(ValueError, "unconfirmed"):
            audit.validate_samples([row], sample, "one", "a", "A")

    def test_interior_grade_spike(self):
        g = SimpleNamespace(frame=dict(x=0, z=0, cell=2, cols=2, rows=2), grid=np.zeros(4),
                            index=np.array([1, 0, 0, 0]), offsets=np.zeros((2, 25)))
        self.assertTrue(np.allclose(trial.contact_limits(surface(.003), g), [.003, .003]))
        g.offsets[1, 6] = 2
        with self.assertRaisesRegex(Unbound, "grade"):
            trial.contact_limits(surface(.003), g)

    def test_lift_stays_below_other_surfaces(self):
        deck, old, grass = surface(.003), surface(-.017), surface(-.006)
        ink = np.array([0x99B76104, 0x99958A28])
        cover = np.concatenate([grass, surface(.080)])
        proof = trial.terrain(deck, old, cover, ink)
        self.assertAlmostEqual(proof["clearance"], .009)
        with self.assertRaisesRegex(Unbound, "stripe"):
            trial.terrain(deck, old, cover, np.array([ink[0], 0xE2DFA900]))
        with self.assertRaisesRegex(Unbound, "crosses"):
            trial.terrain(deck, old, np.concatenate([grass, surface(-.008)]), ink)
        # A blade rises only in the far corner, away from the witness.
        cover[0, 1, 1] = .002
        with self.assertRaisesRegex(Unbound, "grass"):
            trial.terrain(deck, old, cover, ink)

    def test_return_must_be_watertight_and_unique(self):
        lower, upper = surface(0).astype("i8"), surface(1).astype("i8")
        strip = edges(lower[0], upper[0])
        args = lower, upper, np.array([0])
        self.assertEqual(trial.check_seams(*args, strip, []), 3)
        self.assertEqual(trial.check_seams(*args, strip[:4], strip[4:]), 3)
        with self.assertRaisesRegex(Unbound, "missing"):
            trial.check_seams(*args, strip[:5], [])
        with self.assertRaisesRegex(Unbound, "overlapping"):
            trial.check_seams(*args, strip, strip[:1])

    def test_side_donors_do_not_count_as_another_top(self):
        key = ("wsp", 6, 17)
        self.assertEqual(trial.parent_tops({key}, [key, key], [17, 28],
                                           np.array([False, True])).tolist(), [True, False])
        for ordinals, upright in (([17, 28], [False, False]), ([17, 17], [False, True]),
                                   ([17], [True]), ([28], [False])):
            with self.assertRaisesRegex(Unbound, "top"):
                trial.parent_tops({key}, [key] * len(ordinals), ordinals, np.array(upright))

    def test_joined_owners_cannot_disagree(self):
        first = surface(0).astype("i8")
        other = np.array([[[2, 0, 0], [0, 0, 2], [2, 0, 2]]])
        old = np.concatenate([first, other])
        new = old.copy()
        new[1, :, 1] += 1
        with self.assertRaisesRegex(Unbound, "unpaired"):
            trial.check_seams(old, new, np.array([0, 1]), [], [])


if __name__ == "__main__":
    unittest.main()
