# SPDX-License-Identifier: GPL-3.0-only
"""Rebuild the LS-027 east entrance without Blender and check the street tie-in."""
import unittest

import campus


def survey(high):
    # Synthetic kerb samples in centimetres. The highest is inside the span.
    return {"grid": [(-600, -266, -158), (-600, -264, high),
                     (-600, -262, -156), (-600, -260, -154)]}


class EastEntrance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        model = campus.build(survey(-150))
        cls.parts = {part.name: part.verts for part in model.parts.values()
                     if part.collection == campus.LINK}

    def test_steps_meet_plaza(self):
        steps = self.parts["art24.entry_steps"]
        plaza = self.parts["art24.entry_apron"]
        nosings = self.parts["art24.entry_step_nosings"]
        # The portico is the top tread. Five lower treads make six risers.
        levels = {round(z, 3) for _, _, z in steps if z > 0}
        self.assertEqual(levels, {.14, .28, .42, .56, .70})
        # Each nosing projects 4 mm above its tread. Check the six heights
        # in street-to-foyer order, independent of the mesh's vertex order.
        tops = {}
        for x, _, z in nosings:
            tops[x] = max(tops.get(x, z), z)
        heights = [round(tops[x] - .004, 3) for x in sorted(tops, reverse=True)]
        self.assertEqual(heights, [h for h in (.14, .28, .42, .56, .70, .84) for _ in range(2)])
        self.assertAlmostEqual(max(x for x, _, _ in steps), min(x for x, _, _ in plaza))
        self.assertEqual({z for _, _, z in plaza}, {.02})

    def test_walk_and_edging_follow_kerb(self):
        stations = campus.approach(survey(-150))
        self.assertEqual(stations[0], (campus.GATE, .02))
        self.assertAlmostEqual(max(x for x, _, _ in self.parts["art24.entry_apron"]),
                               stations[0][0])
        for part in ("art24.walk_tiles", "art24.walk_edging"):
            vertices = self.parts[part]
            self.assertEqual({(x, z) for x, _, z in vertices}, set(stations))
            for x, z in stations:
                sides = [y for u, y, h in vertices if u == x and h == z]
                self.assertLess(min(sides), campus.AXIS)
                self.assertGreater(max(sides), campus.AXIS)
        # Street height can change independently of the portico and its landing.
        raised = campus.approach(survey(-140))
        self.assertEqual(raised[0], stations[0])
        self.assertAlmostEqual(raised[-1][1] - stations[-1][1], .10)
        with self.assertRaises(ValueError):
            campus.approach(survey(0))


if __name__ == "__main__":
    unittest.main()
