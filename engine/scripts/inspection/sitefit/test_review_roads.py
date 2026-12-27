# SPDX-License-Identifier: MIT
"""Exercise full-scope pairing without collecting the campus during unit tests."""
import gzip
import json
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import review_pair as pair


def save(path, doc):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(doc))


class ReviewRoads(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = root = Path(tmp.name)
        self.worlds = ["before", "after"]
        self.engines = [root / k / "engine" for k in self.worlds]
        for label, engine in zip(self.worlds, self.engines):
            out = root / label
            save(out / pair.ROAD_SOURCE, {"version": label})
            nav = engine / pair.NAVIGATION
            nav.parent.mkdir(parents=True)
            header = json.dumps({"roads": [["way"]]}).encode()
            nav.write_bytes(gzip.compress(len(header).to_bytes(4, "little") + header))
            save(out / "scene/capture.json", dict(authoringWorld=label, geometry="g", rect=[1, 2, 3, 4],
                 contact="c", layers=[label], navigation=pair.digest(nav), source="geo"))
            save(out / "fixed.json", {"original": label})
            save(engine / pair.PALETTE, {})
            for name in ("surface", "commons"):
                save(engine / f"src/adapters/{name}Decks.json", {name: label})
        self.modern("after")

    def modern(self, label):
        out = self.root / label
        save(out / "engine" / pair.PALETTE, {"streets": {"asphalt": dict(
            id="path.asphalt", tone="5f6361", survey="797b77", aliases=["727575"])}})
        save(out / "scene/masks.json", {"world": label})
        save(out / "engine/src/adapters/streetDecks.json", {"street": label})

    def road(self, engine, script, path, flag, source, *options):
        out = path.parent
        self.assertEqual((script, flag, source), ("roadLinks.ts", "--source", engine.parent / pair.ROAD_SOURCE))
        data = pair.read(out / "scene/capture.json")
        state = "review" if out.name == "after" else "shared"
        data.update(world=out.name, settings=dict(kind="road-links", schema=1), scope={}, base=pair.digest(source),
                    roads=[dict(id="way", line=[0, 1, 0], closed=True)], ends=[],
                    links=[dict(key="A", kind="tee", reason="contact", state=state)],
                    counts=dict(roads=1, segments=2, links={state: 1}, geometry={"tee": 1}, reasons={"contact": 1}, ends={}))
        if options:
            self.assertEqual(options, ("--before", self.root / "before/road-links.json"))
            prev = pair.read(options[1])
            data["diff"] = dict(world=prev["world"], sha256=pair.digest(options[1]), removed=[], added=[],
                                changed=[dict(before=prev["links"][0], after=data["links"][0])],
                                lost=prev["links"], endpoints=[])
        save(path, data)

    def test_equal_counts_cannot_hide_lost_contact_or_wrong_sources(self):
        with patch.object(pair, "node", self.road):
            result = pair.review_links(self.root, self.engines, self.worlds)
            self.assertEqual(result["diff"]["lost"], 1)
        out = self.root / "before"
        old = pair.read(out / "road-links.json")
        for stale in (dict(base="new"), dict(scope={"ids": ["way"]}), dict(world="after"),
                      dict(layers=["after"]), dict(navigation="old"), dict(links=[]), dict(roads=[])):
            with self.subTest(stale=stale), self.assertRaises(ValueError):
                pair.check_roads(old | stale, out / "engine", out, "before")
        (out / pair.ROAD_SOURCE).unlink()
        with patch.object(pair, "node", self.road):
            result = pair.review_links(self.root, self.engines, self.worlds)
            self.assertIsNone(result["diff"])
            self.assertTrue(result["unknown"])
            self.assertEqual(result["surveys"][1]["roads"], 1)

    def colour(self, script, folder, path, *args):
        out = folder.parent
        engine = out / "engine"
        self.assertEqual(script, "paving_colour.py")
        self.assertEqual(args[:6], ("--root", engine, "--fixed", out / "fixed.json", "--palette", engine / pair.PALETTE))
        modern = (folder / "masks.json").exists()
        glb = {"fixed": pair.digest(out / "fixed.json"), "streetTone": "5f6361" if modern else None}
        for name in ("surface", "commons", "street"):
            p = engine / f"src/adapters/{name}Decks.json"
            glb["decks" if name == "street" else name] = pair.digest(p) if p.exists() else None
        doc = pair.read(folder / "capture.json")
        doc.update(schema=1, thresholdsMm={"fitted": 1}, world=out.name, glb=glb, close={}, joined={},
                   residency="close-only", streetId=None, palette={})
        if modern:
            doc.update(distant={}, residency="courses", streetId="path.asphalt", palette=dict.fromkeys(
                ("797b77", "727575"), "5f6361"))
        if out.name == "after":
            self.assertEqual(args[6:], ("--reference", self.root / "before/paving-colour.json"))
            old = pair.read(args[7])
            enabled = "distant" in old
            diff = doc["comparison"] = dict(baseline=old["world"], world="after", failed=enabled,
                                             skipped=[] if enabled else ["distant"], referenceSHA256=pair.digest(args[7]))
            for mode in ("close", "joined", "distant") if enabled else ("close", "joined"):
                section = diff[mode] = {"sourceMetres": {}}
                for key in ("regressions", "resolved", "existing", "unmatched", "unverifiedRemoval"):
                    sites = [{"proof": "matched"}] if key == "regressions" and enabled and mode == "joined" else []
                    section[key] = dict(segments=len(sites), metres=len(sites), sites=sites)
        save(path, doc)

    def test_old_colours_are_not_backfilled_from_new_palette_or_materials(self):
        with patch.object(pair, "python", self.colour):
            data = pair.review_colour(self.root, self.engines, self.worlds)
            self.assertEqual(data["skipped"], ["distant"])
            self.assertTrue(data["unknown"])
            self.assertFalse(data["failed"])
            out = self.root / "before"
            old = pair.read(out / "paving-colour.json")
            new = pair.read(self.root / "after/paving-colour.json")
            for k in ("commons", "fixed", "surface", "decks", "streetTone"):
                with self.subTest(k=k), self.assertRaisesRegex(ValueError, "Stale paving"):
                    pair.check_colour(old | {"glb": old["glb"] | {k: new["glb"][k]}}, out / "engine", out, "before")
            self.modern("before")
            data = pair.review_colour(self.root, self.engines, self.worlds)
            self.assertEqual(data["skipped"], [])
            self.assertTrue(data["failed"])
            self.assertNotIn("sites", data["changes"]["joined"]["regressions"])

    def test_cross_version_references_are_bound_to_the_original_reports(self):
        def changed_reference(write):
            def substitute(*args):
                write(*args)
                if args[2].parent.name == "after":
                    old = self.root / "before" / args[2].name
                    old.write_bytes(old.read_bytes() + b" ")
            return substitute

        with patch.object(pair, "node", changed_reference(self.road)), self.assertRaisesRegex(ValueError, "road changes"):
            pair.review_links(self.root, self.engines, self.worlds)
        with patch.object(pair, "python", changed_reference(self.colour)), self.assertRaisesRegex(ValueError, "paving comparison"):
            pair.review_colour(self.root, self.engines, self.worlds)

    def test_collect_source_masks_only_when_present_and_needed(self):
        engine = self.engines[0]
        ledger = engine / pair.SITE / "courseMasks.ts"
        for i, (exists, full, expected) in enumerate(((False, True, False), (True, True, True), (True, False, False))):
            if exists:
                save(ledger, {})
            with patch.object(pair, "node") as command, patch.object(pair, "python"), patch.object(
                    pair, "read", return_value={"authoringWorld": "before"}):
                pair.capture(engine, self.root / str(i), None, full)
                first = command.call_args_list[0].args
                self.assertEqual(first[:2], (engine, "capture.ts"))
                self.assertEqual("--courses" in first, expected)

    def test_street_and_full_add_confirmed_paving_gate_and_retain_report(self):
        def collect(engine, out, before, full, streets):
            out.mkdir()
            if before:
                save(out / "voids.json", dict(world="after", reference="before", settings={"minimum": .001},
                                             summary={"added": 0}, sites=[]))
            return out.name

        self.modern("before")
        colour = {"unknown": [], "changes": {}, "failed": True}
        (self.root / "node_modules/tsx").mkdir(parents=True)
        with (patch.object(pair, "ENGINE", self.root), patch.object(pair, "stage"),
              patch.object(pair, "commit", side_effect=str), patch.object(pair, "same_coordinates"),
              patch.object(pair, "capture", side_effect=collect), patch.object(pair, "diagnostics") as deep,
              patch.object(pair, "review_links", return_value={"diff": {"lost": 1}, "unknown": []}) as roads,
              patch.object(pair, "review_colour", return_value=colour), redirect_stdout(StringIO())):
            self.assertEqual(pair.run("a", "b", self.root / "basic", False), 0)
            roads.assert_not_called()
            self.assertEqual(pair.run("a", "b", self.root / "street", False, streets=True), 1)
            self.assertTrue(pair.read(self.root / "street/summary.json")["pavingColour"]["failed"])
            deep.assert_not_called()
            self.assertEqual(pair.run("a", "b", self.root / "broken", True), 1)
            self.assertTrue(pair.read(self.root / "broken/summary.json")["pavingColour"]["failed"])
            colour["failed"] = False
            self.assertEqual(pair.run("a", "b", self.root / "unconfirmed", True), 0)
