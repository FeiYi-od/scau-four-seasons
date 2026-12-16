# SPDX-License-Identifier: MIT
"""用临时 Git 树验证分区检查，运行 python3 -I tools/ci/test_districts.py -v。"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

CHECK = Path(__file__).with_name("check_districts.py")


class DistrictChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        self.src = self.root / "src/districts"
        self.put("scene.py", "import sys\nassert sys.argv[1:]\nprint('ran scene')")
        for zone in ("center", "south", "taishan", "yanshan"):
            self.put(zone + "/model.py")
            self.put(zone + ("/check.py" if zone == "yanshan" else "/test_model.py"))
        for test in ("center/library_test", "taishan/zhiyuan_test", "taishan/shop_test",
                     "facade78/package"):
            self.put(test + ".py")
        self.put("south/input.json", "{}")
        self.base = self.tree()

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, text=True).strip()

    def put(self, name, text="pass"):
        path = self.src / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def tree(self):
        self.git("add", "-A")
        return self.git("write-tree")

    def check(self, *args, code=0, head=None, **env):
        mode = [] if "--all" in args else ["--base", self.base, "--head", head or self.tree()]
        result = subprocess.run([sys.executable, "-I", CHECK, *mode, *args],
                                cwd=self.root, capture_output=True, text=True, env={**os.environ, **env})
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
        return result.stdout + result.stderr

    def test_skips_docs_unrelated_unknown_and_unbuilt(self):
        for name in ("center/evidence.md", "songshan/frontage.partial.py", "history/status.json",
                     "fake/model.py", "fake/test_model.py", "facade78/README.md"):
            self.put(name)
        (self.root / "README.md").write_text("other files")
        out = self.check()
        self.assertIn("跳过", out)
        self.assertNotIn("scene.py", out)

    def test_only_registered_entry_points_and_no_execution_in_list(self):
        self.put("taishan/shop_super62/glyph62.json.gz")
        self.put("taishan/other_test.py", "raise SystemExit(9)")
        self.put("taishan/odd\nname.py", "raise SystemExit(10)")
        out = self.check("--list")
        self.assertNotIn("ran scene", out)
        self.assertIn("scene.py taishan\n", out)
        self.assertNotIn("other_test", out)
        self.assertNotIn("south", out)
        for name in ("test_model", "shop_test", "zhiyuan_test"):
            self.assertEqual(out.count(f"taishan/{name}.py"), 1)
        self.assertIn("ran scene", self.check())

    def test_shared_collector_and_new_district(self):
        self.put("scene.py", "pass")
        self.put("qilin_north/model.py")
        out = self.check("--list")
        self.assertIn("scene.py center south taishan qilin_north yanshan\n", out)
        for name in ("center/library_test.py", "yanshan/check.py", "facade78/package.py"):
            self.assertIn(name, out)
        self.assertNotIn("qilin_north/test_model.py", out)

    def test_all_reads_worktree_and_checker_change_selects_all(self):
        checker = self.root / "tools/ci/check_districts.py"
        checker.parent.mkdir(parents=True)
        checker.write_text("pass")
        out = self.check("--list", GITHUB_EVENT_NAME="push")
        self.assertIn("scene.py center south taishan yanshan", out)
        self.assertIn("facade78/package.py", out)
        self.put("history/model.py")
        out = self.check("--all", GITHUB_EVENT_NAME="workflow_dispatch")
        self.assertIn("scene.py center south history taishan yanshan", out)
        self.assertIn("ran scene", out)

    def test_campus_mask_only_checks_chashan(self):
        self.put("chashan/model.py")
        self.put("chashan/test_model.py")
        self.base = self.tree()
        campus = self.root / "web/source/web/assets/campus.gz"
        campus.parent.mkdir(parents=True)
        campus.write_bytes(b"test")
        out = self.check()
        self.assertIn("scene.py chashan\n", out)
        self.assertIn("chashan/test_model.py", out)

    def test_rename_checks_both_districts(self):
        (self.src / "south/input.json").rename(self.src / "yanshan/input.json")
        out = self.check()
        self.assertIn("scene.py south yanshan\n", out)
        self.assertIn("yanshan/check.py", out)

    def test_only_r78(self):
        self.put("facade78/fit.json")
        out = self.check()
        self.assertIn("facade78/package.py", out)
        self.assertNotIn("scene.py", out)

    def test_r78_package_runs_when_its_zones_change(self):
        # package.py 汇总 south/center/taishan/qilin_south 与 addon 的锚点/移除 ID。
        self.put("taishan/model.py", "changed")
        out = self.check("--list")
        self.assertIn("facade78/package.py", out)

    def test_r78_package_not_run_for_unrelated_district(self):
        self.put("chashan/model.py")
        self.put("chashan/test_model.py")
        out = self.check("--list")
        self.assertIn("scene.py chashan\n", out)
        self.assertNotIn("facade78/package.py", out)

    def test_deleted_test_and_cross_district_import(self):
        (self.src / "south/test_model.py").unlink()
        out = self.check("--list")
        self.assertIn("south/test_model.py", out)
        self.assertIn("taishan/zhiyuan_test.py", out)
        self.assertIn("分区检查失败", self.check(code=2))

    def test_failure_preserves_exit_code(self):
        self.put("center/test_model.py", "raise SystemExit(17)")
        self.assertIn("分区检查失败", self.check(code=17))

    def test_rejects_privileged_event_or_wrong_checkout(self):
        self.put("center/model.py", "changed")
        out = self.check(code=2, GITHUB_ACTIONS="true", GITHUB_EVENT_NAME="pull_request_target")
        self.assertNotIn("ran scene", out)
        self.assertIn("普通 pull_request", out)
        head = self.tree()
        self.put("center/model.py", "different")
        self.assertIn("不一致", self.check(head=head, code=2))


if __name__ == "__main__":
    unittest.main()
