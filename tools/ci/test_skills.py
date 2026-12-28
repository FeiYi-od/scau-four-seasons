# SPDX-License-Identifier: MIT
"""Smoke-test discovery paths and local destinations in the two in-repo skill trees."""
from copy import deepcopy
from collections import Counter
import json
from pathlib import Path
import re
import runpy
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[2]
terrain = runpy.run_path(str(ROOT / ".agents/skills/wushan-terrain/scripts/compare.py"))


def local_target(document, target, root=ROOT):
    link = urlsplit(target)
    if link.scheme or link.netloc or not link.path:
        return
    dest = (document.parent / unquote(link.path)).resolve()
    if not dest.is_relative_to(root) or not dest.exists():
        raise ValueError("Cannot resolve local destination " + ascii(target))


class Skills(unittest.TestCase):
    def test_catalogue(self):
        agents = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
        seen = set()
        for base in (ROOT, ROOT / "engine"):
            folder = base / ".agents/skills"
            entries = sorted(folder.glob("*/SKILL.md"))
            self.assertTrue(entries, str(folder))
            for doc in entries:
                name = doc.parent.name
                with self.subTest(name=name):
                    self.assertNotIn(name, seen)
                    seen.add(name)
                    self.assertIn(doc.relative_to(ROOT).as_posix(), agents)
                    raw = doc.read_text(encoding="utf-8")
                    head, marker, body = raw.removeprefix("---\n").partition("\n---\n")
                    self.assertTrue(raw.startswith("---\n") and marker and body.strip())
                    self.assertRegex(head, rf"""(?m)^name:\s*['"]?{re.escape(name)}['"]?\s*$""")
                    self.assertRegex(head, r"(?m)^description:[ \t]+\S")
                    ui = (doc.parent / "agents/openai.yaml").read_text(encoding="utf-8")
                    self.assertIn("$" + name, ui)
                    for guide in [doc, *sorted((doc.parent / "references").glob("*.md"))]:
                        text = body if guide == doc else guide.read_text(encoding="utf-8")
                        for target in re.findall(r"\]\(([^)\n]+)\)", text):
                            local_target(guide, target)

    def test_local_links_cannot_escape(self):
        for link in ("../../../outside", "missing-file.md", "%2E%2E/AGENTS.md"):
            with self.assertRaises(ValueError):
                local_target(ROOT / "AGENTS.md", link)
        local_target(ROOT / "AGENTS.md", "docs/MAINTAINERS.md#review")


