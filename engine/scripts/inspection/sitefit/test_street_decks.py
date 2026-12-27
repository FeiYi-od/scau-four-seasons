# SPDX-License-Identifier: MIT
"""Check original GLB face identities, the two bridge ends and the graded joins."""

import copy
import unittest

import numpy as np
import street_decks as sd
from fixed import read


def decode(record):
    mask = np.zeros(record["faces"], bool)
    for first, length, kind, *extra in record["runs"]:
        step, count = extra or (0, 1)
        for offset in range(count):
            start = first + offset * step
            end = start + length
            if kind == 7:
                if not (0 <= start < end <= len(mask)) or mask[start:end].any():
                    raise ValueError("Invalid or overlapping road span")
                mask[start:end] = True
    return mask


class InstalledStreets(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = sd.ENGINE
        cls.report = {}
        cls.book = sd.build(cls.root, cls.report)
        cls.commons = read(cls.root / "src/adapters/commonsDecks.json")
        cls.atlas = read(cls.root / "content/campus/atlas.json")
        cls.hs = sd.layer(cls.root, cls.atlas, "hsreal")
        cls.pack = read(cls.root / "content/packs/campus.hsroads.json")
        cls.folder = cls.root / "content/authoring/huashan"
        cls.refs = {
            ref["asset"]: ref for ref in read(cls.folder / "index.json")["sites"]
        }
        cls.grades = sd.mounted_grades(cls.atlas["layers"], cls.root)
        cls.selected = {
            p["name"]: decode(p) for m in cls.book.values() for p in m["parts"]
        }

    def part(self, key, suffix="-road_mesh-0"):
        source = sd.model(self.root, self.pack, self.hs, key, self.refs[key]["owner"])
        return sd.primitive(source, key + suffix, "Huashan")

    def test_generated_book_is_additive(self):
        self.assertEqual(self.book, read(self.root / sd.BOOK))
        self.assertEqual((len(self.book), len(self.selected)), (12, 16))
        self.assertEqual(sum(int(v.sum()) for v in self.selected.values()), 54060)
        names = {p["name"] for r in self.commons.values() for p in r["parts"]}
        self.assertFalse(names.intersection(self.selected))
        self.assertIn("hstrack", self.commons)
        self.assertEqual(int(self.selected["hstrack-road_mesh-0"].sum()), 89)
        self.assertFalse(
            {"hsquay", "eastapproach", "huijinggate", "zhuyuan"} & self.book.keys()
        )
        self.assertNotIn("hsparcel-bank-2", self.selected)

    def test_bridge_cyclists_cross_both_ends_without_markings_or_footway(self):
        m = sd.model(
            self.root,
            read(self.root / "content/packs/campus.zijing.json"),
            sd.layer(self.root, self.atlas, "zijing"),
            "zijingspan",
            "district.zijing.span",
        )
        masks = {
            part["name"]: decode(part) for part in self.book["zijingspan"]["parts"]
        }
        totals = {}
        for p in m.parts():
            name = p.node["name"]
            if name not in masks:
                self.assertFalse(any(t in sd.SPAN for _, _, t in p.spans))
                continue
            expected = np.zeros(len(p.index), bool)
            for start, n, tag in p.spans:
                if tag in ("Deck.Cycle", "Deck.Asphalt", "Approach.Asphalt"):
                    totals[tag] = totals.get(tag, 0) + n
                    expected[start : start + n] = True
            np.testing.assert_array_equal(masks[name], expected)
        self.assertEqual(
            totals, {"Approach.Asphalt": 8460, "Deck.Asphalt": 1940, "Deck.Cycle": 1036}
        )
        # east-walk and west original rays. The east lane lettering, rails and
        # base of the planter are independent from the cycle course.
        self.assertTrue(masks["zijing_3_mineral"][[16448, 16507, 16519, 16426]].all())
        self.assertTrue(masks["zijing_0_mineral"][[8308, 17063, 17123]].all())
        self.assertFalse(masks["zijing_3_mineral"][[10922, 14585, 32011, 23650]].any())
        self.assertNotIn("zijing_3_paint", masks)
        self.assertNotIn("zijing_0_enamel", masks)

    def test_both_sides_of_huashan_seams(self):
        old = {p["name"]: decode(p) for m in self.commons.values() for p in m["parts"]}
        for key, face, other, second in [
            ("hsnorth", 2463, "hsbank", 4046),
            ("hsyard", 187, "hslake", 9523),
            ("hslane", 12000, "hslake", 16375),
        ]:
            self.assertTrue(old[key + "-road_mesh-0"][face])
            self.assertTrue(self.selected[other + "-road_mesh-0"][second])
        for name, ids in sd.BANKS.items():
            self.assertTrue(self.selected[name][ids].all())
        # The older 5 cm² floor left one small upward road triangle
        # between the common pavement and the #48 apron on the cut line.
        p = self.part("hscourts")
        mask = old[p.node["name"]]
        self.assertTrue(mask[[545, 546, 548]].all())
        self.assertEqual(int(mask.sum()), 672)
        a, b, c = p.local[p.index[546]]
        n = np.cross(b - a, c - a)
        self.assertAlmostEqual(n[1] * 0.5e6, 44.9307263, places=5)
        self.assertGreater(n[1], 0.99 * np.linalg.norm(n))
        rgb = np.rint(p.attrib("COLOR_0")[p.index[546], :3] * 255)
        np.testing.assert_array_equal(rgb, np.tile([32, 36, 38], (3, 1)))

    def test_existing_grade_adds_74_faces_without_duplicate_mask(self):
        key = "hslane"
        p = self.part(key)
        name = p.node["name"]
        self.assertNotIn(name, self.selected)
        spec = self.grades[key][name]
        record = next(r for r in self.commons[key]["parts"] if r["name"] == name)
        vertices = np.zeros(len(p.local), bool)
        vertices[p.index[decode(record)]] = True
        sd.apply_grade(p, spec, self.hs["models"][key])
        before = vertices[p.index].all(axis=1)
        vertices[spec["asphalt"]] = True
        after = vertices[p.index].all(axis=1)
        self.assertEqual((int(before.sum()), int(after.sum())), (6214, 6288))
        self.assertEqual(int((after & ~before).sum()), 74)
        ink = np.rint(p.attrib("COLOR_0")[p.index] * 255)
        np.testing.assert_array_equal(
            after, (ink == [32, 36, 38, 255]).all(axis=(1, 2))
        )

    def test_east_junction_includes_lanes_and_preserves_paint(self):
        mask = self.selected["hsapron-streets-9"]
        self.assertEqual(int(mask.sum()), 10795)
        self.assertEqual(int(self.selected["hsapron-streets-10"].sum()), 469)
        self.assertEqual(int(self.selected["hsparcel-bank-1"].sum()), 38)
        for start in (1336, 1784):
            self.assertTrue(mask[start : start + 256].all())
            self.assertFalse(mask[start + 256 : start + 448].any())
        p = self.part("hsapron", "-streets-9")
        ink = np.rint(p.attrib("COLOR_0")[p.index][:, :, :3] * 255)
        ink[1376, 1] += 1
        with self.assertRaisesRegex(ValueError, "east junction"):
            sd.east_course(ink)

    def test_reject_same_mesh_at_other_elevation(self):
        key = "hsbank"
        pack = copy.deepcopy(self.pack)
        owner = self.refs[key]["owner"]
        next(e for e in pack["entities"] if e["id"] == owner)["p"][1] += 6.13
        with self.assertRaisesRegex(ValueError, "Changed placement"):
            sd.model(self.root, pack, self.hs, key, owner)

    def test_reject_wrong_source_texture_and_upside_down_face(self):
        key = "hsbank"
        p = self.part(key)
        ref = self.refs[key]
        obj = next(
            o
            for o in sd.archive(self.folder, ref, self.hs["models"][key])
            if o["id"] == ref["id"] + ".road-mesh"
        )
        with self.assertRaisesRegex(ValueError, "ownership"):
            sd.huashan(p, {**obj, "source": "tools/gamekit/roof.py"}, ref)
        with self.assertRaisesRegex(ValueError, "Unsigned record"):
            sd.archive(self.folder, {**ref, "digest": "0" * 64}, self.hs["models"][key])
        name = p.node["name"]
        p.index = p.index.copy()
        p.index[4046] = p.index[4046, ::-1]
        with self.assertRaisesRegex(ValueError, "top course"):
            sd.describe(p, self.selected[name], self.hs["regions"][key], {})
        # Copy only the model's in-memory material, never mutate the source file.
        materials = p.resource.g["materials"]
        index = p.prim["material"]
        materials[index] = copy.deepcopy(materials[index])
        materials[index]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
        with self.assertRaisesRegex(ValueError, "untextured"):
            sd.primitive(p.resource, name, "Huashan")


if __name__ == "__main__":
    unittest.main()
