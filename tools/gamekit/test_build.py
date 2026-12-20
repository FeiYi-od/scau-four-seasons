# SPDX-License-Identifier: MIT
"""Offline checks for the authoring boundary. Never contact GitHub or publish."""
import os
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build
import packs
from runtime import ROOT, regular, sha


class Preview(unittest.TestCase):
    def test_one_huashan_layer_per_site(self):
        legacy = {"packs": ["arena", "campus.world"]}
        native = {"packs": legacy["packs"] + ["campus.hsroads"]}
        self.assertTrue(build.road_overlay(legacy, False))
        self.assertFalse(build.road_overlay(legacy, True))
        self.assertFalse(build.road_overlay(native, False))
        self.assertFalse(build.road_overlay(native, True))

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.folder = self.root / "game/packs"
        self.folder.mkdir(parents=True)
        for name in ("base.json", "runtime.lock.json", "examples/plaza-rest.json",
                     "examples/wrist-left.json", "examples/air-duet.json", "examples/carry-home.json",
                     "examples/courier.json", "examples/observer.json"):
            dest = self.root / "game" / name
            dest.parent.mkdir(exist_ok=True)
            shutil.copyfile(ROOT / "game" / name, dest)

    def test_split_indexes(self):
        lock, base, empty = build.inputs(self.root)
        self.assertIs(packs.compose(base, empty), base)
        _, _, demo = build.inputs(self.root, True)
        result = packs.compose(base, demo)
        self.assertEqual(result["index"]["plaza.rest.bench"]["file"], build.EXAMPLE)
        self.assertNotEqual(result["version"], lock["world"])
        self.assertNotIn("plaza.rest", base["packs"])

    def test_opt_in_duet(self):
        _, base, dual = build.inputs(self.root, duet=True)
        self.assertEqual(set(dual), set(build.DUET))
        _, _, both = build.inputs(self.root, example=True, duet=True)
        self.assertEqual(set(both), {build.EXAMPLE, *build.DUET})
        model = packs.compose(base, both)
        self.assertIn("air.duet.pair", model["index"])
        self.assertIn("plaza.rest.bench", model["index"])
        self.assertNotIn("air.duet", base["packs"])
        _, _, all_examples = build.inputs(self.root, example=True, duet=True, errand=True)
        self.assertEqual(set(all_examples), {build.EXAMPLE, *build.DUET, build.ERRAND})
        game = packs.compose(base, all_examples)
        self.assertEqual(len(game["apps"]), 3)
        self.assertIn("errand.home", game["index"])

    def test_props_are_optional_and_all_six_packs_link(self):
        _, base, props = build.inputs(self.root, props=True)
        self.assertEqual(tuple(props), build.PROPS)
        model = packs.compose(base, props)
        self.assertEqual(model["index"]["courier.lime"]["file"], build.PROPS[0])
        self.assertEqual(model["index"]["observer.toss"]["file"], build.PROPS[1])
        _, _, sources = build.inputs(self.root, example=True, duet=True, errand=True, props=True)
        self.assertEqual(set(sources), {build.EXAMPLE, *build.DUET, build.ERRAND, *build.PROPS})
        game = packs.compose(base, sources)
        self.assertEqual(len(game["apps"]), 4)
        self.assertEqual(len(game["entities"]), 3)
        self.assertEqual({a["id"] for a in game["actions"]},
                         {"plaza.rest.pause", "air.duet.first", "air.duet.pair", "errand.home", "observer.toss"})
        self.assertEqual(game["refs"]["courier.lime"], model["refs"]["courier.lime"])
        self.assertEqual(game["refs"]["sport.entryball"], ["errand.club.ball", "errand.home"])
        self.assertIn("observer.store", game["refs"]["fleet.blue"])
        self.assertIn("errand.home", game["refs"]["fleet.blue"])
        self.assertEqual(game, packs.compose(base, dict(reversed(list(sources.items())))))
        self.assertNotEqual(game["compatibility"], model["compatibility"])
        self.assertNotIn("courier.lime", base["gamekit"]["radii"])

    def test_props_cannot_bypass_source_limit_or_load_twice(self):
        shutil.copyfile(self.root / build.PROPS[0], self.folder / "local.json")
        _, base, solo = build.inputs(self.root)
        self.assertEqual(packs.compose(base, solo)["index"]["courier.parcel"]["file"], "game/packs/local.json")
        _, _, duplicate = build.inputs(self.root, props=True)
        with self.assertRaisesRegex(ValueError, "重复"):
            packs.compose(base, duplicate)
        for i in range(30):
            (self.folder / f"sample-{i}.json").write_text("{}", encoding="utf-8")
        _, _, many = build.inputs(self.root, props=True)
        with self.assertRaisesRegex(ValueError, "32"):
            packs.compose(base, many)

    def test_independent_author_and_source_pointer(self):
        example = (self.root / build.EXAMPLE).read_text(encoding="utf-8")
        (self.folder / "demo").mkdir()
        (self.folder / "demo/my.json").write_text(example.replace("plaza.rest", "demo.my"), encoding="utf-8")
        _, base, local = build.inputs(self.root)
        edit = packs.compose(base, local)
        self.assertEqual(edit["index"]["demo.my.bench"]["file"], "game/packs/demo/my.json")
        self.assertNotIn("plaza.rest", edit["packs"])

    def test_reject_changed_index(self):
        path = self.root / "game/base.json"
        path.write_bytes(path.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "不匹配"):
            build.inputs(self.root)

    def test_reject_ambiguous_input(self):
        for text in ('{"a":1,"a":2}', '{"b":NaN}', '{"c":-1e500}', '[1]', '// note', 'x' * 262145):
            with self.subTest(text=text[:16]):
                (self.folder / "new.json").write_text(text, encoding="utf-8")
                with self.assertRaises(ValueError):
                    build.inputs(self.root)

    def test_reject_executable_file(self):
        (self.folder / "addon.js").touch()
        with self.assertRaises(ValueError):
            build.inputs(self.root)

    @unittest.skipIf(os.name == "nt", "symlink privileges vary on Windows")
    def test_reject_link(self):
        (self.folder / "example.json").symlink_to(self.root / build.EXAMPLE)
        with self.assertRaises(ValueError):
            build.inputs(self.root)

    def test_protect_paths(self):
        for name in ("../outside", "game//base.json", "game/../game/base.json", ".git/config", "/tmp/secret"):
            with self.assertRaises(ValueError):
                regular(self.root, name)
        with self.assertRaisesRegex(ValueError, "覆盖"):
            build.build(self.root, self.root / "in", {}, {}, {})

    def test_untrusted_extra_index(self):
        path = self.root / "game/base.json"
        data = json.loads(path.read_bytes())
        data["version"] = "0000"
        path.write_bytes(json.dumps(data).encode())
        lock_file = self.root / "game/runtime.lock.json"
        lock = json.loads(lock_file.read_bytes())
        lock["index"] = sha(path.read_bytes())
        lock_file.write_bytes(json.dumps(lock).encode())
        with self.assertRaisesRegex(ValueError, "索引版本"):
            build.inputs(self.root)


if __name__ == "__main__":
    unittest.main()
