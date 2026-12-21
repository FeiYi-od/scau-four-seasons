# SPDX-License-Identifier: MIT
"""Run from the repository root: python3 -B tools/gamekit/test_packs.py"""

from copy import deepcopy
import json
import math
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
WRIST = "game/examples/wrist-left.json"
DUET = "game/examples/air-duet.json"
ERRAND = "game/examples/carry-home.json"
COURIER = "game/examples/courier.json"
OBSERVER = "game/examples/observer.json"


def flight_packs():
    return {path: json.loads((ROOT / path).read_text(encoding="utf-8")) for path in (WRIST, DUET)}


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

    def test_footprints_receipts_do_not_change_checkpoints(self):
        name = "game/examples/footprints.json"
        pack = json.loads((ROOT / name).read_text(encoding="utf-8"))
        world = compose(self.base, {name: pack})
        self.assertEqual(world["milestones"], pack["milestones"])
        self.assertEqual(world["index"]["treetop.relay"],
                         {"pack": "treetop", "file": name, "pointer": "/milestones/0"})
        self.assertNotEqual(world["version"], self.base["version"])
        self.assertEqual(world["compatibility"], self.base["compatibility"])
        self.assertEqual(world["upgrades"], self.base["upgrades"])
        self.assertNotIn("milestones", self.base)
        before = compose(self.base, self.sources)
        with_album = compose(self.base, {name: pack, **self.sources})
        self.assertEqual(with_album["compatibility"], before["compatibility"])
        self.assertNotEqual(with_album["version"], before["version"])
        # A milestone is reserved. It cannot become a seat or an action
        # just because this build only has the short map index.
        duplicate = deepcopy(self.pack)
        duplicate["milestones"] = [{**pack["milestones"][0], "id": BENCH}]
        with self.assertRaises(ValueError):
            compose(self.base, {EXAMPLE: duplicate})

    def test_footprints_link_through_declared_packs(self):
        name = "game/packs/oak.json"
        entry = {"id": "oak.rest", "title": "借坐一会", "group": "树荫", "hint": "坐到长椅上。",
                 "guide": "arena.point.plaza", "on": {"type": "seat.occupied", "where": {"host": BENCH}}}
        visitor = {"schema": 1, "id": "oak", "title": "树荫", "map": "campus", "entities": [],
                   "requires": ["arena", "plaza.rest"], "milestones": [entry]}
        joined = {name: visitor, **self.sources}
        world = compose(self.base, joined)
        self.assertIn("oak.rest", world["refs"][BENCH])
        self.assertIn("oak.rest", world["refs"]["arena.point.plaza"])
        updated = deepcopy(self.pack)
        updated["milestones"] = [{**entry, "id": "plaza.rest.badge"}]
        self.assertEqual(compose(self.base, {EXAMPLE: updated})["compatibility"],
                         compose(self.base, self.sources)["compatibility"])
        visitor["requires"] = ["plaza.rest"]
        with self.assertRaises(ValueError):
            compose(self.base, joined)

    def test_footprints_refuse_impossible_events_rich_text_executable_rules_and_badges(self):
        filename = "game/examples/footprints.json"
        pack = json.loads((ROOT / filename).read_text(encoding="utf-8"))
        one = pack["milestones"][0]
        for key, value in (("title", "字" * 25), ("group", "长" * 13), ("secret", "<script>"),
                           ("goal", 0), ("goal", 10001), ("goal", True), ("goal", 1.5),
                           ("icon", "unknown"), ("art", "https://bad"), ("rarity", "platinum"),
                           ("do", []), ("proof", "basket"), ("id", "stranger.badge"),
                           ("on", {"type": "footprints.invented", "subject": "player"}),
                           ("on", {"type": "flight.landed", "where": {"speed": 2}}),
                           ("guide", "missing.point")):
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                compose(self.base, {filename: {**pack, "milestones": [{**one, key: value}]}})
        with self.assertRaises(ValueError):
            compose(self.base, {filename: {**pack, "milestones": [{**one, "id": f"treetop.p{i}"}
                                                                  for i in range(33)]}})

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

    def test_zone_events_preserve_item_and_vehicle_ownership(self):
        courier = json.loads((ROOT / COURIER).read_text(encoding="utf-8"))
        example = walk()
        example["requires"].append("courier")
        sources = {**self.sources, COURIER: courier, "game/packs/garden.json": example}
        for typ in ("zone.entered", "zone.exited", "zone.settled"):
            for subject in ("courier.lime", "courier.parcel"):
                with self.subTest(typ=typ, subject=subject):
                    event = {"type": typ, "subject": subject, "target": "garden.gate"}
                    example["actions"][0]["steps"][0]["on"] = event
                    example["rules"][0]["on"] = deepcopy(event)
                    result = compose(self.base, sources)
                    self.assertEqual(compose(preview_index(self.base), sources)["version"], result["version"])
                    action = next(a for a in result["actions"] if a["id"] == "garden.walk")
                    self.assertEqual(action["steps"][0]["on"], event)
        example["requires"].remove("courier")
        with self.assertRaises(ValueError):
            compose(self.base, sources)
        example["requires"].append("courier")
        for typ, subject, target in (("zone.entered", BENCH, "garden.gate"),
                                     ("zone.exited", "courier.unknown", "garden.gate"),
                                     ("zone.settled", "player", "garden.gate"),
                                     ("zone.entered", "courier.lime", "garden.view")):
            example["rules"][0]["on"] = {"type": typ, "subject": subject, "target": target}
            with self.subTest(typ=typ, subject=subject, target=target), self.assertRaises(ValueError):
                compose(self.base, sources)

        campus = deepcopy(self.base)
        campus["packs"].append("fleet")
        campus["entities"].append({"id": "fleet.blue", "name": "小车", "p": [103, .6, 466],
                                   "ride": {"basket": {"rim": [.3, .29]}}})
        campus["index"]["fleet.blue"] = {"pack": "fleet", "file": "fleet.json", "pointer": "/entities/0"}
        example["requires"].append("fleet")
        rule = example["rules"][0]
        for typ in ("zone.entered", "zone.exited"):
            rule["on"] = {"type": typ, "subject": "fleet.blue", "target": "garden.gate"}
            compose(campus, sources)
        rule["on"]["type"] = "zone.settled"
        with self.assertRaises(ValueError):
            compose(campus, sources)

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

    def test_flight_pair_forward_source_and_optional_install(self):
        pair = flight_packs()
        pristine = deepcopy(pair)
        out = compose(self.base, pair)
        self.assertEqual(out, compose(self.base, dict(reversed(list(pair.items())))))
        self.assertEqual(out["packs"], ["arena", "air.duet", "wrist.left"])
        self.assertEqual(out["index"]["wrist.left.catch"],
                         {"file": WRIST, "pack": "wrist.left", "pointer": "/rules/0"})
        self.assertEqual(out["refs"]["wrist.left.catch"], ["air.duet.first", "air.duet.pair"])
        self.assertEqual(out["refs"]["air.duet.pair"], ["air.duet.phone.pair", "air.duet.finish"])
        self.assertEqual(out["actions"][1]["steps"][1]["on"],
                         {"type": "flight.landed", "subject": "player", "where": {"paired": True}})
        self.assertEqual(out["rules"][2]["on"]["where"], {"hand": "left"})
        self.assertEqual(out["refs"]["air.duet.log"], ["air.duet.pair"])
        self.assertEqual(out["refs"], compose(preview_index(self.base), pair)["refs"])
        self.assertEqual(pair, pristine)
        base = json.loads((ROOT / "game/base.json").read_text(encoding="utf-8"))
        self.assertNotIn("apps", compose(base, {WRIST: pair[WRIST]}))
        self.assertEqual(len(compose(base, {**self.sources, **pair})["apps"]), 2)

    def test_real_vehicle_and_object_dependencies_in_order(self):
        base = json.loads((ROOT / "game/base.json").read_text(encoding="utf-8"))
        demo = json.loads((ROOT / ERRAND).read_text(encoding="utf-8"))
        out = compose(base, {ERRAND: demo})
        self.assertIn("errand.home", out["refs"]["fleet.blue"])
        self.assertIn("errand.home", out["refs"]["sport.entryball"])
        self.assertEqual(out["refs"]["errand.finish"], ["errand.home"])
        broken = deepcopy(demo)
        broken["requires"].remove("fleet")
        with self.assertRaisesRegex(ValueError, "requires.*fleet"):
            compose(base, {ERRAND: broken})
        for i, patch in [
            (0, {"holding": "fleet.blue"}), (1, {"inBasket": {"vehicle": "fleet.blue"}}),
            (2, {"riding": 1}), (2, {"holding": "sport.entryball"}), (3, {"inside": "fleet.blue"}),
            (3, {"inBasket": {"vehicle": "sport.entryball", "item": "fleet.blue"}}),
            (4, {"on": {"type": "basket.left", "subject": "player", "target": "sport.entryball"}}),
            (4, {"on": {"type": "grip.taken", "subject": "player", "target": "fleet.blue"}}),
        ]:
            bad = deepcopy(demo)
            bad["actions"][0]["steps"][i].update(patch)
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "carry-home.json#/actions/0/steps/"):
                compose(base, {ERRAND: bad})
        # This checks the linker, not the shipped support grid. Production
        # only accepts an index built from the exact locked game files.
        tiny = deepcopy(base)
        tiny["gamekit"]["rims"]["fleet.blue"] = [.04, .042]
        with self.assertRaisesRegex(ValueError, "尺寸不匹配"):
            compose(tiny, {ERRAND: demo})

    def test_metrics_are_typed_and_link_to_one_named_writer(self):
        for override in ({"field": "paired"}, {"field": "distance.z"}, {"field": "height"},
                         {"field": "hand"}, {"key": "wrist.left.value"}, {"keep": "largest"},
                         {"extra": True}, {"key": "air.duet.pairs"}):
            pair = flight_packs()
            pair[DUET]["rules"][1]["do"][0].update(override)
            with self.subTest(bad=override), self.assertRaisesRegex(ValueError, "air-duet.json#/rules/1/do/0"):
                compose(self.base, pair)
        for override in ({"unit": "s"}, {"label": "a" * 15}, {"key": "air.duet.ghost"},
                         {"label": "<div>"}, {"unit": "m/s"}, {"key": "air.duet.pairs"}):
            pair = flight_packs()
            pair[DUET]["actions"][1]["result"].update(override)
            with self.subTest(bad=override), self.assertRaisesRegex(ValueError, "air-duet.json#/actions/1/result"):
                compose(self.base, pair)

    def test_metrics_can_be_read_only_from_direct_dependencies(self):
        pair = flight_packs()
        pair[DUET]["actions"][1]["result"]["key"] = "wrist.left.height"
        writer = pair[DUET]["rules"].pop()
        writer["do"][0]["key"] = "wrist.left.height"
        writer["id"] = "wrist.left.jump"
        pair[WRIST]["rules"].append(writer)
        self.assertEqual(compose(self.base, pair)["refs"]["wrist.left.jump"], ["air.duet.pair"])
        # Remove the other reasons to depend on wrist.left to isolate this link.
        pair[DUET]["requires"] = []
        for activity in pair[DUET]["actions"]:
            activity["steps"] = activity["steps"][-1:]
        with self.assertRaisesRegex(ValueError, "requires.*wrist.left"):
            compose(self.base, pair)

    def test_signal_subscription_by_rule_and_step(self):
        # A rule can consume another author's signal and publish its own.
        garden = walk()
        garden["rules"][0].update(
            on={"type": "custom.plaza.rest.checked", "subject": "player"},
            do=[{"op": "signal", "type": "custom.garden.visit", "subject": "player"}])
        pair = flight_packs()
        pair[DUET]["requires"].append("garden")
        pair[DUET]["actions"][0]["steps"][0]["on"] = {
            "type": "custom.garden.visit", "subject": "player", "where": {"rule": "garden.finish"}}
        out = compose(self.base, {**self.sources, "garden.json": garden, **pair})
        self.assertEqual(out["refs"]["plaza.rest.arrival"], ["garden.finish"])
        self.assertEqual(out["refs"]["garden.finish"], ["air.duet.first"])
        # garden requires plaza.rest. That cannot replace a direct declaration.
        pair[DUET]["actions"][0]["steps"][0]["on"] = garden["rules"][0]["on"]
        with self.assertRaisesRegex(ValueError, "steps/0.*requires.*plaza.rest"):
            compose(self.base, {**self.sources, "garden.json": garden, **pair})

    def test_signals_need_the_actual_writer_and_a_direct_dependency(self):
        pair = flight_packs()
        with self.assertRaisesRegex(ValueError, "依赖包.*wrist.left"):
            compose(self.base, {DUET: pair[DUET]})
        pair[DUET]["requires"] = []
        with self.assertRaisesRegex(ValueError, "requires.*wrist.left"):
            compose(self.base, pair)
        pair = flight_packs()
        pair[WRIST]["rules"][0]["do"] = [{"op": "notice", "text": "左手挂稳"}]
        with self.assertRaisesRegex(ValueError, "没有内容包发布.*ready"):
            compose(self.base, pair)
        event = {"type": "custom.wrist.left.ready", "subject": "player"}
        for bad in ({"type": "custom.wrist.left.typo"}, {"subject": "arena.floor"},
                    {"target": "player"}, {"where": {"hand": "left"}},
                    {"where": {"rule": "air.duet.finish"}}, {"where": {"rule": "wrist.left.missing"}}):
            pair = flight_packs()
            pair[DUET]["rules"][0]["on"] = {**event, **bad}
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "air-duet.json#/rules/0/on"):
                compose(self.base, pair)
        pair = flight_packs()
        pair[WRIST]["rules"][0]["on"] = event
        with self.assertRaisesRegex(ValueError, "其他依赖包"):
            compose(self.base, pair)

    def test_cannot_impersonate_a_writer_or_reuse_a_signal(self):
        pair = flight_packs()
        effect = pair[WRIST]["rules"][0]["do"][0]
        self.rejects([("rules/0/do/1", effect), ("rules/0/do/1/target", "player"),
                      ("rules/0/do/1/subject", "arena.floor")])
        parent = {"schema": 1, "map": "campus", "id": "wrist", "title": "手腕", "entities": [],
                  "rules": [{"id": "wrist.mock", "on": {"type": "actor.apex", "subject": "player"},
                             "do": [{**effect, "type": "custom.wrist.left.fake"}]}]}
        with self.assertRaisesRegex(ValueError, "另一个包 wrist.left"):
            compose(self.base, {**pair, "parent.json": parent})
        pair[WRIST]["rules"][0]["do"].append(effect)
        with self.assertRaisesRegex(ValueError, "do/1.*重复"):
            compose(self.base, pair)

    def test_player_facts_use_typed_scalar_filters_in_steps_and_rules(self):
        fields = {
            "tether.fired": {"distance": {"gte": 2, "lte": 30}, "ticks": 22, "hand": "left"},
            "tether.attached": {"length": 7, "hand": "right"},
            "tether.transferred": {"speed": {"lte": 12}, "hand": "left"},
            "tether.released": {"reason": "release", "speed": 2.4, "tension": 0, "hand": "right"},
            "tether.missed": {"reason": "no-surface", "hand": "left"},
            "actor.apex": {"height": {"gte": -19}, "speed": 0},
            "actor.landed": {"surface": "grass", "speed": {"gte": 3, "lte": 3}},
            "flight.landed": {"rise": 0, "distance": {"gte": 4}, "paired": False, "seconds": 2, "relays": 1},
        }
        for kind, where in fields.items():
            event = {"type": kind, "subject": "player", "where": where}
            for path in ("actions/0/steps/0/on", "rules/0/on"):
                with self.subTest(kind=kind, path=path):
                    compose(self.base, self.changed(path, event))

    def test_player_facts_reject_wrong_fields_values_and_dynamic_targets(self):
        for kind, where in (
                ("tether.fired", {"ticks": 1.5}), ("tether.attached", {"distance": 3}),
                ("tether.transferred", {"from": "arena.floor"}), ("tether.missed", {"hand": "both"}),
                ("tether.released", {"reason": "no-surface"}), ("actor.apex", {"height": float("inf")}),
                ("actor.landed", {"surface": "mystery"}), ("actor.landed", {"speed": {"gt": 5}}),
                ("actor.apex", {"speed": True}), ("actor.apex", {"speed": {"gte": 4, "lte": 3}}),
                ("flight.landed", {"paired": 1}), ("flight.landed", {"paired": {"gte": 0}}),
                ("flight.landed", {"relays": -1}), ("flight.landed", {"rise": {}}),
                ("flight.landed", {"at": [0, 0, 0]}), ("flight.landed", {})):
            event = {"type": kind, "subject": "player", "where": where}
            self.rejects([("rules/0/on", event), ("actions/0/steps/0/on", event)])
        attached = {"type": "tether.attached", "subject": "player"}
        self.rejects([("rules/0/on", event) for event in (
            {"type": "actor.apex"}, {**attached, "subject": "arena.floor"},
            {**attached, "target": "arena.floor"}, {**attached, "origin": "physics"},
            {**attached, "type": "command.requested"}, {**attached, "where": {"hand": ["left"]}})])


