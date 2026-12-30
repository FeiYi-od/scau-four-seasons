# SPDX-License-Identifier: MIT
"""Prove the cross-version checks fail even if a stale summary looks favourable."""

import json
import unittest
from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import review_pair as pair


def report():
    return {
        "reference": "before",
        "world": "after",
        "settings": {"minimum": 0.00005},
        "summary": {"sites": 3, "added": 2},
        "sites": [
            {"id": "sliver", "addedArea": 0.000023},
            {"id": "gate", "addedArea": 0.00005, "addedXZ": [0, 1]},
            {"id": "yard", "addedArea": 0.034, "addedXZ": [6.5, 2.2]},
        ],
    }


def captures(root, engines, lawn):
    lawn.update(baseline="before", world="after", visible=[2, 1])
    views = {}
    for i, (label, engine) in enumerate(zip(("before", "after"), engines)):
        (root / label).mkdir(exist_ok=True)
        (root / label / "fixed.json").write_bytes(label.encode())
        water = engine / "content/campus/hydrology.json"
        water.parent.mkdir(parents=True, exist_ok=True)
        water.write_bytes(b"[]")
        views[label] = {"world": label, "sites": [{}] * (2 - i), "fixedSHA256": sha256(label.encode()).hexdigest(),
                        "waterSHA256": sha256(b"[]").hexdigest()}
    return views


