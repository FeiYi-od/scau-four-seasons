# SPDX-License-Identifier: GPL-3.0-only
"""Ground joints and an independent replacement must never own the same face."""

import gzip
import json
import sys
import unittest
from collections import defaultdict
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts"))
from inspection.buildings.grade_claims import _APPROVED, compatible
from inspection.shells import unpack


class GroundClaims(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        h, _ = unpack(gzip.decompress((ROOT / "public/campus/buildings.bin.gz").read_bytes()))
        rows = json.loads((ROOT / "src/view/grounds/gradeJoins.json").read_bytes())["rows"]
        cls.joins = {(r["page"], r["chunk"]): r for r in rows}
        cls.claims = defaultdict(list)
        for site in h["placements"]:
            for render in site["render"]:
                cls.claims[render["page"], render["chunk"]].append((site, render))

    def test_same_block_disjoint_sources(self):
        shared = self.joins.keys() & self.claims.keys()
        self.assertEqual(shared, set(_APPROVED))
        for key in shared:
            with self.subTest(block=key):
                row, claims = self.joins[key], self.claims[key]
                self.assertTrue(compatible(row, claims))
                self.assertFalse(compatible(row, claims + claims))
                (site, render), = claims
                face = (row["corners"] or row["fans"])[0][1]
                self.assertFalse(compatible(row, [({**site, "retire": []}, render)]))
                self.assertFalse(compatible(row, [(site, {**render, "lower": [[face, 1]]})]))
                self.assertFalse(compatible(row, [(site, {**render, "drop": [*render["drop"], [face, 1]]})]))
                prior = deepcopy(row)
                (prior["corners"] or prior["fans"])[0][-1] += 1
                self.assertFalse(compatible(prior, claims))

    def test_preserve_derived_return_and_its_parent(self):
        key = "c20756150581e749", 3
        row = deepcopy(self.joins[key])
        return_edge, = [c for c in row["corners"] if c[0] // 3 == 1730]
        self.assertEqual(return_edge[1], 277)
        return_edge[1] = 1730
        self.assertFalse(compatible(row, self.claims[key]))


if __name__ == "__main__":
    unittest.main()
