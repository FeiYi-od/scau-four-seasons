# SPDX-License-Identifier: MIT
"""Run with the Python standard library on the manually selected commit."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import tempfile
import unittest

CI = runpy.run_path(str(Path(__file__).with_name("site_intake.py")))
INTAKE = runpy.run_path(str(CI["INTAKE"]))


class Intake(unittest.TestCase):
    def test_request_is_one_id_not_a_revision_path_or_option(self):
        load = CI["request"]
        manual, branch = "workflow_dispatch", "refs/heads/verified"
        for kind, target in (("asset", "eastapproach"), ("at", "campus.liuyi")):
            self.assertEqual(load(manual, branch, dict(kind=kind, target=target)), (kind, target))
        for event, ref in (("pull_request", branch), (manual, "refs/tags/main"), (manual, "refs/pull/9/head"),
                           (manual, "refs/heads/gh-readonly-queue/main/test")):
            with self.assertRaises(ValueError):
                load(event, ref, {"kind": "asset", "target": "eastapproach"})
        for kind, target in (("base", "HEAD"), ("at", "--glb"), ("asset", "abc\ndef"), ("at", "../road")):
            with self.assertRaises(ValueError):
                load(manual, branch, dict(kind=kind, target=target))

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        job = self.job = self.root / "job"
        folder = job / "trial"
        folder.mkdir(parents=True)
        for name in ("README.md", "trial/fixed.json", "roads.json", "trial/index.html", "trial/height.png",
                     "trial/focus.webp", "trial/sector--5-12.webp", "trial/sector--5-12-depth.png",
                     "trial/world.field", "trial/raster.so", ".env", "unexpected.json"):
            (job / name).write_bytes(b"{}")
        (job / "network.json").write_text('{"world":"live","scope":{}}')
        tile = dict(box=[-5, 12, 10, 25], preview="sector--5-12.webp",
                    colourSHA256=sha256(b"{}").hexdigest(), heightSHA256=sha256(b"{}").hexdigest())
        (folder / "trial.json").write_text(json.dumps(dict(world="live", sectors=[tile],
                                                       fieldSHA256=sha256(b"{}").hexdigest())))

    def prepare(self):
        doc = dict(schema=1, kind="local-intake", world="live", files=INTAKE["file_evidence"](self.job, False),
                   access=None)
        (self.job / "intake.json").write_text(json.dumps(doc))

    def test_whitelist_with_and_without_optional_signed_finishes(self):
        for optional in (False, True):
            if optional:
                (self.job / "mounted-finishes.json").write_text("{}")
            self.prepare()
            out = self.root / ("compiled" if optional else "plain")
            CI["package"](self.job, out, "f"*40, "at", "campus.liuyi")
            self.assertEqual(INTAKE["previous"](out)["world"], "live")
            self.assertEqual((out / "mounted-finishes.json").exists(), optional)
            self.assertTrue((out / "trial/world.field").is_file())
            for name in ("trial/raster.so", ".env", "unexpected.json"):
                self.assertFalse((out / name).exists())
            for line in (out / "SHA256SUMS").read_text().splitlines():
                digest, name = line.split("  ")
                self.assertEqual(digest, sha256((out / name).read_bytes()).hexdigest())

    def test_stale_and_linked_data_cannot_be_published(self):
        self.prepare()
        for n, name in enumerate(("trial/world.field", "trial/sector--5-12.webp", "network.json", "trial/index.html")):
            src = self.job / name
            if name.endswith(".html"):
                src.unlink()
                src.symlink_to(self.job / ".env")
            else:
                src.write_bytes(b'{"stale":1}')
            with self.assertRaises(ValueError):
                CI["package"](self.job, self.root / str(n), "f"*40, "at", "campus.liuyi")
            src.unlink()
            src.write_bytes(b'{"world":"live","scope":{}}' if name == "network.json" else b"{}")


if __name__ == "__main__":
    unittest.main()