class Pair(unittest.TestCase):
    def test_sort_by_new_exposure_not_original_area(self):
        data = pair.summary(["a", "b"], ["before", "after"], report())
        self.assertEqual([i["id"] for i in data["newOpenings"]], ["yard", "gate"])
        self.assertEqual(data["newOpenings"][0]["addedXZ"], [6.5, 2.2])

    def test_ci_shows_added_coordinates_not_stale_site_centres(self):
        result = pair.summary(["a", "b"], ["before", "after"], report())
        sheet = StringIO()
        pair.step_summary(result, sheet)
        text = sheet.getvalue()
        self.assertIn("新增或外扩 **2**", text)
        self.assertIn("| 6.50000 | 2.20000 | 340.000 |", text)
        self.assertIn("| 0.00000 | 1.00000 | 0.500 |", text)
        result["newOpenings"] *= 6
        sheet = StringIO()
        pair.step_summary(result, sheet)
        self.assertEqual(sheet.getvalue().count("| 340.000 |"), 4)
        result["newOpenings"].clear()
        sheet = StringIO()
        pair.step_summary(result, sheet)
        self.assertNotIn("addedXZ", sheet.getvalue())
        self.assertNotIn("| X", sheet.getvalue())

    def test_reference_and_count_must_match(self):
        data = report()
        with self.assertRaisesRegex(ValueError, "Unpaired"):
            pair.summary(["a", "b"], ["after", "before"], data)
        data["summary"]["added"] = 0
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            pair.summary(["a", "b"], ["before", "after"], data)

    def test_full_review_pairs_navigation_and_requires_all_support_results(self):
        with (
            TemporaryDirectory() as tmp,
            patch.object(pair, "python") as python,
            patch.object(pair, "node"),
        ):
            root = Path(tmp)
            engines = [root / version / "engine" for version in ("old", "new")]
            worlds = ["before", "after"]
            data = pair.summary(["a", "b"], worlds, report())
            (root / "after").mkdir()
            (root / "after/sides.json").write_text(json.dumps(report()))
            delta = {"before": "before", "after": "after", "counts": {}}
            landing = {"after": "after", "reviewed": 0, "counts": {}}
            (root / "delta.json").write_text(json.dumps(delta))
            (root / "landing.json").write_text(json.dumps(landing))
            overlap = {
                "baseline": "before",
                "world": "after",
                "summary": {"sites": 1},
                "settings": {"minimum": 0.0025, "near": 0.004},
                "lawn": {"minimum": 0.0025, "clearance": 0.004, "sites": []},
                "sites": [{}],
            }
            overlap["visibleLawn"] = captures(root, engines, overlap["lawn"])
            raw = json.dumps(overlap).encode()
            (root / "overlap.json").write_bytes(raw)
            support = {
                "world": "after",
                "reportSHA256": sha256(raw).hexdigest(),
                "total": 1,
                "checks": [{"index": 0}],
            }
            for stale in ({"checks": []}, {"world": "before"}, {"reportSHA256": "stale"}):
                with self.subTest(stale=stale):
                    (root / "support.json").write_text(json.dumps(support | stale))
                    with self.assertRaisesRegex(ValueError, "Incomplete overlap"):
                        pair.diagnostics(root, data, engines, worlds)
                    self.assertEqual(data["mode"], "xz")
            (root / "support.json").write_text(json.dumps(support))
            pair.diagnostics(root, data, engines, worlds)
            self.assertEqual(data["mode"], "full")
            python.assert_called_with(
                "overlap_delta.py",
                root / "before/scene",
                root / "after/scene",
                root / "overlap.json",
                "--versions",
                *worlds,
                "--navigation",
                engines[0] / "public/campus/navigation.bin.gz",
                engines[1] / "public/campus/navigation.bin.gz",
                "--lawn",
                engines[0],
                root / "before/fixed.json",
                engines[1],
                root / "after/fixed.json",
            )

    def test_ci_rejects_stale_or_one_sided_visibility_proof(self):
        with TemporaryDirectory() as tmp, patch.object(pair, "python"):
            root = Path(tmp)
            engines = [root / key for key in ("old", "new")]
            worlds = ["before", "after"]
            lawn = {"minimum": 0.0025, "clearance": 0.004, "sites": []}
            views = captures(root, engines, lawn)
            base = dict(baseline="before", world="after", summary={"sites": 0}, sites=[], lawn=lawn,
                        settings={"minimum": 0.0025, "near": 0.004})
            for label in worlds:
                for change in ({"world": "wrong"}, {"fixedSHA256": "stale"},
                               {"waterSHA256": "stale"}, {"sites": []}):
                    broken = views | {label: views[label] | change}
                    (root / "overlap.json").write_text(json.dumps(base | {"visibleLawn": broken}))
                    with self.assertRaisesRegex(ValueError, "Incomplete paving"):
                        pair.overlap_review(root, {}, engines, worlds)
            (root / "overlap.json").write_text(json.dumps(base))
            with self.assertRaisesRegex(ValueError, "Incomplete paving"):
                pair.overlap_review(root, {}, engines, worlds)

    def test_geometry_change_requires_alignment_but_reassembled_layers_are_expected(self):
        a = {"source": "a", "geometry": {"sha256": "wsp"}, "layers": ["old"]}
        engines = [Path("left"), Path("right")]
        with patch.object(pair, "read", side_effect=[a, dict(a, layers=["new"])]):
            pair.same_coordinates(engines)
        for b in [dict(a, geometry={"sha256": "changed"}), dict(a, source="other")]:
            with patch.object(pair, "read", side_effect=[a, b]), self.assertRaisesRegex(ValueError, "WSP"):
                pair.same_coordinates(engines)

    def test_distant_break_is_reported_even_with_the_same_triangle_count(self):
        with TemporaryDirectory() as tmp:
            candidate, fresh = Path(tmp) / "old", Path(tmp) / "new"
            data = {"geometry": "wsp", "relief": "terrain", "hosts": [{"count": 3, "data": "one"}]}
            fresh.write_text(json.dumps(data))
            survey = {"world": "after", "geometry": "wsp", "relief": "terrain",
                      "total": 3, "L1": {"triangles": 2}, "L2": {"triangles": 1}, "recut": 1}
            def check():
                return pair.compare_courses(candidate, fresh, survey, "after")
            self.assertFalse(check()["current"])
            candidate.write_bytes(fresh.read_bytes())
            self.assertTrue(check()["current"])
            candidate.write_text(fresh.read_text().replace('"one"', '"two"'))
            result = check()
            self.assertFalse(result["current"])
            self.assertEqual(result["total"], 3)
            summary = pair.summary(["a", "b"], ["before", "after"], report())
            log = StringIO()
            pair.step_summary({**summary, "courses": result}, log)
            self.assertIn("bake_courses.py --write", log.getvalue())
            for field in ("world", "geometry", "relief", "total"):
                with self.subTest(field=field), self.assertRaisesRegex(ValueError, "ground course"):
                    pair.compare_courses(candidate, fresh, {**survey, field: "stale"}, "after")

    def test_actions_rejects_lawn_breakthrough_even_when_the_map_has_no_new_hole(self):
        def capture(_engine, out, before, _full, _streets):
            out.mkdir()
            if before:
                record = report()
                record.update(summary={"sites": 0, "added": 0}, sites=[])
                (out / "voids.json").write_text(json.dumps(record))
            return out.name

        lawn = {"minimum": 0.0025, "clearance": 0.004, "sites": []}

        def comparison(name, *args):
            self.assertEqual(name, "overlap_delta.py")
            self.assertIn("--lawn", args)
            views = captures(args[2].parent, [args[-4], args[-2]], lawn)
            args[2].write_text(json.dumps({
                "baseline": "before",
                "world": "after",
                "settings": {"minimum": 0.0025, "near": 0.004},
                "sites": [{}],
                "summary": {"sites": 1},
                "lawn": lawn,
                "visibleLawn": views,
            }))

        with (
            TemporaryDirectory() as tmp,
            patch.object(pair, "ENGINE", Path(tmp)),
            patch.object(pair, "commit", side_effect=lambda rev: rev),
            patch.object(pair, "stage", return_value=Path(tmp)),
            patch.object(pair, "same_coordinates"),
            patch.object(pair, "capture", side_effect=capture),
            patch.object(pair, "python", side_effect=comparison),
            patch.dict(pair.os.environ, GITHUB_STEP_SUMMARY=str(Path(tmp) / "step.md")),
            redirect_stdout(StringIO()),
        ):
            root = Path(tmp)
            (root / "node_modules/tsx").mkdir(parents=True)
            self.assertEqual(pair.run("old", "new", root / "under-step", False, actions=True), 0)
            lawn["sites"].append({"point": [11.25, 3.2, -6.375], "area": 0.003, "peak": 0.05})
            self.assertEqual(pair.run("old", "new", root / "above", False, actions=True), 1)
            saved = pair.read(root / "above/summary.json")
            self.assertEqual(saved["lawn"], lawn)
            self.assertNotIn("visibleLawn", saved)
            self.assertIn("| 11.2500 | -6.3750 | 30.00 | 50.0 |", (root / "step.md").read_text())
            lawn["clearance"] = 0.4
            with self.assertRaisesRegex(ValueError, "Incomplete paving"):
                pair.run("old", "new", root / "stale", False, actions=True)

    def test_saved_evidence_survives_a_failed_check(self):
        def capture(_engine, out, before, _full, _streets):
            out.mkdir()
            if before:
                (out / "voids.json").write_text(json.dumps(report()))
            return out.name

        with (
            TemporaryDirectory() as tmp,
            patch.object(pair, "ENGINE", Path(tmp)),
            patch.object(pair, "commit", side_effect=lambda rev: rev),
            patch.object(pair, "stage"),
            patch.object(pair, "same_coordinates"),
            patch.object(pair, "capture", side_effect=capture),
            redirect_stdout(StringIO()),
        ):
            (Path(tmp) / "node_modules/tsx").mkdir(parents=True)
            dest = Path(tmp) / "proof"
            self.assertEqual(pair.run("old", "new", dest, False), 1)
            saved = pair.read(dest / "summary.json")
            self.assertEqual(saved["commits"], ["old", "new"])
            self.assertEqual(saved["mode"], "xz")
            failed = Path(tmp) / "partial"
            with (
                patch.object(
                    pair, "diagnostics", side_effect=ValueError("Navigation mismatch")
                ),
                self.assertRaisesRegex(ValueError, "Navigation mismatch"),
            ):
                pair.run("old", "new", failed, True)
            self.assertEqual(pair.read(failed / "after/voids.json"), report())
            self.assertFalse((failed / "summary.json").exists())
            with self.assertRaises(FileExistsError):
                pair.run("old", "new", dest, False)
            with self.assertRaisesRegex(ValueError, "uncommitted"):
                pair.run("old", "old", dest, False)


if __name__ == "__main__":
    unittest.main()
