# SPDX-License-Identifier: GPL-3.0-only
"""Exercise GLB source indices, transforms and opt-in material tags without Blender."""
import copy
import gzip
import hashlib
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import finish_tags as ft

KIT = json.loads(ft.KIT.read_bytes())
IDS = ["path.asphalt", "floor.plaza", "floor.porcelain", "floor.granite", "path.stone", "path.clay", "path.edge"]


def mesh():
    # Strided positions, shared by two slots, with an unreferenced far point.
    vertices = [(0, 0, 0), (0, 0, 1), (1, 0, 0), (2, .5, 2), (100, 100, 100)]
    data = b"pad!" + b"".join(struct.pack("<Ifff", 9, *v) for v in vertices)
    data += struct.pack("<8H", 7, 0, 1, 2, 7, 1, 3, 2)
    doc = dict(
        asset=dict(version="2.0"), scene=0, scenes=[dict(nodes=[0])],
        nodes=[dict(name="Parent", children=[1], translation=[10, 20, 30], rotation=[0, .5**.5, 0, .5**.5]),
               dict(name="Steps", mesh=0, translation=[1, 2, 3], scale=[2, 3, 4])],
        buffers=[dict(byteLength=len(data))],
        bufferViews=[dict(buffer=0, byteOffset=4, byteLength=80, byteStride=16),
                     dict(buffer=0, byteOffset=84, byteLength=16)],
        accessors=[dict(componentType=5126, type="VEC3", count=5, bufferView=0, byteOffset=4),
                   *[dict(componentType=5123, type="SCALAR", count=3, bufferView=1, byteOffset=i) for i in (2, 10)]],
        materials=[dict(name="shared-"+str(i), extras={"wushanFinish": key},
                        pbrMetallicRoughness=dict(metallicFactor=0)) for i, key in enumerate(IDS)],
        meshes=[dict(name="Porch", primitives=[
            dict(material=i, indices=1+j % 2, attributes={"POSITION": 0})
            for j, i in enumerate([6, 3, 5, 0, 4, 2, 1])])])
    return doc, data


def pack(doc, data):
    raw = json.dumps(doc, ensure_ascii=False).encode()
    raw += b" " * (-len(raw) % 4)
    return (struct.pack("<4sIII4s", b"glTF", 2, 28+len(raw)+len(data), len(raw), b"JSON")
            + raw + struct.pack("<I4s", len(data), b"BIN\0") + data)


