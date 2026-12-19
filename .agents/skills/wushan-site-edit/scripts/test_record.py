# SPDX-License-Identifier: MIT
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class Record(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.audit = self.root / "audit.json"
        self.data = dict(schema=1, site="LS-029", source={"sha256": "1"*64, "file": "Private.blend"},
                         edited={"sha256": "2"*64}, manifestSha256="3"*64, ok=True,
                         summary={"info": 0, "error": 0, "warning": 1},
                         issues=[dict(id="wsp.a", name="石案|<构件>", code="position", unit="m",
                                      expected=[3., 4., 5.], actual=[3., 4., 4.96], value=.04,
                                      severity="warning", cause="对象变换", evidence="世界原点位移")])
        self.note = ["--where", "惠泽亭 · 亭心", "--proof", "侧视图 B"]

    def invoke(self, *args, ok=True):
        self.audit.write_text(json.dumps(self.data), encoding="utf-8")
        run = subprocess.run([sys.executable, "-I", str(Path(__file__).with_name("record.py")),
                              "--audit", str(self.audit), "--out", str(self.root / "notes"), *map(str, args)],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0 if ok else 1, run.stderr)
        self.assertNotIn("Traceback", run.stderr)
        return Path(run.stdout.strip())

    def test_pending_keeps_signed_values_and_no_paths(self):
        p = self.invoke(*self.note)
        self.assertEqual(self.invoke(*self.note), p)
        self.assertEqual(self.invoke("--check", p), p)
        text = (p/"README.md").read_text(encoding="utf-8")
        self.assertIn("待查", text)
        self.assertIn("-0.040000", text)
        self.assertNotIn("<构件>", text)
        self.assertNotIn("Private.blend", (p/"record.json").read_text())
        (p/"README.md").write_text("edited")
        self.invoke("--check", p, ok=False)
        self.invoke(*self.note, ok=False)

    def test_evidence_and_blocking(self):
        self.invoke("--where", "亭", ok=False)
        self.invoke(*self.note, "--cause", "猜测", ok=False)
        self.invoke(*self.note, "--status", "intentional", ok=False)
        self.invoke(*self.note, "--status", "intentional", "--cause", "核准移动")
        self.data["ok"] = False
        self.data["issues"][0]["severity"] = "error"
        self.data["summary"].update(error=1, warning=0)
        self.invoke(*self.note, "--status", "intentional", "--cause", "手动缩放", ok=False)
        self.invoke(*self.note, "--status", "rejected", "--cause", "手动缩放")

    def test_fixed_must_recheck_a_different_edit_on_same_manifest(self):
        f = self.root / "fixed.json"
        cmd = [*self.note, "--status", "fixed", "--cause", "父级移动", "--recheck", f]
        self.invoke(*cmd, ok=False)
        second = dict(self.data, issues=[], summary={"info": 0, "error": 0, "warning": 0})
        f.write_text(json.dumps(second))
        self.invoke(*cmd, ok=False)
        second.update(edited={"sha256": "4"*64}, manifestSha256="5"*64)
        f.write_text(json.dumps(second))
        self.invoke(*cmd, ok=False)
        second.update(manifestSha256="3"*64)
        f.write_text(json.dumps(second))
        p = self.invoke(*cmd)
        self.invoke("--check", p, "--recheck", f)
        self.data["issues"][0]["value"] = .07
        self.invoke("--check", p, "--recheck", f, ok=False)

    def test_invalid_records_do_not_create_files(self):
        self.invoke(*self.note, "--proof", "file:///Users/example", ok=False)
        self.data["site"] = "../away"
        self.invoke(*self.note, ok=False)
        self.data["site"] = "LS-029"
        self.data["issues"][0]["value"] = float("nan")
        self.invoke(*self.note, ok=False)
        self.data["issues"] = []
        self.data["summary"]["warning"] = 0
        self.invoke(*self.note, ok=False)
        self.assertFalse((self.root/"notes").exists())


if __name__ == "__main__":
    unittest.main()
