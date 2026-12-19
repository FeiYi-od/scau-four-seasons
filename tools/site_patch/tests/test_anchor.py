# SPDX-License-Identifier: GPL-3.0-only
import copy
import math
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import anchor


def shape(units=1., angle=0., offset=(0, 0, 0)):
    c, s = math.cos(angle), math.sin(angle)
    r = [[c, -s, 0], [s, c, 0], [0, 0, 1]]
    examples = []
    for i, p in enumerate([[12., -5., 1.], [-1., 6., -.55], [-2., 10., 1.]]):
        twist = i * .6
        # Input anchors have distinct axes, origins and nonuniform object scales.
        u, v = math.cos(twist), math.sin(twist)
        own = [[2*u, -v, 0], [2*v, u, 0], [0, 0, .5]]
        axes = [[anchor.dot(row, col)/units for col in zip(*own)] for row in r]
        q = anchor.transform(r, p, offset)
        corners = [anchor.transform(axes, [x*units, y*units, z*units], q)
                   for x in (0., 1.) for y in (0., 1.) for z in (0., 2.)]
        bounds = [[f(t) for t in zip(*corners)] for f in [min, max]]
        examples.append({"id": str(i), "name": "角点", "geometry": str(i), "type": "MESH",
                         "world": anchor.pose(axes, [x/units for x in q]),
                         "boundsM": bounds, "materials": []})
    return {"schema": 1, "site": "site", "source": {}, "sourceScene": "frame",
            "units": {"metersPerUnit": units, "axes": ["+X", "+Y", "+Z up"]},
            "editable": examples, "boundsM": None}


class Anchors(unittest.TestCase):
    def test_different_units_and_pivots(self):
        local = shape(.01)
        world = shape(1., math.radians(112.), (87., -75., 4.))
        keep = copy.deepcopy(world)
        result = anchor.compare(local, world, [87, -75, 4], 112)
        self.assertEqual(world, keep)
        self.assertTrue(result["ok"], result["issues"])
        self.assertLess(result["summary"]["maxCornerErrorM"], 1e-10)
        self.assertAlmostEqual(result["transform"]["worldFromLocalM"][2][2], 1.)
        self.assertAlmostEqual(result["transform"]["worldFromLocalBU"][2][2], .01)
        self.assertAlmostEqual(result["transform"]["worldFromLocalBU"][2][3], 4.)

    def rejected(self, local, world, code, *args):
        result = anchor.compare(local, world, *args)
        self.assertFalse(result["ok"])
        self.assertIsNone(result["transform"])
        self.assertIn(code, {row["code"] for row in result["issues"]})

    def test_partial_mismatch(self):
        for code in ("geometry", "mirrored_or_collapsed", "inconsistent", "scale", "bounds",
                     "missing_id", "insufficient", "site", "vertical_axis", "shear"):
            with self.subTest(code):
                a, b = shape(), shape()
                row = b["editable"][0]
                if code == "geometry":
                    row["geometry"] = "changed"
                elif code == "mirrored_or_collapsed":
                    row["world"][0][0] *= -1
                elif code == "inconsistent":
                    row["world"][2][3] += .02
                elif code == "bounds":
                    row["boundsM"][0][0] += .4
                elif code == "scale":
                    b["units"]["metersPerUnit"] *= 100
                elif code == "missing_id":
                    b["editable"].pop()
                elif code == "insufficient":
                    for item in a["editable"] + b["editable"]:
                        item["geometry"] = "identical"
                elif code == "site":
                    b["site"] = "elsewhere"
                elif code == "vertical_axis":
                    row["world"][1], row["world"][2] = row["world"][2], row["world"][1]
                elif code == "shear":
                    row["world"][0][1] += .2
                self.rejected(a, b, code)

    def test_expected(self):
        a, b = shape(), shape(1., math.pi, (90, 80, -3.35))
        self.rejected(a, b, "origin", [90, 80, 0])
        self.rejected(a, b, "yaw", None, 0)
        self.assertTrue(anchor.compare(a, b, None, -180.)["ok"])

    def test_ambiguous(self):
        a = shape()
        a["editable"].append(a["editable"][0])
        with self.assertRaisesRegex(ValueError, "重复"):
            anchor.compare(a, shape())


if __name__ == "__main__":
    unittest.main()
