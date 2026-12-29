# SPDX-License-Identifier: MIT
"""Offline contract tests. All fixtures live inside a private temporary git repository."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import capacity
import retire
import runtime
import stage


class Capacity(unittest.TestCase):
    def test_only_content_addressed_architectural_packets_are_managed(self):
        match = retire.MANAGED.fullmatch
        self.assertIsNotNone(match("campus/parts/west.bin.03e1e3fe7fa7.gz"))
        for name in ("west.bin.gz", "west.03e1e3fe7fa7.gz", "draft/west.bin.03e1e3fe7fa7.gz",
                     "west.bin.03e1e3fe7fa7.gz.bak", "west.bin.zzzzzzzzzzzz.gz"):
            self.assertIsNone(match("campus/parts/" + name))

    def test_replacement_inherits_previous_urls_and_archives(self):
        base = {"models/new.bin": 4, "models/old.bin": 9, "archive/old.zip": 100, "index.html": 5}
        build = {"models/new.bin": 4, "index.html": 2, "models/extra.bin": 20}
        result = capacity.measure(build, base)
        self.assertEqual((result["existing"], result["retained"], result["additional"]), (118, 109, 17))
        self.assertEqual((result["projected"], result["added"]), (135, 1))
        self.assertEqual(result["categories"]["下载包"], 100)
        self.assertEqual(result["increases"], [("models/extra.bin", 20)])
        self.assertEqual(result["headroom"], capacity.BUDGET - 135)
        self.assertIn("净变化 +17 B", capacity.markdown(result))
        self.assertIn("-3 B", capacity.markdown(capacity.measure({"x": 1}, {"x": 4})))

    def test_lamp_names_need_the_specific_format(self):
        self.assertIsNotNone(retire.MANAGED.fullmatch("models/lights."+"e"*16+".bin.gz"))
        for name in ["models/other."+"e"*16+".bin.gz", "models/lights.no-id.bin.gz",
                     "art/preview/inputs.json", "archive/d6991615be2b/data/"+"1"*24+".bin"]:
            self.assertIsNone(retire.MANAGED.fullmatch(name))

    def test_downloads_belong_on_releases_not_pages(self):
        live = {"motion/sources.0123456789ab.zip": 400, "archive/old/index.html": 237,
                "archive/old/credits.txt": 1200, "archive/old/.nojekyll": 0,
                "maps/campus.123.json.gz": 55, "404.html": 4000}
        self.assertEqual(capacity.measure(live)["downloads"], [])
        bad = {"archive/old/data/a.bin": 200, "Downloads/latest.bin": 1, "latest.ZIP": 2,
               "art/new.blend": 50, "motion/custom.zip": 9, "archive/other/index.html": 70000}
        report = capacity.measure({**live, **bad})
        self.assertEqual(report["downloads"], sorted(bad))
        self.assertEqual(report["downloadBytes"], sum(bad.values()))
        self.assertIn("GitHub Releases", capacity.markdown(report))
        self.assertEqual(capacity.measure(bad, bad)["downloads"], [])
        self.assertEqual(capacity.measure({"latest.ZIP": 3}, bad)["downloads"], ["latest.ZIP"])

    def test_metadata_rejects_partial_duplicate_or_negative(self):
        rows = [dict(path=n, type="blob", mode="100644", size=50) for n in ("index.html", "play.html")]
        data = dict(tree=rows, truncated=False, sha="e" * 40)
        self.assertEqual(sum(capacity.tree(data).values()), 100)
        for change in ({"truncated": True}, {"tree": rows[:1]}, {"tree": rows*2},
                       {"tree": rows + [dict(rows[0], path="old", size=-5)]},
                       {"tree": rows + [dict(rows[0], path="link", mode="120000")]}):
            with self.assertRaises(ValueError):
                capacity.tree({**data, **change})

    def test_summary_does_not_interpolate_file_names(self):
        names = {"models/bad\n## name": 1_000_000_001}
        report = capacity.markdown(capacity.measure(names, {}))
        self.assertIn("超过 1 GB", report)
        self.assertNotIn("## name", report)
        self.assertIn("余量未知", capacity.markdown(dict(capacity.measure(names), warning="bad")))

    def test_symlink_is_not_a_regular_asset(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root / ".git").mkdir()
            (root / ".git/hidden").write_bytes(b"hidden")
            (root / "file").write_bytes(b"hello")
            self.assertEqual(capacity.folder(root), {"file": 5})
            try:
                (root / "link").symlink_to(root / "file")
            except OSError:
                self.skipTest("symlinks not available")
            with self.assertRaises(ValueError):
                capacity.folder(root)

    def test_sparse_patterns_are_literal(self):
        for name in ("*.bin", "../secret", "foo/../bar", ".git/config", "one\n/two", "/a", "dir/", "!old"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                runtime.asset_path(name)

    def test_keep_last_two_and_recently_superseded(self):
        now = 10 * retire.GRACE
        times = [now - 10, now - 100, now - 4 * retire.GRACE, now - 7 * retire.GRACE]
        versions = [(str(i), t, {"engine." + str(i)*12 + ".js": str(i)*12}) for i, t in enumerate(times)]
        _, _, refs = retire.collect(versions, now)
        self.assertEqual(refs, ["0", "1", "2"])
        self.assertEqual(retire.collect(versions, now+2*retire.GRACE)[2], ["0", "1"])
        # A release with the same referenced assets does not spend the rollback slot.
        self.assertEqual(retire.collect([versions[0], *versions], now)[2], refs)


class Pages(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.root = self.base / "pages"
        self.root.mkdir()
        self.git("init", "-q", "--template=")
        self.git("config", "uploadpack.allowfilter", "true")
        for f in runtime.SHELL:
            self.write(f, b"static")
        self.write("home/cover.webp", b"cover")
        photos = []
        for data in (b"large", b"small"):
            name = "explore/"+runtime.sha(data)[:24]+".webp"
            self.write(name, data)
            photos.append("./"+name)
        atlas = dict(game="play.html", web=True, menu=[dict(points=[dict(id="test")])], photos={"test": photos})
        self.write("explore.html", ('<script type="application/json" id="data">'+json.dumps(atlas)+'</script>').encode())
        self.write("archive/name/prior.zip", b"zip")
        self.write("models/unknown.aaaaaaaaaaaa.gz", b"private")
        self.history = [self.publish(i) for i in range(3)]
        self.latest = self.history[-1][0]
        self.lock = dict(commit=self.latest, **runtime.Release(self.root).verify())
        self.now = self.root.stat().st_mtime + 3 * retire.GRACE

    def write(self, name, data):
        p = self.root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)

    def git(self, *args):
        return subprocess.check_output(["git", "-c", "user.name=Tests", "-c", "user.email=test@example.org",
                                        "-c", "commit.gpgSign=false", *args], cwd=self.root).decode().strip()

    def publish(self, i, compressed=False):
        script = b"never execute " + bytes([i])
        engine = "engine."+runtime.sha(script)[:12]+".js"
        self.write(engine, script)
        sri = base64.b64encode(hashlib.sha256(script).digest()).decode()
        raw = b"tile"+bytes([i])
        tag = runtime.sha(raw)[:16]
        tile = "campus/pages/"+tag+".gz"
        self.write(tile, raw)
        version = str(i)*64
        path = "maps/campus."+version[:12]+"."+"f"*12+".json"
        world = json.dumps(dict(version=version, id="campus", atlas=dict(pages=[[0]*10+[len(raw), tag]]))).encode()
        if compressed:
            path, world = runtime.world_payload(json.loads(world), True)
        self.write(path, world)
        ref = {"bytes": len(world), "sha256": runtime.sha(world)}
        manifest = dict(schema=1, maps=dict(campus=dict(path=path, version=version)), files={path: ref})
        html = ('<script type="application/json" id="wushan-build">'+json.dumps(manifest)+'</script>'
                +f'<script src="./{engine}" integrity="sha256-{sri}"></script>')
        if compressed:
            html += '<link rel="preload" href="./'+path+'">'
        self.write("play.html", html.encode())
        self.git("add", ".")
        self.git("commit", "-qm", str(i))
        return self.git("rev-parse", "HEAD"), {engine, tile, path}

    def test_packed_map_keeps_wsp_selection_and_pack_authoring(self):
        original = runtime.Release(self.root)
        self.assertTrue(original.path.endswith(".json"))
        revision, _ = self.publish(3, True)
        release = runtime.Release(self.root)
        self.assertIsNotNone(retire.MANAGED.fullmatch(release.path))
        self.assertTrue(release.path.endswith(".json.gz"))
        same, data, _ = release.assemble(release.world)
        self.assertEqual((same, data), (release.path, (self.root / same).read_bytes()))
        changed = dict(release.world, version="4"*64, title="华山 < 地图")
        path, content, html = release.assemble(changed)
        self.assertEqual((path, content), runtime.world_payload(changed, True))
        self.assertNotIn(release.path, html.decode())
        self.assertIn(f'href="./{path}"', html.decode())
        self.assertEqual(runtime.GameIndex(html.decode(), lambda _: content).world, changed)
        with self.assertRaisesRegex(ValueError, "完整性"):
            runtime.GameIndex(html.decode(), lambda _: content[:-1])
        info = dict(commit=revision, **release.verify())
        with patch.object(runtime, "PROJECT", self.root.as_uri()):
            folder = runtime.acquire(info, self.base/"packed")
            self.assertEqual(runtime.Release(folder).verify(), release.verify())
        self.assertEqual(set(release.pages), {s for s in release.files if s.startswith("campus/pages/")})

    def test_packed_map_rejects_truncated_joined_or_excess_output(self):
        v = "b"*64
        m = {"id": "campus", "version": v}
        path, content = runtime.world_payload(m, True)
        self.assertEqual(runtime.read_world(path, content, v), m)
        for b in (b"", b"invalid", content[:-1], content+content, content+b"tail"):
            name = "maps/campus."+v[:12]+"."+runtime.sha(b)[:12]+".json.gz"
            with self.assertRaises(ValueError):
                runtime.read_world(name, b, v)
        with self.assertRaisesRegex(ValueError, "路径"):
            runtime.read_world(path, content, "c"*64)
        with patch.object(runtime, "WORLD_LIMIT", 8):
            with self.assertRaisesRegex(ValueError, "预算"):
                runtime.read_world(path, content, v)
            with self.assertRaisesRegex(ValueError, "预算"):
                runtime.world_payload(m, True)

    def test_remote_cache_has_exact_files(self):
        with patch.object(runtime, "PROJECT", self.root.as_uri()):
            cache = runtime.acquire(self.lock, self.base/"cache")
            selected = {p.relative_to(cache).as_posix() for p in cache.rglob("*") if p.is_file()}
            self.assertEqual(selected, set(runtime.Release(self.root).files))
            self.assertFalse((cache / ".git").exists())
            self.assertEqual(runtime.acquire(self.lock, self.base/"cache"), cache)
            broken = {**self.lock, "inventory": "0"*64}
            with self.assertRaises(ValueError):
                runtime.acquire(broken, self.base/"broken")
            self.assertFalse((self.base/"broken"/self.latest).exists())

    def test_unchanged_game_reuses_other_commit_offline_but_checks_whole_inventory(self):
        folder = self.base / "cache"
        with patch.object(runtime, "PROJECT", self.root.as_uri()):
            original = runtime.acquire(self.lock, folder)
        moved = {**self.lock, "commit": "1"*40}
        with patch.object(runtime.subprocess, "check_output", side_effect=AssertionError("unexpected fetch")):
            self.assertEqual(runtime.acquire(moved, folder), original)
            self.assertFalse((folder / moved["commit"]).exists())
            (original / "home/cover.webp").write_bytes(b"bad cache")
            self.assertIsNone(runtime.cached(moved, folder))

    def test_publishing_guard_counts_archives_before_writing(self):
        current = sum(capacity.folder(self.root).values())
        with patch.object(capacity, "BUDGET", current + 10):
            stage.preflight(self.root, {"archive/name/prior.zip": 3, "new": 10})
            with self.assertRaisesRegex(ValueError, "GitHub Releases"):
                stage.preflight(self.root, {"download.zip": 1})
            with self.assertRaisesRegex(ValueError, "未写入"):
                stage.preflight(self.root, {"new": 11})
        self.assertFalse(self.git("status", "--porcelain"))

    def test_play_only_keeps_the_entire_gallery_and_requires_matching_approval(self):
        previews = set()
        for stamp in [b"old", b"next", b"latest"]:
            name = runtime.sha(stamp)[:24] + ".webp"
            previews.add("art/preview/" + name)
            self.write("art/preview/" + name, stamp)
            self.write("art/index.html", ("<img src=\"preview/" + name + "\">").encode())
            self.git("add", ".")
            self.git("commit", "-qm", "gallery")
        all_files = retire.plan(self.root, [self.latest], self.now)
        scoped = retire.plan(self.root, [self.latest], self.now, play_only=True)
        self.assertEqual(scoped["scope"], "play")
        self.assertEqual({r["path"] for r in scoped["remove"]}, self.history[0][1])
        self.assertEqual(len(all_files["remove"]), len(scoped["remove"]) + 1)
        with self.assertRaises(ValueError):
            retire.stage(self.root, {**scoped, "scope": "all"}, scoped)
        with self.assertRaises(ValueError):
            retire.plan(self.root, [], self.now, engines_only=True, play_only=True)
        retire.stage(self.root, scoped, scoped)
        self.assertTrue(all((self.root / n).is_file() for n in previews))
        runtime.Release(self.root).verify(self.lock)

    def test_latest_engine_only_retires_recoverable_unreferenced_clients(self):
        old, previous, latest = [next(s for s in paths if s.startswith("engine.")) for _, paths in self.history]
        unknown = "engine.0123456789ab.js"
        self.write(unknown, b"not in any manifest")
        self.git("add", ".")
        self.git("commit", "-qm", "other public files")
        now = self.root.stat().st_mtime
        report = retire.plan(self.root, [self.latest], now, latest_engine=True)
        self.assertEqual({r["path"] for r in report["remove"]}, {old, previous})
        pinned = retire.plan(self.root, [self.latest, self.history[1][0]], now, latest_engine=True)
        self.assertEqual([r["path"] for r in pinned["remove"]], [old])
        normal = retire.plan(self.root, [self.latest], now, engines_only=True)
        self.assertFalse(normal["remove"])
        with self.assertRaises(ValueError):
            retire.stage(self.root, report, normal)
        retire.stage(self.root, report, report)
        self.git("commit", "-qm", "store old clients at their exact historical commits")
        self.assertTrue((self.root / latest).exists() and (self.root / unknown).exists())
        self.assertFalse(retire.plan(self.root, [self.latest], now)["remove"])
        runtime.Release(self.root).verify(self.lock)
        self.assertTrue(self.git("show", self.history[1][0]+":"+previous))
        with self.assertRaisesRegex(ValueError, "保留版本已缺件"):
            retire.plan(self.root, [self.history[1][0]], now)

    def test_latest_engine_keeps_direct_links_and_checks_archive_bytes(self):
        old = next(s for s in self.history[0][1] if s.startswith("engine."))
        self.write("other.html", ('<script src="./'+old+'"></script>').encode())
        self.git("add", ".")
        self.git("commit", "-qm", "direct link")
        report = retire.plan(self.root, [self.latest], self.now, latest_engine=True)
        self.assertIn(old, report["linked"])
        self.assertNotIn(old, {r["path"] for r in report["remove"]})
        original = retire.git

        def corrupt(root, *args):
            if args == ("show", self.history[0][0]+":"+old):
                return b"bad archive"
            return original(root, *args)

        with patch.object(retire, "git", corrupt), self.assertRaises(ValueError):
            retire.plan(self.root, [self.latest], self.now, latest_engine=True)

    def test_scoped_retirement_preserves_all_maps_and_previews(self):
        all_files = retire.plan(self.root, [self.latest], self.now)
        scoped = retire.plan(self.root, [self.latest], self.now, engines_only=True)
        old = {name for name in self.history[0][1] if name.startswith("engine.")}
        self.assertTrue(old)
        self.assertEqual({row["path"] for row in scoped["remove"]}, old)
        with self.assertRaises(ValueError):
            retire.stage(self.root, all_files, scoped)
        retire.stage(self.root, scoped, scoped)
        self.assertEqual(set(self.git("diff", "--cached", "--name-only").splitlines()), old)
        runtime.Release(self.root).verify(self.lock)

    def test_retire_only_proven_unused_files_and_handle_stale_plan(self):
        report = retire.plan(self.root, [self.latest], self.now)
        self.assertEqual({r["path"] for r in report["remove"]}, self.history[0][1])
        self.assertFalse(retire.plan(self.root, [self.history[0][0]], self.now)["remove"])
        with self.assertRaises(ValueError):
            retire.stage(self.root, {**report, "remove": []}, report)
        self.assertFalse(self.git("status", "--porcelain"))
        retire.stage(self.root, report, report)
        self.assertEqual(set(self.git("diff", "--cached", "--name-only").splitlines()), self.history[0][1])
        runtime.Release(self.root).verify(self.lock)
        self.git("commit", "-qm", "retire")
        after = retire.plan(self.root, [self.latest], self.now)
        self.assertFalse(after["remove"])
        with self.assertRaises(ValueError):
            retire.stage(self.root, report, after)

    def test_untracked_work_and_other_public_references_protected(self):
        self.write("study.html", ('<a href="./'+next(iter(self.history[0][1]))+'">link</a>').encode())
        with self.assertRaises(ValueError):
            retire.plan(self.root, [], self.now)
        self.git("add", ".")
        self.git("commit", "-qm", "stable link")
        plan = retire.plan(self.root, [], self.now)
        self.assertEqual(len(plan["linked"]), 1)
        self.assertNotIn(plan["linked"][0], [r["path"] for r in plan["remove"]])

    def test_changed_old_blob_stops_staging(self):
        self.write(next(iter(self.history[0][1])), b"unexpected replacement")
        self.git("add", ".")
        self.git("commit", "-qm", "bad old object")
        with self.assertRaises(ValueError):
            retire.plan(self.root, [], self.now)


if __name__ == "__main__":
    unittest.main()
