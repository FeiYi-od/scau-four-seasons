# SPDX-License-Identifier: MIT
"""在临时 Git 仓库验证共建检查。执行 python3 -I tools/ci/test_contributions.py。"""
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

CHECK = Path(__file__).with_name("check_contributions.py")
DISTRICT = "src/districts/center/"


class ContributionChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        self.put("models/xiaolan/blue.blend", "original")
        self.put("old.py", "pass")
        self.base = self.git("write-tree")

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True).strip()

    def put(self, name, text):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")
        self.git("add", "-f", "--", name)

    def check(self, *args, fails=False):
        result = subprocess.run([sys.executable, "-I", CHECK, "--base", self.base, *args],
                                cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode, int(fails), result.stderr)
        return result.stderr

    def test_index_and_tree_never_run_submitted_code(self):
        self.put(DISTRICT + "model.py", "open('ran', 'w')\ndef build(m): pass")
        self.put(DISTRICT + "status.json", '{"id":"center","stage":"building","sites":[]}')
        self.put("tools/landing/cover/index.html", "<main></main>")
        self.put("engine/public/models/sites.bin.gz", "asset")
        self.put(".env.example", "TOKEN=")
        (self.root / DISTRICT / "model.py").write_text("def invalid")
        self.check()
        self.check("--head", self.git("write-tree"))
        self.assertFalse((self.root / "ran").exists())

    def test_changed_renamed_and_generated_files(self):
        files = ("models/xiaolan/blue.blend", "test.BLEND12", "x.blend.001",
                 "web/dist/index.html", "web/source/web/dist/portable/index.html",
                 "web/delivery/site.zip", "web/publish/index.html", "Wushan-web/web/pack.py",
                 "engine/dist/worlds/campus/index.html", "engine/local/site/index.html",
                 "engine/node_modules/a/package.json", "_site/play.html", "release-files/demo.zip", ".env.local", "id_rsa")
        for name in files:
            self.put(name, "changed")
        self.git("mv", "old.py", "renamed.blend")
        (self.root / "link.py").symlink_to("/nonexistent")
        self.git("add", "link.py")
        errors = self.check(fails=True)
        for name in (*files, "renamed.blend", "link.py"):
            self.assertIn(name, errors)
        self.git("read-tree", "--empty")
        self.check()  # 清理旧文件应当允许

    def test_bad_syntax_and_district_contract(self):
        self.put("bad file.py", "def broken(")
        self.put("bad.json", "[NaN]")
        self.put(DISTRICT + "model.py", "def build(m, missing): pass")
        self.put(DISTRICT + "status.json",
                 '{"id":"center","stage":"built","sites":[{"id":"lib","xy":[0,0]}]}')
        errors = self.check("--head", self.git("write-tree"), fails=True)
        for item in ("bad file.py", "bad.json", "def build(m)", "sites[0].view"):
            self.assertIn(item, errors)


if __name__ == "__main__":
    unittest.main()
