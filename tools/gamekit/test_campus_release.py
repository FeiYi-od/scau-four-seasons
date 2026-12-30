# SPDX-License-Identifier: MIT
"""A successful file hash check does not imply that the selected map is current."""
from pathlib import Path
from types import SimpleNamespace
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from campus_release import compare, check_departures, check_restores


class CampusSelection(unittest.TestCase):
    def setUp(self):
        self.sites = [dict(status="installed", owner="bridge", anchors=["gantry"],
                           name="桥东", asset="ramp", glbSHA256="mesh")]
        self.flights = [dict(box=[0, 0, 16, 16], file="sector.gz", sha256="tile")]
        self.overview = dict(sha256="aerial")
        keys = ("navigation", "contact", "finishes", "cover")
        self.atlas = {k: dict(path=k, sha256=k) for k in keys}
        self.atlas["layers"] = [dict(path=k, sha256=k) for k in ("span", "road")]
        self.surface = dict({k: k for k in keys}, layers=["span", "road"])
        self.campus = dict(surface=self.surface, overflight="aerial", paths={"ramp": "mesh"},
                           sectors=[dict(box=[0, 0, 16, 16], path="tile")])
        self.game = SimpleNamespace(
            world=dict(models=dict(ramp=dict(sha256="mesh")), atlas=self.atlas,
                       entities=[dict(id="bridge", view=dict(asset="ramp")),
                                 dict(id="gantry", anchor=dict(travel=True))]),
            manifest=dict(maps=dict(campus=self.campus)),
            hashes={k: k for k in (*keys, "mesh", "old-mesh", "span", "road", "aerial", "tile")})

    def check(self):
        return compare(self.game, self.sites, self.atlas, self.flights, self.overview)

    def test_site_alignment_survives_later_releases(self):
        a, b, c, d = (v * 64 for v in "abcd")
        history = [{"from": [a], "to": d, "reliefHistory": {"revision": {"alignment": {"from": b}}}}]
        previous = dict(compatibility=c, upgrades=[{"from": [a]}], siteUpgrades=[{"from": [b]}])
        world = dict(compatibility=d, upgrades=[{"from": [a]}], siteUpgrades=[{"from": [b, c]}])
        self.assertEqual(check_restores(world, history, previous), 3)
        for keys in ([c], [b], [a, b, c], [b, c, c], [b, c, d], [b, c, "wrong"], []):
            with self.assertRaises(ValueError):
                check_restores(dict(world, siteUpgrades=[{"from": keys}]), history, previous)
        for malformed in (None, [{}], [{"from": None}], [{"from": b}]):
            with self.assertRaises(ValueError):
                check_restores(dict(world, siteUpgrades=malformed), history)
        with self.assertRaises(ValueError):
            check_restores(world, [{"from": [a], "to": d}], previous)
        with self.assertRaises(ValueError):
            check_restores(dict(world, upgrades=[]), history, previous)

    def test_save_sources_include_every_generation_and_the_previous_release(self):
        history = [{"from": ["a"], "to": "b"}, {"from": ["b"], "to": "c"}]
        world = dict(compatibility="c", upgrades=[{"from": ["a", "b"]}])
        previous = dict(compatibility="b", upgrades=[{"from": ["a"]}])
        self.assertEqual(check_restores(world, history, previous), 2)
        for altered in ([], [{"from": ["b"]}], [{"from": ["b", "a", "b"]}]):
            with self.assertRaisesRegex(ValueError, "迁移路径"):
                check_restores(dict(world, upgrades=altered), history, previous)
        with self.assertRaisesRegex(ValueError, "迁移目标"):
            check_restores(dict(world, compatibility="changed"), history)
        with self.assertRaisesRegex(ValueError, "上一版"):
            check_restores(world, history, dict(previous, compatibility="other"))

    def test_active_only(self):
        self.sites.append(dict(status="pending"))
        self.assertEqual(self.check(), (1, 2, 1))

    def test_directory_follows_the_active_map_and_its_default_entrance(self):
        world = self.game.world
        site = dict(area="east", name="桥东", main="gantry", points=[dict(id="gantry", label="龙门架")])
        atlas = dict(menu=[site])
        world["entities"].append(dict(id="other", anchor=dict(travel=True)))
        self.assertEqual(check_departures(world, atlas, atlas), 1)
        with self.assertRaisesRegex(ValueError, "目录不一致.*gantry"):
            check_departures(world, atlas, dict(menu=[]))
        with self.assertRaisesRegex(ValueError, "目录不一致.*gantry"):
            check_departures(world, atlas, dict(menu=[dict(site, main="other")]))
        misplaced = dict(menu=[dict(site, main="other")])
        with self.assertRaisesRegex(ValueError, "默认入口"):
            check_departures(world, misplaced, misplaced)
        world["entities"][1]["anchor"]["travel"] = False
        with self.assertRaisesRegex(ValueError, "无法传送.*gantry"):
            check_departures(world, atlas, atlas)
        with self.assertRaisesRegex(ValueError, "出发点 gantry"):
            self.check()

    def test_a_retained_model_cannot_stand_in_for_the_selected_model(self):
        self.campus["paths"]["ramp"] = "old-mesh"
        with self.assertRaisesRegex(ValueError, "桥东.*加载路径"):
            self.check()

    def test_omitted_stop_and_owner(self):
        self.game.world["entities"] = []
        with self.assertRaisesRegex(ValueError, "出发点 gantry") as failure:
            self.check()
        self.assertIn("实体 bridge", str(failure.exception))

    def test_ground_layers_are_ordered(self):
        self.surface["layers"].reverse()
        with self.assertRaisesRegex(ValueError, "road"):
            self.check()

    def test_replaced_aerial_tile(self):
        self.campus["sectors"][0]["box"][2] = 18
        with self.assertRaisesRegex(ValueError, "分区范围"):
            self.check()


if __name__ == "__main__":
    unittest.main()
