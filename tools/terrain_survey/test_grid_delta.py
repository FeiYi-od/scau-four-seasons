# SPDX-License-Identifier: GPL-3.0-only
import json
import struct
import unittest

from grid_delta import compare, unpack


def packet(start=1, value=4, grade=9, *, source="a", step=2, assembled=False):
    runs = struct.pack("<IHhh", start, 1, grade, value)
    spec = {
        "schema": 1,
        "navigation": "nav",
        "parents": [["ground", "v1"]],
        "source": source,
        "frame": [-14, 20, 8, 3, step],
        "runs": 1,
        "nodes": 1,
        "bytes": len(runs),
    }
    head = {"name": "relief", "geometry": "g", "contact": "c", "pages": [], "relief": spec}
    if assembled:
        # Extra contacts precede the grid; a separate edge table follows it.
        # Neither changes the original centimetre runs.
        head["pages"] = [[0, 0, "stair", 3]]
        spec["groundEdges"] = {"bytes": 12}
        spec["bytes"] += 12
        spec["entries"] = {"coarse": [[1, 9, 18], [15, 9, 10]]}
        runs = b"a" * 54 + runs + b"q" * 12
    j = json.dumps(head).encode()
    return struct.pack("<I", len(j)) + j + runs


class Audit(unittest.TestCase):
    def test_independent_placement(self):
        r = compare(unpack(packet()), unpack(packet(assembled=True)))
        self.assertTrue(r["sameSurvey"])
        self.assertEqual(r["entrySupports"], {"before": 0, "after": 2, "changed": 2})
        self.assertEqual(r["changedDeltaCmNodes"], 0)

    def test_grid_bleed(self):
        # An unrelated finishing pass moved a sample even though the
        # measurement input and number of active nodes did not change.
        r = compare(unpack(packet()), unpack(packet(22, -126)))
        self.assertFalse(r["sameSurvey"])
        self.assertEqual((r["added"], r["removed"], r["changedDeltaCmNodes"]), (1, 1, 2))
        self.assertEqual(r["peakDeltaCm"], 126)
        self.assertEqual(r["firstPeakXZ"], [-2, 24])
        self.assertEqual(r["boundsXZ"], [-12, 20, -2, 24])

    def test_different_old_level_and_source(self):
        for args in ({"grade": 7}, {"source": "b"}):
            with self.subTest(args=args):
                r = compare(unpack(packet()), unpack(packet(**args)))
                self.assertFalse(r["sameSurvey"])
                self.assertEqual(r["changedBaseCmNodes"], int("grade" in args))
                self.assertEqual(r["changedInputs"], [] if "grade" in args else ["source"])

    def test_invalid_range(self):
        for data in (packet(step=1), packet(24), packet()[:-1], packet() + b"extra", packet(value=0)):
            with self.assertRaises(ValueError):
                unpack(data)
