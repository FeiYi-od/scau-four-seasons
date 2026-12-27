# SPDX-License-Identifier: MIT
import json
import unittest
from copy import deepcopy
from hashlib import sha256

from opening_review import classify, compare, quantised, recheck, rows


def source():
    # The actual coarse/fine asphalt lips. The third stroke occludes
    # part of the nominal strip, leaving two non-lattice intersections.
    points = [
        [[-816.826, 6.298, -370.15], [-816.8, 6.296, -370.6]],
        [[-816.8, 6.297, -370.6], [-816.825, 6.298, -370.15]],
        [[-816.8, 6.298, -370.2], [-820.1, 6.164, -370]],
    ]
    ring = [[-816.82319232, -370.1985944], [-816.8222973, -370.19864865],
            [-816.8, -370.6], [-816.82319232, -370.1985944]]
    point = [-816.81137162, 6.301492, -370.39932432]
    row = dict(id="rim", rank=1, point=point, contacts=[], omitted=False, first=[],
               rim=[dict(ink="797b7705", band=0, up=.999, edge=p) for p in points],
               open=[[ring]], openArea=.000179005, area=.000179005, meanWidth=.000445)
    proof = dict(id="rim", rank=1, point=point, edges=[dict(q=q, original=True) for q in [.002, .001, .002]],
                 standing=None, deck=False, wet=False, footOnly=False, floor=dict(id="surface.ground.1.1", y=point[1]),
                 parking=[dict(blocked=None, angle=0), dict(blocked=None, angle=3.14)])
    return row, proof


class Review(unittest.TestCase):
    def test_exact_pair_is_a_lead_only(self):
        row, proof = source()
        result = classify(row, proof)
        self.assertEqual(result["state"], "exposed")
        self.assertEqual(result["parking"], "clear")
        self.assertTrue(result["review"])
        item, = result["quantised"]
        self.assertEqual(item["deltaHalfMM"], [-2, 0, 0, 0, -2, 0])
        self.assertTrue(item["offGrid"])
        self.assertGreater(item["outsideOpenArea"], .000045)
        json.dumps(result, allow_nan=False)
        proof["edges"][1]["original"] = False
        self.assertFalse(quantised(row, proof))
        proof["edges"][1].update(original=True, q=.002)
        self.assertFalse(quantised(row, proof))

    def test_keep_layers_and_vehicle_independent(self):
        row, proof = source()
        proof["parking"][0]["blocked"] = "wheel-support"
        proof["parking"][1]["blocked"] = "wall"
        self.assertEqual(classify(row, proof)["parking"], "blocked")
        proof["floor"]["y"] += .09
        self.assertEqual(classify(row, proof)["state"], "lower-layer")
        for k in ("wet", "deck"):
            result = classify(row, {**proof, k: True})
            self.assertEqual(result["state"], "protected")
            self.assertFalse(result["review"])
        row["contacts"].append(["stair", 6.3])
        self.assertEqual(classify(row, proof)["state"], "protected")
        row, proof = source()
        proof["floor"]["id"] = "surface.land.1.1"
        self.assertEqual(classify(row, proof)["state"], "different-level")
        proof.pop("floor")
        self.assertEqual(classify(row, proof)["state"], "unresolved")
        proof["parking"] = []
        self.assertEqual(classify(row, proof)["parking"], "not-tested")

    def test_pair_position_not_rank_and_exact_replay(self):
        row, proof = source()
        shared = dict(schema=1, geometry="wsp", source="world", rect=[0, 0, 1, 1], settings=dict(minimum=.00005))
        current = dict(**shared, world="new", sites=[row], summary=dict(sites=1))
        raw = json.dumps(current).encode()
        audit = dict(schema=1, world="new", rows=[proof], vehicle="car", sha256=sha256(raw).hexdigest())
        now = rows(raw, current, audit)
        with self.assertRaises(ValueError):
            rows(raw+b" ", current, audit)
        prior = dict(**shared, world="old", sites=[], summary=dict(sites=0))
        delta = compare(current, now, prior)
        self.assertEqual(delta["comparison"]["newExposure"], 1)
        prior["sites"] = [{**row, "id": "other", "rank": 2}]
        delta = compare(current, now, prior, {})
        self.assertEqual(delta["comparison"]["newExposure"], 0)
        self.assertEqual(delta["comparison"]["unpairedOpenings"], 1)
        replay = dict(**deepcopy(audit), replay="new")
        replay["world"] = "old"
        proof["parking"][1]["blocked"] = "wall"
        self.assertEqual(recheck(current, prior, audit, replay, now)["lostParking"], 1)
        proof["parking"][1]["angle"] += .01
        with self.assertRaises(ValueError):
            recheck(current, prior, audit, replay, now)
        proof["point"][0] += .01
        with self.assertRaises(ValueError):
            recheck(current, prior, audit, replay, now)


if __name__ == "__main__":
    unittest.main()
