# SPDX-License-Identifier: MIT
"""A regional bake is not proof that an unrelated replacement has shipped."""

import argparse
import gzip
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import intake as app


def fresh(**overrides):
    return {
        "lost": [],
        "missingTurns": [],
        "impact": None,
        "materials": None,
        "access": None,
        "turns": None,
        "baseline": None,
        **overrides,
    }


class Intake(unittest.TestCase):
    def test_bridge_and_underpass_are_local_only_when_all_stations_fit(self):
        access = {
            "summary": {"state": "measured", "conflictRoutes": 0},
            "routes": [
                {"id": "bridge", "rows": [{"xz": [0, 1]}, {"xz": [2, 2]}]},
                {"id": "below", "rows": [{"xz": [1, 2]}]},
            ],
        }
        self.assertFalse(app.classify(fresh(access=app.access_summary(access, [0, 0, 2, 2])))[1])
        partial = app.access_summary(access, [0, 0, 1, 2])
        self.assertEqual(partial["outside"], ["bridge"])
        self.assertTrue(app.classify(fresh(access=partial))[1])
        self.assertTrue(
            app.classify(
                fresh(
                    impact=app.boundaries(
                        {
                            "trials": [{"asset": "wall", "status": "source-only", "extent": [0, 0, 1, 1]}],
                            "paths": ["source.py"],
                            "surfaces": [],
                            "unresolved": [],
                        },
                        [0, 0, 2, 2],
                    )
                )
            )[1]
        )

    def test_only_same_assembly_can_supply_face_ownership(self):
        active = [{"asset": "link", "sha256": "s1"}]
        row = dict(**active[0], mountedSHA256="s1", installed=True)
        result = {"world": "version", "trial": False, "assets": [row]}

        def run(incoming):
            with (
                TemporaryDirectory() as tmp,
                patch.object(app, "node", lambda *args: app.write(Path(args[2]), incoming)),
            ):
                return app.mounted(active, "version", Path(tmp))

        self.assertEqual(run(result), result)
        for override in (
            {"assets": []},
            {"assets": [row, row]},
            {"world": "wrong"},
            {"trial": True},
            {"assets": [dict(row, installed=False)]},
            {"assets": [dict(row, mountedSHA256="s2")]},
        ):
            with self.assertRaises(ValueError):
                run({**result, **override})
        report = {"ok": True, "summary": {"eligible": 2}, "installed": ["link"]}
        self.assertTrue(app.classify(fresh(materials=report, signedSurfaces={"link": ["streetDecks"]}))[1])
        self.assertFalse(app.classify(fresh(materials=report, signedSurfaces={}))[1])
        self.assertTrue(app.classify(fresh(finishIssues=[{"reason": "stale-signature"}]))[0])

    def test_controls_do_not_swap_distant_sites_or_shared_inputs_for_a_single_trial(self):
        args = argparse.Namespace(box=None, border=14, asset=None, at=None)
        row = {"asset": "station", "extent": [-5, 0, 10, 20], "trialArgs": ["--asset", "station"]}
        old = {"trials": [row], "surfaces": [], "paths": ["scene.py"], "unresolved": []}
        self.assertEqual(app.focus_args(args, old), row["trialArgs"])
        for another in (
            {"trials": [row, row]},
            {"unresolved": ["scene.py"]},
            {"surfaces": [{"trialArgs": None}]},
        ):
            with self.assertRaises(ValueError):
                app.focus_args(args, {**old, **another})
        inside = app.boundaries(old, [-6, -1, 10, 22])
        self.assertEqual(app.classify(fresh(impact=inside)), ([], []))
        smaller = app.boundaries(old, [-4, -1, 11, 22])
        self.assertEqual(smaller["outsideModels"], ["station"])
        self.assertTrue(app.classify(fresh(impact=smaller))[1])

    def test_conflicts_separate_from_incomplete_evidence_and_review_candidates(self):
        self.assertEqual(app.classify(fresh(candidates=[{"state": "gap"}])), ([], []))
        errors, review = app.classify(
            fresh(
                access={"conflictRoutes": 1},
                materials={"ok": False, "installed": []},
                baseline="prior",
                coverage="partial",
            )
        )
        self.assertEqual((len(errors), len(review)), (2, 2))
        self.assertTrue(app.classify(fresh(lost=[1]))[1])
        self.assertTrue(app.classify(fresh(missingTurns=["retired"]))[1])
        plan = {"rows": [{"key": "joint", "turns": [{"first": {"error": "blocked", "stage": "up"}}]}]}
        self.assertTrue(app.classify(fresh(turns=app.turns(plan)))[1])
        self.assertEqual(app.turns(plan)[0]["attempts"], ["blocked"])
        self.assertEqual(
            app.selected_turns(
                [{"key": "old"}, {"key": "a"}], ["a", "b"], {"links": [{"key": "a"}, {"key": "b"}]}
            ),
            (["a", "b"], ["old"]),
        )

    def test_stale_network_or_material_evidence_does_not_pass_as_the_next_baseline(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "trial").mkdir()
            for key in ("network.json", "roads.json", "trial/trial.json", "trial/fixed.json"):
                app.write(root / key, {"world": "prior", "scope": {}})
            app.write(root / "materials.json", {"ok": True})
            app.write(
                root / "intake.json",
                {
                    "schema": 1,
                    "kind": "local-intake",
                    "world": "prior",
                    "access": None,
                    "files": app.file_evidence(root, False),
                },
            )
            self.assertEqual(app.previous(root)["world"], "prior")
            (root / "materials.json").write_text('{"ok":false}')
            with self.assertRaises(ValueError):
                app.previous(root)

    def test_trial_must_be_the_same_local_runtime_as_full_graph(self):
        common = {"world": "p", "source": "s", "geometry": "g", "contact": "c", "navigation": "n"}
        trial = dict(**common, trial=True, layers={"site": "aa"}, focus=[0, 0, 1, 1])
        net = dict(**common, base=app.digest(app.ROADS), layers=[{"path": "site", "sha256": "aa"}])
        local = dict(net, scope={"box": trial["focus"]})
        full = dict(net, scope={})
        app.same_map(trial, local, full, None, None)
        for field in ("world", "source", "geometry", "navigation", "contact", "base"):
            with self.assertRaises(ValueError):
                app.same_map(trial, local, {**full, field: "changed"}, None, None)
        for other in (dict(full, scope={"box": [0, 0, 1, 1]}), dict(full, layers=[])):
            with self.assertRaises(ValueError):
                app.same_map(trial, local, other, None, None)
        with self.assertRaises(ValueError):
            app.same_map(trial, local, full, None, {"world": "stale"})

    def test_packaging_is_checked_by_raw_digest_even_with_equal_file_length(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "public").mkdir()
            path = root / "public/library.gz"
            path.write_bytes(gzip.compress(b"abc", mtime=0))
            row = {"asset": "mounted", "rawBytes": 3, "path": "library.gz", "sha256": app.digest(path)}
            incoming = root / "library.glb"

            def inspect(command, **kwargs):
                app.write(Path(command[-1]), {"summary": {}, "ok": True, "sha256": app.digest(incoming)})
                return argparse.Namespace(returncode=0)

            for i, (raw, key, want) in enumerate(
                [(b"abc", "mounted", ["mounted"]), (b"abd", "mounted", []), (b"abc", "other", [])]
            ):
                out = root / str(i)
                out.mkdir()
                incoming.write_bytes(raw)
                with (
                    patch.object(app, "ENGINE", root),
                    patch.object(app.subprocess, "run", side_effect=inspect),
                ):
                    self.assertEqual(app.candidate([row], incoming, key, out)["installed"], want)


if __name__ == "__main__":
    unittest.main()
