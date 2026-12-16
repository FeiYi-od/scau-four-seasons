# SPDX-License-Identifier: MIT
"""Exercise the maintenance planner without checking out or running a contribution."""
import os
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("review.py")
review = runpy.run_path(str(SCRIPT))


class Scope(unittest.TestCase):
    def plan(self, *paths, full=False):
        return review["plan"]([("M", path) for path in paths], full=full)

    def test_build_inputs_and_documentation(self):
        guides = self.plan("web/README.md", "web/CONTRIBUTING.md", "src/districts/taishan/README.md")
        self.assertFalse(guides["web"] or guides["rules"] or guides["districts"])
        self.assertEqual(set(guides["counts"]), {"说明与资料"})
        for item in ("web/复建.md", "web/qa/requirements-ci.txt", "web/source/web/assets/bark.webp",
                     "tools/ci/test_web_checkout.py", "tools/html-pack/pack.py", "wushan.py"):
            self.assertTrue(self.plan(item)["web"], item)

    def test_models_and_client(self):
        taishan = self.plan("src/districts/taishan/shop.py")
        self.assertTrue(taishan["districts"] and taishan["web"])
        self.assertFalse(taishan["all_districts"])
        self.assertTrue(self.plan("web/source/web/assets/campus.gz")["districts"])
        ride = self.plan("web/source/web/src/ride.js", "web/source/web/src/direct.js")
        self.assertTrue(ride["web"])
        self.assertFalse(ride["districts"])
        self.assertIn("路面与通行", ride["counts"])
        self.assertIn("资源加载", ride["counts"])

    def test_maintenance_and_manual_runs(self):
        for path in (".github/workflows/contributions.yml", ".agents/skills/wushan-maintain/SKILL.md",
                     "AGENTS.md", "tools/ci/check_contributions.py"):
            self.assertTrue(self.plan(path)["rules"])
        for result in (self.plan(full=True), self.plan(".github/workflows/contributions.yml")):
            self.assertTrue(all(result[key] for key in ("districts", "all_districts", "web", "rules")))

    def test_git_range_deleted_paths_untrusted_names_and_staged_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def git(*args):
                return subprocess.check_output(["git", "-c", "user.name=Test", "-c",
                    "user.email=test@example.org", "-c", "commit.gpgSign=false", *args],
                    cwd=root, text=True).strip()

            def add(name):
                path = root / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("raise RuntimeError('do not import me')", encoding="utf-8")
                git("add", "--", name)

            def cli(*args):
                return subprocess.check_output([sys.executable, "-I", SCRIPT, *args], cwd=root,
                    env={**os.environ, "GITHUB_OUTPUT": str(root / "outputs")}, text=True)

            git("init", "-q")
            original = "src/districts/center/model.py"
            add(original)
            git("commit", "-qm", "base")
            base = git("rev-parse", "HEAD")
            git("rm", "-q", original)
            bad = "notes/unsafe\nEND_NOTE\nweb=false\n::error::boom.md"
            add(bad)
            (root / "web").mkdir()
            (root / "web/pack.py").write_text("untracked", encoding="utf-8")
            staged = cli("--staged", "--actions")
            self.assertIn("2 个变动路径", staged)
            self.assertIn("1 条旧路径", staged)
            output = (root / "outputs").read_text()
            self.assertIn("districts=true\n", output)
            self.assertIn("web=true\n", output)
            self.assertEqual(output.count("\nEND_NOTE\n"), 1)
            self.assertNotIn("boom", staged + output)
            git("commit", "-qm", "changes")
            result = cli("--base", base, "--head", "HEAD")
            self.assertIn("分区建模", result)
            self.assertIn("未发现文件差异", cli("--staged"))


if __name__ == "__main__":
    unittest.main()
