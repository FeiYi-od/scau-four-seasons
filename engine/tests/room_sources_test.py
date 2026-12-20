# SPDX-License-Identifier: MIT
"""Room-source regressions need only Python's standard library and the tracked indexes."""
import csv
import json
import math
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/inspection"))
from room_sources import CAMPUS, OUT, REVISION, safe, sha


class RoomSources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(OUT.read_bytes())
        cls.assets = cls.data["assets"]
        cls.sites = {item["id"]: item for item in cls.data["sites"]}

    def test_assets_are_local_references_without_repeated_files(self):
        data = OUT.read_text(encoding="utf-8")
        for forbidden in ("://", "/Users/", "/home/", "/tmp/", "../"):
            self.assertNotIn(forbidden, data)
        for invalid in ("/outside", "a/../../outside", "D:\\outside"):
            with self.assertRaises(ValueError):
                safe(invalid)
        self.assertEqual(len(self.sites), 13)
        self.assertEqual(len(self.assets), 57)
        paths = set()
        used = set()
        for site in self.sites.values():
            self.assertEqual(site["source"], self.assets[site["assets"][0]]["source"])
            self.assertTrue(site["gaps"])
            used.update(site["assets"] + site.get("excluded", []))
            for row in site["views"] + site["routes"]:
                if "asset" in row:
                    self.assertIn(row["asset"], site["assets"])
        self.assertEqual(used, set(self.assets))
        for asset in self.assets.values():
            path = safe(asset["source"])
            self.assertNotIn(path, paths)
            paths.add(path)
            if "metadata" in asset:
                file_table = "upstreamFiles" if asset.get("root") == "upstream" else "files"
                self.assertIn(asset["metadata"], self.data[file_table])
        for table in ("files", "upstreamFiles"):
            for path, digest in self.data[table].items():
                self.assertEqual(path, safe(path))
                self.assertRegex(digest, "^[0-9a-f]{64}$")

    def test_old_views_walks_and_lift_are_not_new_game_coordinates(self):
        viewers = [v for site in self.sites.values() for v in site["views"]]
        self.assertEqual(len(viewers), 175)
        self.assertEqual(sorted(v["frame"] for v in viewers if "frame" in v), list(range(1, 127)))
        for view in viewers:
            self.assertTrue(view["lens"] > 0)
            self.assertGreater(math.dist(view["eye"], view["at"]), .001)
        legs = [r for site in self.sites.values() for r in site["routes"] if "archivedCheck" in r]
        self.assertEqual(len(legs), 12)
        self.assertAlmostEqual(sum(r["metres"] for r in legs), 644.2584)
        self.assertTrue(all(r["archivedCheck"]["samples"] > 0 for r in legs))
        ride, = [r for r in self.sites["taishan-eastlab"]["routes"] if r["field"] == "ride"]
        self.assertEqual(ride["markers"]["1097"], "四楼平层")
        self.assertIn("21", ride["markers"]["1899"])
        self.assertEqual(self.assets["lift-static"]["variantGroup"], self.assets["lift-action"]["variantGroup"])

    def test_survey_and_host_relations(self):
        table = CAMPUS / "buildings.csv"
        plots = CAMPUS / "plots.json"
        self.assertEqual(sha(table.read_bytes()), self.data["survey"]["sha256"])
        self.assertEqual(sha(plots.read_bytes()), self.data["survey"]["plotSha256"])
        with table.open(encoding="utf-8-sig") as file:
            survey = {row["编号"]: row["对应轮廓或候选"] for row in csv.DictReader(file)}
        ids = {item["key"]: item["id"] for item in json.loads(plots.read_bytes())}
        self.assertEqual((len(survey), len(ids)), (372, 574))
        for site in self.sites.values():
            for code in site["codes"]:
                self.assertEqual(site["parcel"], survey[code])
                self.assertEqual(site["plot"], ids[site["parcel"]])
        self.assertEqual(sum("TS-001" in s["codes"] for s in self.sites.values()), 2)
        self.assertNotIn("parcel", self.sites["huahong-h01"])
        self.assertEqual(self.sites["ride-qilin-huashan"]["codes"], [])

    def test_market_assets_are_separate(self):
        market = self.sites["market-a03"]
        self.assertEqual(market["status"], "local")
        excluded, = market["excluded"]
        self.assertEqual(self.assets[excluded]["status"], "rejected")
        self.assertFalse(any(excluded in site["assets"] for site in self.sites.values()))
        store = self.sites["ts-shop-13"]
        self.assertEqual((store["codes"], store["parcel"]), (["TS-025"], "205502524"))
        self.assertEqual(store["components"], store["id"])
        self.assertEqual(store["status"], "standalone")
        self.assertEqual(len(store["views"]), 13)
        script = self.assets[store["id"]]
        self.assertEqual((script["revision"], script["kind"]), (REVISION, "script"))
        for ref in [script["source"], *script["dependencies"]]:
            self.assertIn(ref, self.data["upstreamFiles"])
            self.assertNotIn("market62", ref)

    def test_extensions_and_candidate_limits(self):
        self.assertEqual(self.assets["r61-college"]["stations"], 96)
        self.assertEqual(self.sites["huashan-college58"]["extensions"][0]["status"], "standalone")
        self.assertEqual(self.assets["a702c"]["seats"], 88)
        self.assertEqual(len(self.assets["a702c"]["blockedGapAxes"]), 3)
        primary = [r for r in self.sites["qilin-teaching5-a702"]["routes"]
                   if r["asset"] == "a702c" and r["field"].startswith("routes.")]
        self.assertEqual(sorted(r["metres"] for r in primary), [74.637, 161.572])
        route, = self.sites["ride-qilin-huashan"]["routes"]
        self.assertEqual((route["metres"], route["segments"], len(route["markers"])), (3101.44, 31, 7))
        for asset in self.assets.values():
            if "published" in asset:
                self.assertEqual(asset["published"]["relation"], "candidate")
                self.assertNotEqual(asset["published"]["bytes"], asset["bytes"])


if __name__ == "__main__":
    unittest.main()