class FinishTags(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)/"panels.glb"
        self.doc, self.data = mesh()

    def inspect(self):
        self.path.write_bytes(pack(self.doc, self.data))
        return ft.inspect_finishes(self.path, KIT)

    def test_rotated_parent_and_slots_in_original_order(self):
        result = self.inspect()
        self.assertEqual(result["sha256"], hashlib.sha256(self.path.read_bytes()).hexdigest())
        self.assertEqual(result["summary"], dict(primitives=7, triangles=7, tagged=7, eligible=7, blocked=0, untagged=0))
        self.assertEqual([r["finish"] for r in result["materials"]], IDS)
        self.assertEqual([r["finish"] for r in result["primitives"]], [IDS[i] for i in [6, 3, 5, 0, 4, 2, 1]])
        for i, row in enumerate(result["primitives"]):
            self.assertEqual([row[k] for k in ("node", "nodeIndex", "mesh", "primitive")], ["Steps", 1, 0, i])
            self.assertEqual([[round(x, 6) for x in v] for v in row["boundsM"]],
                             [[13, 22, 25], [21, 23.5, 29]] if i % 2 else [[13, 22, 27], [17, 22, 29]])

    def test_matrix_measured_but_not_eligible(self):
        self.doc["nodes"][0] = dict(children=[1], matrix=[0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 10, 20, 30, 1])
        result = self.inspect()
        self.assertEqual(result["summary"]["blocked"], 7)
        self.assertIn("matrix-transform", result["materials"][0]["reasons"])
        self.assertEqual(result["primitives"][0]["boundsM"], [[13, 22, 27], [17, 22, 29]])

    def test_only_material_extras_count_and_unlabelled_art_remains_valid(self):
        self.doc["nodes"][1]["extras"] = {"wushanFinish": "path.asphalt"}
        for m in self.doc["materials"]:
            m.clear()
            m.update(name="path.asphalt", pbrMetallicRoughness=dict(baseColorFactor=[.114, .124, .119, 1]))
        self.doc["meshes"][0]["primitives"][0].pop("material")
        with patch.object(ft, "normal_matrix", side_effect=AssertionError("scanned untagged faces")):
            result = self.inspect()
        self.assertTrue(result["ok"])
        self.assertEqual(result["summary"]["untagged"], 7)
        self.assertIsNone(result["primitives"][0]["material"])
        self.assertTrue(all(not r["eligible"] for r in result["primitives"]))

    def test_material_and_geometry_exclusions(self):
        mats = self.doc["materials"]
        mats[0]["extras"]["wushanFinish"] = "floor.imaginary"
        mats[1]["extras"]["wushanFinish"] = ["path.stone"]
        mats[2]["alphaMode"] = "BLEND"
        mats[3]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
        self.doc["meshes"][0]["primitives"][2]["targets"] = [{"POSITION": 0}]
        self.doc["meshes"][0]["primitives"][4]["mode"] = 5
        result = self.inspect()
        self.assertFalse(result["ok"])
        self.assertEqual(result["summary"]["eligible"], 1)
        self.assertEqual([r["reasons"] for r in result["materials"]], [
            ["unknown-finish"], ["unknown-finish"], ["non-opaque"], ["authored-texture"],
            ["non-triangle-list"], ["deformable"], []])

    def test_render_material_defaults_and_per_primitive_attributes(self):
        mats = self.doc["materials"]
        del mats[0]["pbrMetallicRoughness"]  # GLTFLoader uses 1.
        mats[1]["pbrMetallicRoughness"]["metallicFactor"] = .001
        mats[2]["emissiveFactor"] = [0, 0, .01]
        mats[3]["pbrMetallicRoughness"]["baseColorFactor"] = [1, 1, 1, .5]
        parts = self.doc["meshes"][0]["primitives"]
        parts[4]["attributes"]["COLOR_0"] = 0
        parts[2]["attributes"]["ink"] = 0
        result = self.inspect()
        self.assertEqual([r["reasons"] for r in result["materials"]], [
            ["metallic"], ["metallic"], ["emissive"], ["non-opaque"],
            ["vertex-colors"], ["signed-deck"], []])

    def test_top_threshold_in_final_frame(self):
        parent, child = self.doc["nodes"]
        parent.pop("rotation")
        child.pop("scale")
        parts = self.doc["meshes"][0]["primitives"]
        del parts[1:]

        def slope(y):
            # Local cross = (0, 4, -y). Exactly 4/5 must be accepted.
            data = bytearray(self.data)
            struct.pack_into("<fff", data, 24, 0, y, 4)
            self.data = bytes(data)
            return self.inspect()["primitives"][0]["reasons"]

        self.assertEqual(slope(-3), [])
        self.assertEqual(slope(-3.001), ["not-top"])
        parent["scale"] = [1, 2, 1]
        self.assertEqual(slope(-2), ["not-top"])
        child["scale"] = [1, 1, 2]
        self.assertEqual(slope(-2), [])
        parent["scale"] = [-1, 1, -1]  # Positive determinant, two flipped axes.
        self.assertIn("negative-scale", slope(0))
        parent.pop("scale")
        parent["rotation"] = [math.sqrt(.5), 0, 0, math.sqrt(.5)]
        self.assertEqual(slope(0), ["not-top"])
        child["rotation"] = [-math.sqrt(.5), 0, 0, math.sqrt(.5)]
        self.assertEqual(slope(0), [])

    def test_one_bad_face_preserves_the_whole_primitive(self):
        parts = self.doc["meshes"][0]["primitives"]
        del parts[1:]
        self.doc["materials"][6]["doubleSided"] = True
        self.doc["accessors"][1]["count"] = 6
        data = bytearray(self.data)
        struct.pack_into("<6H", data, 86, 0, 1, 2, 0, 2, 1)
        self.data = bytes(data)
        rejected, = self.inspect()["primitives"]
        self.assertEqual(rejected["triangles"], 2)
        self.assertEqual(rejected["reasons"], ["not-top"])
        struct.pack_into("<fff", data, 24, .5, 0, 0)
        self.data = bytes(data)
        self.assertEqual(self.inspect()["primitives"][0]["reasons"], ["degenerate-face"])

    def test_repeated_deformed_and_unindexed(self):
        for reason, updates in [
            ("gpu-instancing", dict(extensions={"EXT_mesh_gpu_instancing": {"attributes": {"TRANSLATION": 0}}})),
            ("deformable", dict(skin=0)), ("singular-transform", dict(scale=[1, 0, 1]))
        ]:
            self.doc, self.data = mesh()
            self.doc["nodes"][1].update(updates)
            self.assertTrue(all(reason in r["reasons"] for r in self.inspect()["primitives"]))
        self.doc, self.data = mesh()
        self.doc["nodes"].append(dict(name="Another", mesh=0))
        self.doc["nodes"][0]["children"].append(2)
        result = self.inspect()
        self.assertEqual(result["summary"]["blocked"], 14)
        self.assertIn("shared-mesh", result["materials"][0]["reasons"])
        self.assertNotEqual(result["primitives"][0]["boundsM"], result["primitives"][7]["boundsM"])
        self.doc, self.data = mesh()
        self.doc["animations"] = [dict(channels=[dict(target=dict(node=0, path="translation"))])]
        self.assertIn("animated", self.inspect()["primitives"][0]["reasons"])
        del self.doc["animations"]
        self.doc["accessors"][0]["count"] = 3
        self.doc["meshes"][0]["primitives"] = [dict(material=0, attributes={"POSITION": 0})]
        self.assertEqual(self.inspect()["primitives"][0]["reasons"], ["non-indexed"])

    def test_source_address_requires_a_real_index_and_unambiguous_name(self):
        self.data = self.data[:86] + struct.pack("<3H", 0, 0, 2) + self.data[92:]
        result = self.inspect()
        self.assertEqual(result["summary"]["blocked"], 4)
        self.assertEqual(result["primitives"][0]["reasons"], ["degenerate-index"])
        self.doc, self.data = mesh()
        self.doc["accessors"][0]["sparse"] = {"count": 2}
        row = self.inspect()["primitives"][0]
        self.assertFalse(row["eligible"])
        self.assertIsNone(row["boundsM"])
        self.doc, self.data = mesh()
        self.doc["nodes"][0]["name"] = "Steps"
        self.assertIn("ambiguous-node-name", self.inspect()["primitives"][0]["reasons"])

    def test_invalid_references_never_wrap_or_escape_their_view(self):
        for reason, update in [
            ("bounds", lambda doc: doc["bufferViews"][1].update(byteLength=15)),
            ("material index", lambda doc: doc["meshes"][0]["primitives"][0].update(material=-1)),
            ("node", lambda doc: doc["nodes"][1].update(children=[0])),
            ("self-contained", lambda doc: doc["buffers"][0].update(uri="other.bin"))
        ]:
            self.doc, self.data = mesh()
            update(self.doc)
            with self.assertRaisesRegex(ValueError, reason):
                self.inspect()
        self.doc, self.data = mesh()
        self.data = self.data[:-2] + b"\xff\xff"
        with self.assertRaisesRegex(ValueError, "POSITION"):
            self.inspect()
        bad_kit = copy.deepcopy(KIT)
        bad_kit["finishes"][0]["id"] = "path.asphalt"
        with self.assertRaisesRegex(ValueError, "kit"):
            ft.inspect_finishes(self.path, bad_kit)

    def test_existing_huashan_street_and_cli_no_overwrite(self):
        stock = ft.KIT.parents[2]/"public/models/hsapron.glb.gz"
        self.path.write_bytes(gzip.decompress(stock.read_bytes()))
        out = self.path.with_suffix(".json")
        cmd = [sys.executable, "-IB", ft.__file__, str(self.path), "--out", str(out)]
        subprocess.run(cmd, check=True)
        raw = out.read_bytes()
        report = json.loads(raw)
        # The original two mixed street primitives retain their own masks.
        # West court adds two shells and three textured draws to the same GLB.
        engine = ft.KIT.parents[2]
        folder = engine / "content/authoring/huashan"
        card = (folder / "huashan-apron.json.gz").read_bytes()
        site, = (s for s in json.loads((folder / "index.json").read_bytes())["sites"] if s["asset"] == "hsapron")
        self.assertEqual((len(card), hashlib.sha256(card).hexdigest()), (site["bytes"], site["digest"]))
        receipt = json.loads(gzip.decompress(card))
        self.assertEqual(hashlib.sha256(stock.read_bytes()).hexdigest(), site["glbSHA256"])
        self.assertEqual(receipt["glbSHA256"], site["glbSHA256"])
        streets = "tools/gamekit/huashan_streets.py"
        west = "engine/scripts/inspection/hs1113/west.py"
        expected = [("hsapron-streets-9", streets, 0), ("hsapron-streets-10", streets, 0)]
        if (engine.parent / west).is_file():
            expected.extend(("hsapron-hs1113-west-" + part, west, slot)
                            for part, slot in (("0", 0), ("1", 0), ("pavers", 1), ("ceramic", 2), ("groundcover", 3)))
        rows = report["primitives"]
        self.assertEqual([p["node"] for p in rows], [name for name, _, _ in expected])
        self.assertEqual([m["name"] for m in report["materials"]], receipt["materials"])
        for obj, row, (name, source, slot) in zip(receipt["objects"], rows, expected, strict=True):
            self.assertEqual((obj["source"], obj["materials"]), (source, [slot]))
            self.assertEqual(obj["draw"], [dict(node=name, firstFace=0, faces=obj["triangles"])])
            self.assertEqual((row["material"], row["triangles"]), (slot, obj["triangles"]))
            self.assertEqual((row["finish"], row["reasons"]), (None, ["untagged"]))
        self.assertEqual(sum(p["status"] == "untagged" for p in rows[:2]), 2)
        self.assertEqual(report["summary"]["triangles"], site["triangles"])
        self.assertEqual(report["summary"]["untagged"], len(expected))
        self.assertEqual(report["summary"]["eligible"], 0)
        self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
        self.assertEqual(raw, out.read_bytes())


if __name__ == "__main__":
    unittest.main()
