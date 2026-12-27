# SPDX-License-Identifier: MIT
"""Small final captures with known shared lengths. No campus assets needed."""
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
from paving_colour import colours, scan
from section import VISIBLE

TAR, OLD, WALK, GRASS, MARK = ("797b7705", "72757505", "b5ad9900", "99b76104", "e2dfa900")


def side(ink=TAR, start=0, end=4, *, offset=0, y=0, reverse=False, band=0):
    a, b = (start, end) if not reverse else (end, start)
    return ink, [[offset, y, a], [offset, y, b], [offset + (-1 if reverse else 1), y, a]], band


def opposite(ink=OLD, *args, **kw):
    return side(ink, *args, reverse=True, **kw)


class TestPavingColour(unittest.TestCase):
    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.folder = Path(d.name)

    def fixture(self, *faces, retained=(), excluded=()):
        rows, frames, masks = [], [], []
        v = np.zeros(len(faces), dtype=VISIBLE)
        for i, (ink, p, band) in enumerate(faces):
            page = f"source{i}"
            v[i]["p"] = p
            v[i]["ink"] = list(bytes.fromhex(ink))
            v[i]["face"] = 4
            rows.append([page, 3, band, 600 + i, 5, 1])
            frames.append([5, 0, 0, 0, .0005, 7, False])
            masks.append([page, 3, band, 7, 0, 0, [6] if i in retained else None,
                          [] if i in excluded else None, 0])
        v.tofile(self.folder / "visible.bin")
        np.repeat(v["ink"][:, None], 3, axis=1).tofile(self.folder / "corners.bin")
        np.full(len(faces), 6, "<u4").tofile(self.folder / "ordinals.u32")

        def save(name, **data):
            (self.folder / name).write_text(json.dumps(data))

        save("capture.json", format=1, authoringWorld="world", rect=[-5, -5, 10, 10],
             geometry="wsp", layers=[dict(sha256="terrain")])
        (self.folder / "visible.json").write_text(json.dumps(rows))
        save("fragment-frames.json", native=False, geometry="wsp", frames=frames)
        save("masks.json", profile=2, world="world", geometry="wsp", records=masks,
             transferred=[], relief="terrain")

    def test_split_chord_retention_and_palette(self):
        self.fixture(side(), opposite(OLD, -1, 1, band=1), opposite(OLD, 1, 5, band=1), retained=[1])
        result = scan(self.folder, {"727575": "797B77"})
        group, = result["close"]["groups"]
        self.assertEqual((group["profile"], group["segments"], group["metres"]), ("shared", 2, 4))
        self.assertEqual((group["delta"], group["mappedDelta"]), (7, 0))
        self.assertEqual(result["distant"]["groups"][0]["metres"], 1)
        left, right = group["longest"]["origins"]
        self.assertEqual((left["page"], left["chunk"], left["face"], left["ordinal"]),
                         ("source0", 3, 4, 6))
        self.assertEqual((right["band"], right["fragment"], right["ink"]), (1, 602, OLD))
        self.assertEqual(right["line"], [[0, 0, 1], [0, 0, 4]])
        box = scan(self.folder, box=[-.1, .25, .1, 2.1])
        self.assertAlmostEqual(box["close"]["groups"][0]["metres"], 1.85)
        self.assertEqual(scan(self.folder, box=[.2, .25, .4, 2])["close"]["groups"], [])

    def test_exact_contact_owns_only_its_own_span(self):
        self.fixture(side(), opposite(OLD, 1, 3), opposite("74777505", offset=-.008, y=.0025))
        groups = scan(self.folder)["close"]["groups"]
        self.assertEqual({r["profile"]: r["metres"] for r in groups}, {"shared": 2, "near": 2})
        near = next(g for g in groups if g["profile"] == "near")
        self.assertEqual(near["segments"], 2)
        self.assertEqual(near["longest"]["horizontalMm"], 8)
        self.assertEqual(near["longest"]["verticalMm"], 2.5)

    def test_disjoint_masks_vertical_overpass_and_decals(self):
        self.fixture(side(), opposite(MARK), opposite(OLD, y=1.7), opposite(OLD), excluded=[3])
        result = scan(self.folder)
        self.assertEqual(result["wspTops"][MARK]["kind"], "stripe")
        self.assertEqual(result["wspTops"][OLD]["near"], 1)
        self.assertEqual(result["close"]["sites"], [])
        self.assertEqual(result["close"]["groups"][0]["profile"], "separate")

    def test_cross_material_and_weighted_faces_are_not_road_jumps(self):
        self.fixture(side(), opposite(WALK, 0, 1), opposite(GRASS, 1, 2), opposite("aeaa9964", 2, 3))
        result = scan(self.folder)
        self.assertEqual({g["kind"] for g in result["close"]["groups"]}, {"road-edge", "turf-edge"})
        self.assertEqual(result["close"]["sites"], [])
        self.assertEqual(len(scan(self.folder, detail=True)["close"]["sites"]), 2)

    def test_duplicate_copies_corners_and_steep_sides(self):
        self.fixture(side(), side(), opposite(), opposite())
        self.assertEqual(scan(self.folder)["close"]["groups"][0]["metres"], 4)
        self.fixture(side(), side(OLD), opposite(OLD, 4, 7), opposite(OLD, offset=-.011))
        self.assertEqual(scan(self.folder)["close"]["groups"], [])
        self.fixture(side(), (OLD, [[0, 0, 4], [0, 0, 0], [-1, -8, 4]], 0))
        self.assertEqual(scan(self.folder)["close"]["sites"], [])

    def test_quantised_sloping_seam_is_not_a_step_or_a_deck(self):
        self.fixture(side(), opposite(OLD, 0, 1, offset=-.0005, y=.001), opposite(OLD, 1, 2, y=.13),
                     (OLD, [[0, 1, 4], [0, -1, 2], [-1, 1, 4]], 0))
        groups = scan(self.folder)["close"]["groups"]
        self.assertEqual({r["profile"]: r["metres"] for r in groups},
                         {"fitted": 1, "step": 1, "separate": 2})

    def test_verge_profiles_use_the_shared_subspan_and_all_corner_orders(self):
        soil = "97a95b04"
        for a, b in [(WALK, soil), (soil, WALK)]:
            self.fixture(side(a), opposite(WALK, 1, 3))
            (self.folder / "corners.bin").write_bytes(bytes.fromhex(a + b + a + WALK * 3))
            result = scan(self.folder, {"b5ad99": "ff0000", "aeac8a": "ff0000"}, detail=True)
            self.assertEqual(result["wspTransitions"], {"concrete-verge": {"near": 1, "far": 1}})
            self.assertEqual(result["wspTops"][WALK]["near"], 1)
            for mode in ("close", "distant"):
                row, = result[mode]["sites"]
                self.assertEqual((row["kind"], row["metres"]), ("road-edge", 2))
                origin, = [o for o in row["origins"] if "cornerInks" in o]
                self.assertEqual(origin["cornerInks"], [a, b, a])
                self.assertEqual(origin["rgbEnds"], ["aeac8a", "9eaa6a"][::1 if a == WALK else -1])
                # The red trial swatch changes the strongest contrast to
                # the greener end. It must not recolour the transition.
                self.assertCountEqual(row["rgb"], ["9eaa6a", "b5ad99"])
                self.assertCountEqual(row["mapped"], ["aeac8a", "ff0000"])

    def test_border_transition_keeps_draw_masks_and_rejects_unregistered_ink(self):
        stone, rim = "b3ab9200", "807c7158"
        self.fixture(side(rim, band=1), opposite(WALK))
        path = self.folder / "corners.bin"
        path.write_bytes(bytes.fromhex(rim + stone + rim + WALK * 3))
        result = scan(self.folder, detail=True)
        self.assertEqual(result["wspTransitions"], {"stone-border": {"near": 1, "far": 0}})
        self.assertEqual(result["close"]["sites"][0]["metres"], 4)
        self.assertEqual(result["distant"]["sites"], [])
        for ink in [TAR, WALK, MARK, "aeaa9964"]:
            path.write_bytes(bytes.fromhex(rim + ink + rim + WALK * 3))
            with self.assertRaisesRegex(ValueError, "explicit edge profile.*source0"):
                scan(self.folder)

    def test_kit_only_maps_signed_asphalt(self):
        street = {"kind": 5, "survey": "797b77", "aliases": ["747775", "727575", "777773"], "tone": "5f6361"}
        kit = {"streets": {"asphalt": street, "walk": {"concrete": "b5ad99"}}}
        self.assertEqual(colours(kit), dict.fromkeys(["797b77", *street["aliases"]], "5f6361"))
        street["aliases"].pop()
        with self.assertRaisesRegex(ValueError, "Stale"):
            colours(kit)

    def test_checks_signatures_and_invalid_inputs(self):
        self.fixture(side(), opposite())
        with self.assertRaises(ValueError):
            scan(self.folder, box=[10, 10, 0, 0])
        for wrong in ([], {"ffffff": "ff"}, {"aa0000": "aaaaaa", "AA0000": "aaaaaa"}):
            with self.assertRaises(ValueError):
                colours(wrong)
        (self.folder / "corners.bin").write_bytes(b"1234")
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            scan(self.folder)
        self.fixture(side())
        path = self.folder / "masks.json"
        path.write_text(path.read_text().replace("terrain", "stale"))
        with self.assertRaisesRegex(ValueError, "Invalid"):
            scan(self.folder)


if __name__ == "__main__":
    unittest.main()
