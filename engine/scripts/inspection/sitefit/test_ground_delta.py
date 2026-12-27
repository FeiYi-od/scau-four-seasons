# SPDX-License-Identifier: MIT
"""Regression footprints must not disappear when the overall count falls."""

import json
import tempfile
import unittest
from collections import Counter
from hashlib import sha256
from pathlib import Path

from ground_delta import compare, key, regions, scan


def hit(x, z, delta, foot=0, state=None):
    origin = {
        "page": "aba1",
        "chunk": 2,
        "fragment": 6,
        "band": 0,
        "face": 12,
        "material": "soil",
        "ink": "99b76104",
    }
    if not state:
        state = "aligned" if abs(delta) < 0.2 else "above-foot" if delta > 0 else "below-foot"
    return {
        "point": [x, round(foot + delta, 6), z],
        "bed": foot,
        "source": origin,
        "state": state,
        "atBed": {"id": "surface.ground.0.0", "y": foot, "clear": state != "blocked"},
        "visibleMinusBedContact": delta,
    }


class Regression(unittest.TestCase):
    def pair(self, root, name, rows, dense=True, step=0.5):
        sites = root / (name + "-sites.json")
        checks = root / (name + "-checks.json")
        meta = {"schema": 1, "step": step, "dense": dense, "box": [0, 0, 5, 5], "minimum": 0.2}
        survey = {
            "capture": {
                "format": 1,
                "geometry": "g",
                "rect": [0, 0, 5, 5],
                "frame": "m",
                "source": "x",
                "authoringWorld": name,
            },
            "summary": {"exposed": len(rows), "probes": len(rows), "sites": len(rows)},
            "minSamples": 1,
            "sites": [],
        }
        for i, row in enumerate(rows):
            row.update(site=i, probe=0)
            survey["sites"].append({"samples": 1, "probes": [{k: row[k] for k in ("point", "bed", "source")}]})
        sites.write_text(json.dumps(meta | survey))
        checks.write_text(
            json.dumps(
                meta
                | {
                    "reportSHA256": sha256(sites.read_bytes()).hexdigest(),
                    "world": name,
                    "checks": rows,
                    "counts": Counter(r["state"] for r in rows),
                }
            )
        )
        return sites, checks

    def test_reordered_and_shrinking_cluster(self):
        with tempfile.TemporaryDirectory() as work:
            xz = [(0, 0), (0.5, 0), (0, 0.5), (0.5, 0.5)]
            a = [hit(x, z, 0.2) for x, z in xz] + [hit(2, 0, 0.6)]
            b = [hit(x, z, 0.25, -0.05) for x, z in reversed(xz)]
            result = scan(*self.pair(Path(work), "old", a), *self.pair(Path(work), "new", b))
            self.assertEqual(result["counts"], {"worse": 4, "unpaired-old": 1})
            (row,) = result["regions"]
            self.assertFalse(row["isolated"])
            self.assertEqual(row["peak"]["increase"], 0.05)
            self.assertEqual(row["peak"]["visibleShift"], 0)
            self.assertEqual(row["peak"]["supportShift"], -0.05)

    def test_replayed_threshold_crossing_or_unobserved(self):
        b = hit(1, 2, 0.34)
        self.assertEqual(compare(None, b, 0.05), "unpaired-new")
        self.assertEqual(compare(hit(1, 2, -0.02), b, 0.05), "crossed")
        self.assertEqual(compare(hit(1, 2, 0.19), hit(1, 2, 0.21), 0.05), "small-crossing")
        self.assertEqual(compare(b, None, 0.05), "unpaired-old")
        self.assertEqual(compare(b, hit(1, 2, 0.04), 0.05), "now-aligned")
        self.assertEqual(compare(b, hit(1, 2, -0.34), 0.05), "changed-side")

    def test_optional_witnesses_include_every_selected_cell_and_leave_the_default_intact(self):
        with tempfile.TemporaryDirectory() as work:
            a = self.pair(Path(work), "old", [hit(2, 1, -0.199), hit(1, 2, -0.196)])
            b = self.pair(Path(work), "new", [
                hit(3, 0, -0.3), hit(2, 1, -0.201), hit(1, 2, -0.202), hit(3, 0.5, -0.29),
            ])
            default = scan(*a, *b)
            self.assertNotIn("inspected", default)
            result = scan(*a, *b, inspect=["small-crossing", "unpaired-new", "crossed"])
            selected = result.pop("inspected")
            self.assertEqual(default, result)
            self.assertEqual(selected["crossed"], [])
            small = selected["small-crossing"]
            self.assertEqual([w["xz"] for w in small], [[1, 2], [2, 1]])
            self.assertEqual([w["visibleShift"] for w in small], [-0.006, -0.002])
            self.assertEqual([w["increase"] for w in small], [0.006, 0.002])
            self.assertEqual([w["supportShift"] for w in small], [0, 0])
            self.assertEqual(len(selected["unpaired-new"]), 2)
            for row in selected["unpaired-new"]:
                self.assertIsNone(row["before"])
                self.assertEqual(row["missing"], {"side": "before", "reason": "notRechecked"})
                self.assertNotIn("increase", row)
            with self.assertRaisesRegex(ValueError, "inspection kind"):
                scan(*a, *b, inspect=["typo"])

    def test_clearance_or_layer_change_is_not_a_fix(self):
        lead = hit(1, 2, -0.3)
        for state in ("deck", "water-or-bank", "building", "stairs-or-trim", "blocked"):
            q = hit(1, 2, -0.7, state=state)
            self.assertEqual(compare(lead, q, 0.05), "lost-clearance" if state == "blocked" else "other-layer")
            self.assertEqual(
                compare(q, lead, 0.05), "newly-clear" if state == "blocked" else "different-support"
            )

    def test_stationary_foot_and_same_size_shift_cannot_cancel(self):
        old = {(0, 0): hit(0, 0, -0.34), (0.5, 0): hit(0.5, 0, -0.22)}
        new = {(0, 0): hit(0, 0, -0.22), (0.5, 0): hit(0.5, 0, -0.34)}
        counters, rows = regions(old, new, 0.5, 0.05)
        self.assertEqual(counters, {"smaller": 1, "worse": 1})
        self.assertEqual(rows[0]["peak"]["xz"], [0.5, 0])
        self.assertAlmostEqual(rows[0]["peak"]["increase"], 0.12)
        self.assertEqual(compare(hit(0, 0, 0.5), hit(0, 0, 0.500001), 0.05), "within-1mm")

    def test_no_edge_wrap_vertical_step_or_join_across_missing_sample(self):
        cells = [hit(0, 0, 0.35), hit(0.5, 0, 0.35), hit(1, 0, 0.35, 2), hit(0, 0.5, -0.35), hit(2, 0, 0.35, 2)]
        new = {key(q): q for q in cells}
        old = {p: hit(*p, 0.05) for p in new}
        counts, groups = regions(old, new, 0.5, 0.05)
        self.assertEqual(counts, {"crossed": 5})
        self.assertEqual(sorted(g["samples"] for g in groups), [1, 1, 1, 2])
        self.assertTrue(all(g["isolated"] for g in groups))

    def test_reject_sparse_or_different_lattice_and_stale_pair(self):
        with tempfile.TemporaryDirectory() as work:
            p = Path(work)
            a = self.pair(p, "base", [hit(1, 2, 0.3)])
            for opts in ({"dense": False}, {"step": 1}):
                with self.assertRaises(ValueError):
                    scan(*a, *self.pair(p, "other", [hit(1, 2, 0.3)], **opts))
            b = self.pair(p, "other", [hit(1, 2, 0.3)])
            with self.assertRaises(ValueError):
                scan(a[0], b[1], *b)
            with self.assertRaisesRegex(ValueError, "duplicate"):
                scan(*a, *self.pair(p, "dup", [hit(1, 2, 0.3), hit(1, 2, 0.3)]))


if __name__ == "__main__":
    unittest.main()