class TerrainComparison(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.paths = [self.root / key / "data.json" for key in ("before", "after")]
        for path in self.paths:
            path.parent.mkdir()

    def pair(self, a, b, **kwargs):
        for path, report in zip(self.paths, (a, b)):
            path.write_text(json.dumps(report))
        return terrain["compare"](self.paths, **kwargs)

    @staticmethod
    def spot(x=1, face=10, width=1, **kwargs):
        row = dict(kind="soil-above", point=[x, 3, 1], box=[x-width/2, 0, x+width/2, 2], area=2, peak=.2,
                   sources=[dict(page="p", chunk=3, fragment=9, face=i) for i in (face, 20)])
        return dict(row, **kwargs)

    @staticmethod
    def overlap(*sites):
        return dict(schema=1, world="a"*64, geometry="g", layers=[], rect=[0, 0, 20, 2],
                    settings=dict(near=.004, join=.035, stripeGap=.08, minimum=.0025), sites=sites,
                    summary=dict(captureFaces=50, examined=12, materials=dict(soil=10, pad=2), pairs=11, small=0,
                                 sites=len(sites), byKind=Counter(s["kind"] for s in sites), soilPairs=10, stripePairs=0))

    def test_overlap_keeps_unchanged_source_pairs_and_rejects_incomparable_runs(self):
        data = self.overlap(self.spot())
        same = self.pair(data, data)
        self.assertTrue(same["identicalReports"] and same["sameWorld"])
        self.assertEqual(same["sharedSourcePairs"], 1)
        self.assertEqual(same["review"]["ranked"], [])
        self.assertIsNone(self.pair(data, dict(data, geometry="other"))["review"])
        less = dict(data, world="b"*64, summary=dict(data["summary"], pairs=4, soilPairs=4))
        result = self.pair(data, less, versions=["a"*12, "b"*12])
        self.assertEqual(result["sharedSourcePairs"], 1)
        self.assertEqual(result["fewerSamples"], ["pairs", "soilPairs"])
        with self.assertRaisesRegex(ValueError, "版本"):
            self.pair(data, data, versions=["a"*12, "b"*12])
        for change in (dict(rect=[0, 0, 3, 3]), dict(settings=dict(data["settings"], near=.1)),
                       dict(settings=dict(data["settings"], palette=2)), dict(sites=[self.spot(box=[2, 0, 3, 1])]),
                       dict(sites=[]), dict(summary=dict(data["summary"], examined=0)), dict(out={})):
            with self.assertRaises(ValueError):
                self.pair(data, dict(data, **change))
        with self.assertRaisesRegex(ValueError, "体积"):
            terrain["layers"]([dict(path="campus/relief.bin.gz", bytes=8*2**20+1)])

    def test_growth_is_local_to_type_level_and_source_pair(self):
        old = self.overlap(self.spot(), self.spot(face=11), self.spot(5), self.spot(8), self.spot(11))
        new = self.overlap(self.spot(area=1), self.spot(face=11, peak=.3, area=1.5),
                           self.spot(5, point=[5, 4, 1]), self.spot(8, kind="soil-near"), self.spot(13))
        changes = self.pair(old, new, order="position")["review"]
        self.assertEqual((changes["expanded"], changes["new"], changes["beforeOnly"]), (1, 3, 3))
        self.assertEqual([r["point"][0] for r in changes["ranked"]], [1, 5, 8, 13])
        growth = changes["ranked"][0]
        self.assertEqual((growth["match"], growth["areaDelta"], growth["peakDelta"]), ("pair", -.5, .1))
        self.assertEqual(growth["after"][0]["sources"], self.spot(face=11)["sources"])
        self.assertIsNone(changes["ranked"][1]["peakDelta"])

    def test_split_merge_and_changed_representative_are_review_hints(self):
        one = self.overlap(self.spot(3, width=3, area=3), self.spot(8))
        two = self.overlap(self.spot(2, face=11, area=1), self.spot(4, area=2), self.spot(8, face=12))
        review = self.pair(one, two)["review"]
        self.assertEqual(review["ranked"], [])
        self.assertCountEqual([r["match"] for r in review["reminders"]], ["sourceChanged", "split"])
        larger = self.overlap(self.spot(3, width=3, area=3.25), self.spot(8))
        row, = self.pair(two, larger)["review"]["ranked"]
        self.assertEqual((row["match"], row["areaDelta"], len(row["before"])), ("merge", .25, 2))

    def test_priority_uses_new_extent_and_keeps_other_sort_orders(self):
        old = self.overlap(self.spot(area=1, edge=True, score=.1))
        new = self.overlap(self.spot(area=1.0001, edge=False, score=3),
                           self.spot(5, face=12, area=.3, peak=.1, score=1),
                           self.spot(8, face=11, area=.2, peak=.3, score=.5, kind="paving-near"))
        for order, x in (("priority", 5), ("area", 5), ("peak", 8), ("kind", 8), ("position", 1), ("source", 1)):
            self.assertEqual(self.pair(old, new, order=order)["review"]["ranked"][0]["point"][0], x, order)

    def test_capture_verifies_source_version_and_final_face_count(self):
        frame = dict(geometry="g", contact="c", layers=[], navigation="n", source="s")
        report = dict(frame, rect=[1, 1, 3, 3], summary=dict(captureFaces=2), world="w")
        meta = dict(frame, rect=[0, 0, 4, 4], step=.5, w=8, h=8, authoringWorld="w", format=1, frame={})
        for name, payload in (("capture", meta), ("visible", [["p", 1, 0, 0, 2, 2]]),
                              ("fragment-frames", dict(native=False, frames=[[1]*5], geometry="g"))):
            (self.root / (name + ".json")).write_text(json.dumps(payload))
        binary = self.root / "visible.bin"
        binary.write_bytes(bytes(88))
        check = terrain["sampling"]
        self.assertEqual(check(self.root, report)["step"], .5)
        with self.assertRaisesRegex(ValueError, "authoring"):
            check(self.root, dict(report, world="stale"))
        binary.write_bytes(bytes(44))
        with self.assertRaisesRegex(ValueError, "可见面"):
            check(self.root, report)

    def test_reference_rays_preserve_the_vertical_field_and_match_the_nearest_source(self):
        hit = dict(path=["road"], tile=dict(page="e"*16, chunk=14, sourceFace=3))
        ref = [464, 97, "e"*16, 14, 3, 844, 390]
        pose = ["porch", None, None, None, 67, 14.7, [ref]]
        ray = dict(reference=ref, x=672+(464.5-422)*840/390-.5, y=97.5*840/390-.5, layers=[hit])

        def verify(*samples):
            return terrain["witnesses"]("porch", pose, dict(rays=list(samples)), 1344, 840)

        self.assertEqual(verify(ray), {"count": 1, "unresolved": []})
        other = dict(hit, tile=dict(hit["tile"], sourceFace=4))
        for layers, reason in (([], "empty"), ([dict(path=["天空"])], "sky"), ([other, hit], "source")):
            self.assertEqual(verify(dict(ray, layers=layers))["unresolved"][0]["reason"], reason)
        for bad in ([], [dict(ray, x=464)], [dict(ray, reference=ref[:5])], [ray, ray]):
            with self.assertRaises(ValueError):
                verify(*bad)
        pose[6].append(ref)
        with self.assertRaisesRegex(ValueError, "重复"):
            verify(ray, ray)

    def test_ground_witness_distinguishes_an_open_recess_from_a_real_verge(self):
        backdrop = ["f647a6b352435262", 4, 0]
        def check(ref, source):
            tile = dict(zip(("page", "chunk", "sourceFace"), source))
            ray = dict(reference=ref, x=671, y=419, layers=[dict(path=["green"], tile=tile)])
            pose = ["thin", "campus.no5", None, None, 61, 15.5, [ref]]
            return terrain["witnesses"]("thin", pose, dict(rays=[ray]), 1344, 840)["unresolved"]

        self.assertEqual(check([671, 419], backdrop)[0]["reason"], "backdrop")
        self.assertEqual(check([671, 419, *backdrop], backdrop), [])
        self.assertEqual(check([671, 419], [backdrop[0], 5, 0]), [])
        self.assertEqual(check([671, 419], ["3b1e156dbffcd536", 16, 273]), [])
        self.assertEqual(check([671, 419, "3b1e156dbffcd536", 16, 273], backdrop)[0]["reason"], "source")

    def test_ground_checklist_keeps_desktop_and_touch_witnesses_bound_to_source_faces(self):
        # A bare [x,y] ray accepts any visible foreground hit. The gate
        # regressions in inspection.md must also detect a different covering.
        folder = ROOT / "engine/scripts/inspection/ground-survey"
        for name, size, minimum in (("gate", (1344, 840), 11), ("gate-touch", (844, 390), 21)):
            poses = json.loads((folder / (name + "-views.json")).read_bytes())
            total = 0
            for pose in poses:
                rays = []
                for ref in pose[6]:
                    self.assertIn(len(ref), (5, 7))
                    self.assertEqual(tuple(ref[5:]) or (1344, 840), size)
                    rays.append(dict(reference=ref, x=ref[0], y=ref[1], layers=[dict(path=["cover"])]))
                result = terrain["witnesses"](pose[0], pose, dict(rays=rays), *size)
                self.assertEqual([r["reason"] for r in result["unresolved"]], ["source"] * len(rays))
                total += len(rays)
            self.assertGreaterEqual(total, minimum)

    def test_views_require_expected_count_correct_pose_and_complete_capture(self):
        views = self.root / "views.json"
        pose = ["door", "campus.no5", [0, 2, 3], [3, 2, 3], 65, 15.5]
        views.write_text(json.dumps([pose]))
        ground = dict(pose=pose, version="a"*64, actor=[3, 1, 1], checked=16, candidates=52, gaps=[], peaks=[])
        frame = dict(ground=ground, width=1, height=1, tick=46, invalid=False, stillChanged=0, mean=93,
                     triangles=3, draws=1, ratings=[0]*5, cells={})
        data = dict(errors=[], out=dict(door=frame))
        png = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c02"
                            "0000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082")
        for path in self.paths:
            (path.parent / "door.png").write_bytes(png)
        result = self.pair(data, data, views=views)
        self.assertEqual(result["sameImages"], ["door"])
        self.assertEqual(result["shots"]["door"][0]["atLimit"], ["rays"])
        for change in (dict(hits=[]), dict(width=2), dict(stillChanged=1), dict(tick=87),
                       dict(ground={}), dict(ground=dict(ground, pose=pose[:-1]))):
            with self.assertRaises(ValueError):
                self.pair(data, dict(data, out=dict(door=dict(frame, **change))), views=views)
        with self.assertRaisesRegex(ValueError, "没有定点"):
            self.pair(data, data, views=views, closed=True)
        bound = pose + [[[0, 0, "f"*16, 5, 8, 1, 1]]]
        views.write_text(json.dumps([bound]))

        def shot(path, face):
            sample = dict(reference=bound[6][0], x=0, y=0,
                          layers=[dict(path=[path], tile=dict(page="f"*16, chunk=5, sourceFace=face))])
            new = dict(frame, ground=dict(ground, pose=bound, rays=[sample]))
            return dict(data, out=dict(door=new))

        good = shot("entrance", 8)
        for bad in (shot("天空", 8), shot("entrance", 9)):
            fixed = self.pair(bad, good, views=views, closed=True)
            self.assertEqual(fixed["unresolved"], [1, 0])
            with self.assertRaisesRegex(ValueError, "候选版定点射线未命中 door"):
                self.pair(good, bad, views=views, closed=True)
        extra = deepcopy(pose)
        extra[0] = "side"
        views.write_text(json.dumps([pose, extra]))
        with self.assertRaisesRegex(ValueError, "漏采"):
            self.pair(data, data, views=views)


if __name__ == "__main__":
    unittest.main()