class PortableProps(unittest.TestCase):
    def setUp(self):
        self.world = playground()
        self.world["packs"].append("fleet")
        self.world["entities"].append({"id": "fleet.blue", "name": "小车", "p": [103, .6, 466],
                                       "ride": {"basket": {"rim": [.3, .29]}}})
        self.world["index"]["fleet.blue"] = {"pack": "fleet", "file": "fleet.json", "pointer": "/entities/0"}
        self.sources = {path: json.loads((ROOT / path).read_text(encoding="utf-8"))
                        for path in (COURIER, OBSERVER)}
        self.items = self.sources[COURIER]["entities"]

    def test_shape_registration_actual_writer_and_independent_source(self):
        original = deepcopy(self.sources)
        preview = preview_index(self.world)
        snapshot = deepcopy(preview)
        solo = compose(self.world, {COURIER: self.sources[COURIER]})
        self.assertFalse(solo["apps"])
        self.assertEqual(solo["entities"][-2]["p"], [98.10, .22, 467.44])
        self.assertEqual([e["body"]["surface"] for e in solo["entities"][-2:]], ["rubber", "wood"])
        self.assertEqual(solo["refs"]["arena.floor"], ["courier.lime", "courier.parcel"])
        self.assertEqual(preview_index(solo)["gamekit"]["radii"]["courier.lime"], .12)
        with self.assertRaisesRegex(ValueError, "依赖包 courier"):
            compose(self.world, {OBSERVER: self.sources[OBSERVER]})
        small = compose(preview, self.sources)
        both = compose(self.world, self.sources)
        for field in ("refs", "packs", "version", "compatibility"):
            self.assertEqual(both[field], small[field])
        self.assertEqual(both["index"]["courier.parcel"],
                         {"file": COURIER, "pointer": "/entities/1", "pack": "courier"})
        self.assertEqual(both["refs"]["courier.lime"],
                         ["observer.find.ball", "observer.toss", "courier.throw", "observer.store"])
        self.assertEqual(both["refs"]["courier.throw"], ["observer.toss", "observer.count"])
        self.assertEqual(both["refs"]["observer.count"], ["observer.toss"])
        self.assertEqual(both["actions"][0]["result"]["key"], "observer.throws")
        self.assertEqual(both["rules"][1]["on"]["where"]["rule"], "courier.throw")
        self.assertEqual(both["rules"][1]["do"][0]["key"], "observer.throws")
        self.assertEqual(preview, snapshot)
        self.assertEqual(self.sources, original)

    def test_only_two_dynamic_shapes_with_matching_builtin_art(self):
        self.items[1]["view"]["kind"] = "box"
        self.items[1]["yaw"] = math.pi / 4
        self.items[0]["body"]["friction"] = .4
        for item in self.items:
            del item["body"]["surface"]
        classic = compose(self.world, self.sources)
        self.assertTrue(all("surface" not in e["body"] for e in classic["entities"][-2:]))
        for i, section, key, bad in (
            (0, "body", "surface", "stone"), (1, "body", "surface", None),
            (0, "body", "radius", True), (0, "body", "radius", .01), (0, "body", "restitution", 1.3),
            (0, "body", "mass", 0), (0, "body", "size", [.24] * 3), (0, "body", "rotation", [0, 0, 0]),
            (0, "grip", "tool", "prop"), (0, "grip", "reach", .8), (0, "", "tags", ["basketball"]),
            (0, "view", "kind", "ball"), (0, "view", "color", "url(x)"), (0, "", "yaw", 0),
            (1, "body", "mode", "fixed"), (1, "body", "mass", 50), (1, "body", "friction", float("nan")),
            (1, "body", "size", [.1, .3, .3]), (1, "body", "size", [.3, .3, .48]),
            (1, "grip", "reach", float("inf")), (1, "", "yaw", -4), (1, "body", "shape", "lathe"),
            (1, "view", "kind", "sphere"), (1, "view", "model", "https://bad.example"),
            (1, "", "anchor", {"target": [1, 1, 1]}), (1, "", "zone", {"size": [1, 1, 1]}),
        ):
            sources = deepcopy(self.sources)
            item = sources[COURIER]["entities"][i]
            (item[section] if section else item)[key] = bad
            with self.subTest(key=key, value=bad), self.assertRaisesRegex(ValueError, f"courier.json#/entities/{i}"):
                compose(self.world, sources)

    def test_full_footprint_height_owner_and_rotated_plane(self):
        index = preview_index(self.world)
        for p in ([98.10, .21, 467.44], [98.10, .26, 467.44], [84.1, .22, 468]):
            self.items[0]["p"] = p
            with self.subTest(p=p), self.assertRaisesRegex(ValueError, "固定平面"):
                compose(index, self.sources)
        self.items[0]["p"] = [98.10, .22, 467.44]
        self.sources[COURIER]["requires"] = ["fleet"]
        with self.assertRaisesRegex(ValueError, "requires"):
            compose(index, self.sources)
        self.sources[COURIER]["requires"] = ["arena"]
        self.world["entities"][0].update(p=[97, 0, 467.44], yaw=math.pi / 2)
        self.world["entities"][0]["body"]["size"] = [.98, .2, 8]
        self.items[1]["p"] = [96, .25, 467.13]
        compose(self.world, self.sources)
        self.items[1]["yaw"] = math.pi / 2
        with self.assertRaisesRegex(ValueError, "固定平面"):
            compose(self.world, self.sources)

    def test_initial_overlap_and_seat_approach_in_a_later_pack(self):
        self.sources[EXAMPLE] = json.loads((ROOT / EXAMPLE).read_text(encoding="utf-8"))
        for p in ([96, .22, 467.8], [97, .22, 472], [97, .22, 471]):
            self.items[0]["p"] = p
            with self.subTest(p=p), self.assertRaisesRegex(ValueError, "重叠"):
                compose(preview_index(self.world), self.sources)
        self.sources[EXAMPLE]["entities"][0]["yaw"] = math.pi / 2
        self.items[0]["p"] = [96, .22, 472]
        with self.assertRaisesRegex(ValueError, "plaza.rest.bench"):
            compose(self.world, self.sources)

    def test_full_build_checks_travel_spawn_and_base_bodies(self):
        self.items[0]["p"] = [97, .22, 467]
        # The compact index deliberately lacks all anchor positions and walls.
        compose(preview_index(self.world), self.sources)
        for travel in (True, False):
            self.world["entities"][1]["anchor"]["travel"] = travel
            if not travel:
                self.world["spawn"] = "arena.point.plaza"
            with self.assertRaisesRegex(ValueError, "arena.point.plaza"):
                compose(self.world, self.sources)
        self.items[0]["p"] = [98.10, .22, 467.44]
        self.world["entities"][2]["p"] = [98.2, .2, 467.44]
        for body in ({"shape": "box", "size": [.3, .4, .5]}, {"shape": "ball", "radius": .1},
                     {"shape": "lathe", "profile": [[-.2, .1], [.2, .1]]},
                     {"shape": "box", "size": [.3, .4, .5], "rotation": [1, 0, 0]}):
            self.world["entities"][2]["body"] = body
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, "底图 fleet.blue"):
                compose(self.world, self.sources)

    def test_basket_checks_custom_radius_type_and_direct_dependency(self):
        store = self.sources[OBSERVER]["rules"][2]["on"]
        store["target"] = "courier.parcel"
        with self.assertRaisesRegex(ValueError, "能力 ball"):
            compose(self.world, self.sources)
        store["target"] = "courier.lime"
        self.items[0]["body"]["radius"] = .16
        self.items[0]["p"][1] = .26
        with self.assertRaisesRegex(ValueError, "筐口尺寸"):
            compose(self.world, self.sources)
        self.sources[OBSERVER]["requires"].remove("fleet")
        with self.assertRaisesRegex(ValueError, "requires.*fleet"):
            compose(self.world, self.sources)

    def test_item_event_subjects_and_typed_scalar_filters(self):
        observer = self.sources[OBSERVER]
        for typ, where in (("grip.thrown", {"charge": {"gte": .4, "lte": 1}}),
                           ("body.impact", {"energy": 4, "normalSpeed": {"gte": 1}, "impulse": 1, "speed": 3})):
            event = {"type": typ, "subject": "courier.parcel", "where": where}
            observer["actions"][0]["steps"][1]["on"] = event
            observer["rules"][1]["on"] = event
            compose(self.world, self.sources)
        for patch in ({"subject": "player"}, {"subject": "fleet.blue"}, {"target": "arena.floor"},
                      {"where": {"charge": 1.01}}, {"where": {"charge": True}}, {"where": {"velocity": 2}},
                      {"type": "body.impact", "where": {"energy": -1}},
                      {"type": "body.impact", "where": {"normalSpeed": {"lte": 12, "gte": 20}}},
                      {"type": "body.impact", "where": {"at": [1, 1, 1]}}):
            observer["rules"][1]["on"] = {"type": "grip.thrown", "subject": "courier.lime", **patch}
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "observer.json#/rules/1/on"):
                compose(self.world, self.sources)

    def test_shared_dynamic_budget(self):
        objects = []
        self.sources["more.json"] = {"schema": 1, "id": "more", "map": "campus", "title": "更多",
                                     "requires": ["arena"], "entities": objects}
        for i in range(14):
            objects.append({**self.items[0], "id": f"more.ball{i}", "p": [90 + i, .22, 462]})
        compose(self.world, self.sources)
        objects.append({**self.items[0], "id": "more.extra", "p": [108, .22, 462]})
        with self.assertRaisesRegex(ValueError, "more.json#/entities/14.*16"):
            compose(self.world, self.sources)


if __name__ == "__main__":
    unittest.main()
