# SPDX-License-Identifier: MIT
"""Run from the repository root: python3 -B tools/gamekit/test_packs.py"""

from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

if __package__:
    from .packs import compose, preview_index
else:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from packs import compose, preview_index


ROOT = Path(__file__).resolve().parents[2]
EXAMPLE = "game/examples/plaza-rest.json"
BENCH = "plaza.rest.bench"


def playground():
    """A small synthetic map on the same ground level as the example."""
    entities = [
        {"id": "arena.floor", "name": "试验地面", "p": [99, 0, 469],
         "body": {"mode": "fixed", "shape": "box", "size": [30, .2, 30]}},
        {"id": "arena.point.plaza", "name": "试验起点", "p": [97, .1, 467],
         "anchor": {"target": [97, 1, 472], "travel": True}},
    ]
    index = {e["id"]: {"pack": "arena", "file": "base.json", "pointer": f"/entities/{i}"}
             for i, e in enumerate(entities)}
    return {"schema": 1, "id": "campus", "version": "1" * 64, "compatibility": "2" * 64,
            "upgrades": [{"from": ["3" * 64]}], "packs": ["arena"], "entities": entities,
            "apps": [], "actions": [], "rules": [], "index": index, "refs": {}}


def walk():
    """This pack sorts before the pack it uses. It can be registered first."""
    return {
        "schema": 1, "map": "campus", "id": "garden", "title": "散步", "requires": ["plaza.rest"],
        "entities": [
            {"id": "garden.gate", "name": "入口", "p": [10, 1, 2], "zone": {"size": [4, 2, 4]}},
            {"id": "garden.view", "name": "观景点", "p": [12, 0, 2], "anchor": {"target": [0, 2, 1]}},
        ],
        "actions": [{"id": "garden.walk", "title": "走走", "description": "先入园，后休息", "icon": "flag",
                     "steps": [
                         {"label": "入园", "guide": "garden.view",
                          "on": {"type": "zone.entered", "subject": "player", "target": "garden.gate"}},
                         {"label": "休息", "guide": BENCH,
                          "on": {"type": "seat.occupied", "where": {"host": BENCH}}},
                     ]}],
        "rules": [{"id": "garden.finish", "on": {"type": "activity.completed", "subject": "garden.walk"},
                   "do": [{"op": "notice", "text": "散步完成"}]}],
    }


