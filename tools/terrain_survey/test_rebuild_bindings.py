# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the real binding pipeline, replacing only its external tools."""

import json
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

import rebuild_bindings as rb

SEED = ["streets", "verges", "gate", "roots", "inlays"]
FITTED = SEED + ["welds", "joins", "courses", "trees"]


class RebuildBindings(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.root = self.tmp / "checkout/engine"
        self.out = self.tmp / "output"
        for folder in ("node_modules/tsx", "scripts", "content/campus"):
            (self.root / folder).mkdir(parents=True)
        (self.root / rb.ATLAS).write_text("{}")
        (self.root / "scripts/probe.ts").write_text("original")
        for key in FITTED:
            path = self.root / rb.TILES[key]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(key))
        self.original = rb.snapshot(self.root)
        self.report = {"world": "campus", "relief": "mounted", "geometry": "mesh", "total": 4, "recut": 1}
        self.built = []
        self.before_report = Mock()
        self.enterContext(patch.object(rb.subprocess, "run", side_effect=self.tool))

    def tool(self, command, *, check, cwd, env):
        self.assertTrue(check and cwd.is_relative_to(self.out))
        self.assertFalse((cwd / "scripts/probe.ts").samefile(self.root / "scripts/probe.ts"))
        self.assertFalse((cwd / rb.TILES["roots"]).samefile(self.root / rb.TILES["roots"]))
        if self.built:  # Even the next capture must see the newly installed candidate.
            last = self.built[-1]
            self.assertEqual(json.loads((cwd / rb.TILES[last]).read_bytes()), self.value(last))
        args = list(map(str, command))
        script = next(i for i, a in enumerate(args) if a.endswith((".ts", ".py")))
        name = Path(args[script]).name

        def option(flag):
            return Path(args[args.index(flag) + 1])

        if name == "capture.ts":
            folder = Path(args[script + 1])
            folder.mkdir()
            meta = {
                "authoringWorld": "campus",
                "layers": [{"sha256": "mounted"}],
                "flags": sorted(a for a in args[script:] if a.startswith("--")),
            }
            if "--authoring" not in args:
                self.assertIn("--source-road", args)
            (folder / "capture.json").write_text(json.dumps(meta))
            return
        if name in {"survey.ts", "tree-roots.ts"}:
            Path(args[-1]).write_text("{}")
            return
        if name == "bind_grade.py":
            for flag, expected in [
                ("--survey", ["--authoring", "--paired", "--substrate"]),
                ("--client", ["--authoring", "--courses", "--unseated"]),
            ]:
                self.assertEqual(json.loads((option(flag) / "capture.json").read_bytes())["flags"], expected)
        if name == "west_roots.py":
            self.assertIn("--strict", args)
            self.assertTrue(option("--trees").is_file())
            self.assertEqual(
                json.loads((option("--client") / "capture.json").read_bytes())["flags"],
                ["--authoring", "--courses"],
            )
            self.assertEqual(
                json.loads((option("--survey") / "capture.json").read_bytes())["flags"],
                ["--authoring", "--paired", "--substrate"],
            )
        if name == "bake_courses.py":
            self.assertEqual(
                json.loads((option("--capture") / "capture.json").read_bytes())["flags"],
                ["--authoring", "--courses"],
            )
            self.before_report()
            option("--report").write_text(json.dumps(self.report))
        product = option("--out") if "--out" in args else Path(args[-1])
        self.assertEqual(product.parent, cwd.parent)
        (key,) = [k for k, v in rb.TILES.items() if Path(v).name == product.name]
        self.built.append(key)
        product.write_text(json.dumps(self.value(key)))

    @staticmethod
    def value(key):
        return key if key == "gate" else key + "-rebaked"

    def check_export(self, seed, expected):
        result = rb.rebuild(self.out, seed=seed, root=self.root)
        self.assertEqual(self.built, expected)
        self.assertEqual(rb.snapshot(self.root), self.original)
        self.assertEqual(json.loads((self.out / "bindings.json").read_bytes()), result)
        self.assertEqual(result["observed"], {} if seed else self.report)
        self.assertEqual(result["phase"], "seed" if seed else "fitted")
        self.assertEqual(result["atlas"], self.original[str(rb.ATLAS)])
        names = [rb.TILES[k] for k in expected]
        self.assertEqual(result["changed"], [n for n in names if n != rb.TILES["gate"]])
        self.assertEqual(
            result["files"],
            [{"file": n, "before": self.original[n], "after": rb.digest(self.out / "engine" / n)} for n in names],
        )
        self.assertEqual(
            {str(p.relative_to(self.out)) for p in self.out.rglob("*") if p.is_file()},
            {"bindings.json", *("engine/" + n for n in names)},
        )

    def test_seed_stops_before_welds(self):
        self.check_export(True, SEED)

    def test_fitted_uses_paired_then_seated_capture(self):
        self.check_export(False, FITTED)

    def test_output_must_be_empty_outside_checkout_and_not_a_link(self):
        self.out.mkdir()
        (self.out / "keep").write_text("keep")
        link = self.tmp / "link"
        link.symlink_to(self.root)
        outside = self.tmp / "outside"
        (self.tmp / "empty").mkdir()
        outside.symlink_to(self.tmp / "empty")
        for path in (self.out, self.root / "new", link / "new", outside):
            with self.subTest(path=path), self.assertRaises(ValueError):
                rb.rebuild(path, root=self.root)
        self.assertEqual((self.out / "keep").read_text(), "keep")
        self.assertFalse((self.root / "new").exists())
        self.assertFalse(self.built)

    def test_replace_refuses_links_and_invalid_json_before_writing(self):
        product = self.tmp / "product"
        product.symlink_to(self.root / rb.ATLAS)
        with self.assertRaises(ValueError):
            rb.replace(self.root, "roots", product)
        product.unlink()
        product.write_text("{")
        with self.assertRaises(json.JSONDecodeError):
            rb.replace(self.root, "roots", product)
        self.assertEqual(rb.snapshot(self.root), self.original)
        dst = self.root / rb.TILES["roots"]
        dst.unlink()
        dst.symlink_to(self.root / rb.ATLAS)
        product.write_text("[]")
        with self.assertRaises(ValueError):
            rb.replace(self.root, "roots", product)
        self.assertTrue(dst.is_symlink() and product.exists())

    def test_failed_generation_discards_only_the_staged_files(self):
        self.before_report.side_effect = subprocess.CalledProcessError(1, "bake")
        with self.assertRaises(subprocess.CalledProcessError):
            rb.rebuild(self.out, root=self.root)
        self.assertEqual(self.built, FITTED[:-2])
        self.assertEqual(rb.snapshot(self.root), self.original)
        self.assertEqual(list(self.out.iterdir()), [])

    def test_report_must_match_world_and_relief(self):
        for key in ("world", "relief"):
            self.built.clear()
            with self.subTest(key=key), patch.dict(self.report, {key: "stale"}):
                with self.assertRaisesRegex(ValueError, "different grade"):
                    rb.rebuild(self.out, root=self.root)
                self.assertEqual(list(self.out.iterdir()), [])

    def test_concurrent_input_change_invalidates_the_export(self):
        for path in (rb.ATLAS, rb.TILES["joins"]):
            self.built.clear()
            self.before_report.side_effect = lambda p=path: (self.root / p).write_text("[]")
            with self.subTest(path=path):
                with self.assertRaisesRegex(ValueError, "inputs changed"):
                    rb.rebuild(self.out, root=self.root)
                self.assertEqual((self.root / path).read_text(), "[]")
                self.assertEqual(list(self.out.iterdir()), [])