class GamePacks(unittest.TestCase):
    def setUp(self):
        self.base = playground()
        self.pack = json.loads((ROOT / EXAMPLE).read_text(encoding="utf-8"))
        self.sources = {EXAMPLE: self.pack}

    def changed(self, path, value):
        package = deepcopy(self.pack)
        node = package
        keys = [int(k) if k.isnumeric() else k for k in path.split("/")]
        for key in keys[:-1]:
            node = node[key]
        node[keys[-1]] = value
        return {EXAMPLE: package}

    def rejects(self, cases):
        for path, value in cases:
            with self.subTest(path=path, value=value), self.assertRaises(ValueError):
                compose(self.base, self.changed(path, value))

    def test_example_copy_lifecycle_and_sources(self):
        base, packs = deepcopy(self.base), deepcopy(self.sources)
        self.assertIs(compose(self.base, {}), self.base)
        result = compose(self.base, self.sources)
        self.assertEqual(result["packs"], ["arena", "plaza.rest"])
        self.assertEqual(result["index"][BENCH + ".middle"], {
            "file": EXAMPLE, "pack": "plaza.rest", "pointer": "/entities/0/seat/slots/1"})
        self.assertEqual(result["index"]["plaza.rest.guide.pin"]["pointer"], "/apps/0/entries/1")
        self.assertEqual(result["refs"][BENCH], ["plaza.rest.guide.pin", "plaza.rest.pause", "plaza.rest.arrival"])
        self.assertEqual(result["refs"]["arena.point.plaza"], ["plaza.rest.guide.home"])
        self.assertEqual(len(result["index"]) - len(base["index"]), 10)
        self.assertEqual(result["apps"][0]["entries"][0]["cmd"]["id"], result["actions"][0]["id"])
        bench = result["entities"][-1]
        self.assertAlmostEqual(bench["p"][1] - bench["body"]["size"][1] / 2, .1)
        self.assertEqual(bench["view"]["kind"], "bench")
        self.assertEqual(result["rules"][0]["on"]["where"]["host"], bench["id"])
        self.assertIn("custom.plaza.rest.checked", [op.get("type") for op in result["rules"][0]["do"]])
        result["entities"][0]["p"][0] = 50
        bench["seat"]["slots"][0]["at"][0] = 0
        self.assertEqual(base, self.base)
        self.assertEqual(packs, self.sources)

    def test_small_index_and_full_map_agree(self):
        index = preview_index(self.base)
        self.assertNotIn("entities", index)
        full = compose(self.base, self.sources)
        small = compose(json.loads(json.dumps(index)), self.sources)
        for key in ("version", "compatibility", "packs", "refs"):
            self.assertEqual(full[key], small[key])
        self.assertNotEqual(full["version"], self.base["version"])
        self.assertNotEqual(full["compatibility"], self.base["compatibility"])
        self.assertNotIn("upgrades", full)
        bad = self.changed("entities/0/p/1", .36)
        for base in (self.base, index):
            with self.assertRaisesRegex(ValueError, "固定平面"):
                compose(base, bad)

    def test_bundled_index_knows_the_floor_and_existing_travel_point(self):
        base = json.loads((ROOT / "game/base.json").read_text(encoding="utf-8"))
        out = compose(base, self.sources)
        self.assertEqual(out["refs"]["arena.point.plaza"], ["plaza.rest.guide.home"])
        self.assertEqual(out["index"][BENCH]["pointer"], "/entities/0")
        with self.assertRaises(ValueError):
            compose(base, self.changed("entities/0/p/1", 10))

    def test_malformed_world_and_forged_index(self):
        invalid = preview_index(self.base)
        invalid["gamekit"]["format"] = True
        with self.assertRaises(ValueError):
            compose(invalid, self.sources)
        for key, value in (("index", {}), ("refs", {"arena.point.plaza": {}}),
                           ("apps", {}), ("schema", "1")):
            with self.subTest(key=key), self.assertRaises(ValueError):
                compose({**self.base, key: value}, self.sources)

    def test_dependency_order_forward_links_and_save_isolation(self):
        sources = {**self.sources, "garden.json": walk()}
        result = compose(self.base, sources)
        self.assertEqual(result, compose(self.base, dict(reversed(list(sources.items())))))
        self.assertIn("garden.walk", result["refs"][BENCH])
        self.assertEqual(result["refs"]["garden.walk"], ["garden.finish"])
        sources["garden.json"]["title"] = "换个名字"
        renamed = compose(self.base, sources)
        moved = compose(self.base, {"new.json": self.pack, "garden.json": walk()})
        for key in ("version", "compatibility"):
            self.assertNotEqual(result[key], renamed[key])
            self.assertNotEqual(renamed[key], moved[key])

    def test_requires_explicit_acyclic_dependencies(self):
        self.rejects([("requires", ["no.such.pack"]), ("requires", ["plaza.rest"]),
                      ("requires", []), ("requires", ["arena", "arena"])])
        self.sources["garden.json"] = walk()
        self.pack["requires"].append("garden")
        with self.assertRaisesRegex(ValueError, "形成环"):
            compose(self.base, self.sources)
        self.pack["requires"].pop()
        self.sources["garden.json"]["requires"].clear()
        with self.assertRaisesRegex(ValueError, "requires"):
            compose(self.base, self.sources)

    def test_collisions_include_slots_entries_and_base(self):
        self.rejects([("id", "arena"), ("id", "player"), ("id", "navigation.pin"),
                      ("id", "arena.point.plaza"), ("entities/0/id", "other.bench"),
                      ("entities/0/seat/slots/1/id", "east"), ("apps/0/entries/0/id", "pin"),
                      ("rules/0/id", "plaza.rest.guide.start"), ("actions/0/id", BENCH + ".east"),
                      ("apps/0/id", "plaza.rest." + "a" * 88), ("actions/0/id", "plaza.rest.__proto__")])
        with self.assertRaises(ValueError):
            compose(self.base, {EXAMPLE: self.pack, "another.json": self.pack})
        with self.assertRaises(ValueError):
            compose(compose(self.base, self.sources), self.sources)

    def test_capabilities_are_checked_even_for_valid_ids(self):
        self.rejects([("apps/0/entries/2/cmd/id", BENCH), ("apps/0/entries/0/cmd/id", BENCH + ".east"),
                      ("apps/0/entries/1/cmd/id", "plaza.rest.pause"), ("apps/0/zone", BENCH),
                      ("actions/0/steps/0/guide", "plaza.rest.missing"),
                      ("rules/0/on/where/host", "arena.point.plaza"),
                      ("rules/0/on", {"type": "activity.completed", "subject": BENCH})])

    def test_geometry_numbers_and_seat_fit(self):
        self.rejects([("schema", True), ("map", "other"), ("entities/0/p", [0, 0]),
                      ("entities/0/p/0", float("nan")), ("entities/0/p/1", False),
                      ("entities/0/yaw", float("inf")), ("entities/0/body/friction", 10 ** 500),
                      ("entities/0/body/mode", "dynamic"), ("entities/0/body/shape", "ball"),
                      ("entities/0/body/size/1", -.4), ("entities/0/seat/slots/0/at/1", .21),
                      ("entities/0/seat/slots/0/at/0", -.99), ("entities/0/seat/slots/0/depth", .2),
                      ("entities/0/seat/slots/0/height", .38), ("entities/0/seat/slots/0/at/0", -.1),
                      ("entities/0/p", [97, .34, 454.5]), ("entities/0/p", [300, .34, 472])])

    def test_rotated_support_and_intersecting_benches(self):
        self.base["entities"][0]["yaw"] = .6
        other = deepcopy(self.pack["entities"][0])
        other.update(id="plaza.rest.second", yaw=1.5, p=[97.7, .34, 472.2])
        self.pack["entities"].append(other)
        with self.assertRaisesRegex(ValueError, "重叠"):
            compose(self.base, self.sources)
        other["p"][0] += 3
        compose(self.base, self.sources)

    def test_no_script_url_html_or_external_writes(self):
        self.rejects([("title", "<img src=x onerror=run()>"), ("entities/0/name", "https://bad.example"),
                      ("apps/0/icon", "data:image"), ("apps/0/entries/0/cmd/type", "javascript"),
                      ("apps/0/entries/0/url", "https://bad.example"), ("rules/0/do/1/type", "custom.outside"),
                      ("rules/0/do/0/key", "other.count"), ("rules/0/do/0/op", "gate"),
                      ("rules/0/do/2/text", "&#60;script&#62;"), ("rules/0/on/type", "custom.plaza.rest.checked"),
                      ("entities/0/view/color", "#ccc;url(x)"), ("entities/0/view/script", {}),
                      ("apps/0/entries/0/id", "prototype"), ("apps/0/id", "plaza.rest.constructor"),
                      ("models", {}), ("spawn", "arena.floor"), ("actions", [None]), ("rules", [{}])])

    def test_source_paths_and_counts(self):
        for path in ("../a.json", "game/./a.json", "/a.json", "a//b.json", "a\\b.json",
                     "ftp://host/file.json", "C:/a.json", "game/中#a.json", "a.js", "BASE.JSON", 1):
            with self.subTest(path=path), self.assertRaises(ValueError):
                compose(self.base, {path: self.pack})
        for bad in ([], {"ok.json": None}, {f"x{i}.json": {} for i in range(33)}):
            with self.assertRaises(ValueError):
                compose(self.base, bad)


if __name__ == "__main__":
    unittest.main()
