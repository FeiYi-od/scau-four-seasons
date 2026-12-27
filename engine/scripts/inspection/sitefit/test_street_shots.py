# SPDX-License-Identifier: MIT
"""Street acceptance controls. No browser or installed map required."""
import json
import tempfile
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

import numpy as np
from PIL import Image
import street_shots_join as join
from street_shots import GLB, MARKS, ROAD, VIEWS, capture, compare, signature, window


def samples():
    frames = {}
    for tag, *_, rays in json.loads(VIEWS.read_bytes()):
        group = []
        for i, ref in enumerate(rays):
            mark = (tag, i) in MARKS
            if len(ref) == 5:
                hit = {"tile": dict(zip(["page", "chunk", "sourceFace"], ref[2:])),
                       "paint": 0 if tag == "walk" else 5}
                hit["tile"].update(revision="a"*40, level=0, fragment=7)
                material = "ShaderMaterial"
            else:
                source, face = GLB[tag][i]
                hit = {"asset": "model", "node": "part", "face": 99}
                hit["sourceAddress"] = dict(asset="model", node="part", sourceId=source, face=face,
                                            sha256="b"*64, nodeIndex=3, mesh=4, primitive=0)
                material = "glass" if tag == "pane" else "paint" if mark else "Huashan"
            light = 45 if tag == "shade" and i == 1 else 120
            group.append(dict(address=signature(hit, tag, i, ref), entity="site", draw=99,
                              material=material, point=[1, 2, 3], light=light, rgb=[light]*3, grain=4))
        frames[tag] = {"samples": group}
    return {"size": [844, 390], "frames": frames, "sky": []}


class StreetTest(unittest.TestCase):
    def setUp(self):
        self.before = samples()
        self.before["sky"].append(["shade", 447, 105, 3])
        self.after = samples()
        for tag, frame in self.after["frames"].items():
            for index, row in enumerate(frame["samples"]):
                if "sourceId" in row["address"] and tag != "pane" and (tag, index) not in MARKS:
                    row.update(material=ROAD, draw=6)

    def row(self, tag, i=0):
        return self.after["frames"][tag]["samples"][i]

    def issues(self):
        return compare(self.before, self.after)["issues"]

    def test_partition_changes_draw_but_never_primitive(self):
        self.assertEqual(self.issues(), [])
        self.row("bank")["address"]["face"] += 1
        self.assertIn("bank/0 changed source", self.issues())
        self.assertIn("bank-far switched source", self.issues())

    def test_draw_index_cannot_impersonate_source(self):
        p = self.row("bridge-east")["address"]
        draw = p.pop("face")
        with self.assertRaisesRegex(ValueError, "GLB source"):
            signature(dict(asset="model", node="part", sourceAddress=p, face=draw), "bridge-east", 0, [585, 138])
        with self.assertRaisesRegex(ValueError, "WSP address"):
            signature({"tile": {"page": "x", "chunk": 1, "sourceFace": 21}, "paint": 5},
                      "shade", 0, [0, 0, "x", 1, 22])

    def test_glass_and_both_paints_are_protected(self):
        for tag, i in [("pane", 0), ("bridge-east", 2), ("bridge-east", 3), ("bridge-west", 2)]:
            self.row(tag, i)["material"] = ROAD
            self.assertIn(f"{tag}/{i} lost glass or paint", self.issues())

    def test_no_grandfathered_sky_or_vertical_offset(self):
        self.after["sky"] = self.before["sky"]
        self.row("bridge-west")["point"][1] += .02
        self.assertIn("sky through ground", self.issues())
        self.assertIn("bridge-west/0 moved surface", self.issues())

    def test_similar_luminance_alone_cannot_pass(self):
        self.row("lane")["grain"] = 0
        self.row("lake")["material"] = "Huashan"
        self.row("bridge-far")["rgb"] = [60, 137, 130]
        self.assertIn("lane uneven or missing grain", self.issues())
        self.assertIn("lake/0 unconnected asphalt", self.issues())
        self.assertIn("bridge-far colour discontinuity", self.issues())

    def test_control_shadow_must_survive(self):
        self.row("shade", 1).update(light=119, rgb=[119]*3)
        self.assertIn("tree shadow or sunlit control", self.issues())

    def test_flat_fill_and_gravel_have_different_texture(self):
        flat = np.full((390, 844, 3), 100, dtype=np.uint8)
        chips = flat.copy()
        chips[::2] += 9
        chips[1::2] -= 9
        self.assertEqual(window(flat, 422, 194)["grain"], 0)
        self.assertGreater(window(chips, 422, 194)["grain"], 5)

    def test_mismatched_device_rejected(self):
        other = deepcopy(self.after)
        other["size"] = [1344, 840]
        with self.assertRaisesRegex(ValueError, "device"):
            compare(self.before, other)

    def test_overlay_never_borrows_an_original_ordinal(self):
        hit = {"asset": "model", "node": "part", "face": 77}
        source = self.row("bridge-east", 2)["address"]
        hit["sourceAddress"] = source
        source["sourceId"] = "Paint.Amber"
        with self.assertRaisesRegex(ValueError, "fitted amber"):
            signature(hit, "bridge-east", 2, [523, 247], moved=True)
        del source["face"]
        with self.assertRaisesRegex(ValueError, "--join"):
            signature(hit, "bridge-east", 2, [523, 247])
        self.assertEqual(signature(hit, "bridge-east", 2, [523, 247], moved=True), source)
        with self.assertRaisesRegex(ValueError, "GLB source"):
            signature(hit, "bridge-west", 2, [325, 212], moved=True)

    def test_white_anchor_follows_the_same_triangle_and_camera(self):
        # Measured b2cbed16 ray, expressed on the signed raw triangle.
        original = np.array([[557.690002, 3.288672, 481.288300], [557.888489, 3.286725, 481.285919],
                             [557.888489, 3.286511, 481.072937]])
        point = [557.879722, 3.286704, 481.179371]
        spec = json.loads(join.BOOK.read_bytes())
        rows = {i: (coords[:3], coords[3:]) for i, *coords in spec["parts"][1]["moves"]}
        old, new = np.array([rows[i] for i in [2266, 2267, 2268]]).transpose(1, 0, 2)*1e-6 + [433, 0, 482]
        self.assertTrue(np.allclose(old, original, rtol=0, atol=1e-6))
        self.assertTrue(join.inside(original, point))
        self.assertFalse(join.inside(new, point))
        pose = json.loads(join.SUPPLEMENT.read_bytes())[0]
        moved = join.weights(original, point) @ new
        self.assertEqual(np.rint(join.screen(pose, moved)).tolist(), pose[6][12])
        self.assertEqual(np.rint(join.screen(pose, point)).tolist(), pose[6][23])

    def test_signed_ribbons_reject_wrong_line_or_wrong_height(self):
        north, south = json.loads(join.BOOK.read_bytes())["parts"][1]["families"][0]["strips"]
        origin = [433, 0, 482]
        point = np.array([557.879379, 3.284788, 481.178264])
        self.assertTrue(join.ribbon(south, origin, point))
        self.assertFalse(join.ribbon(north, origin, point))
        self.assertFalse(join.ribbon(south, origin, point+[0, .001, 0]))
        with self.assertRaisesRegex(ValueError, "amber"):
            join.swatch({"rgb": [227, 224, 216]}, True)
        with self.assertRaisesRegex(ValueError, "white"):
            join.swatch({"rgb": [231, 199, 98]}, False)

    def test_crease_does_not_clear_a_tinted_or_missing_lane(self):
        pose = json.loads(join.SUPPLEMENT.read_bytes())[1]
        flat = np.array([[-1161.44897, -2.81584, -407.26331], [-1161.35425, -2.81755, -406.67798],
                         [-1160.68628, -2.80799, -407.3978]])
        self.assertTrue(join.covers(flat, [[744, 447]], pose))
        self.assertFalse(join.covers(flat, [[744, 447], [768, 447]], pose))
        amber = self.row("bridge-east", 2)
        white = deepcopy(amber)
        del amber["address"]["face"]
        amber["address"]["sourceId"] = "Paint.Amber"
        proof = {"paint": {"transfer": white["point"], "white": white, "amber": amber, "pixelMetres": .007},
                 "lake": {"before": {"edge": 13, "adjusted": 14}, "after": {"edge": 3, "adjusted": 8}}}
        self.assertTrue(compare(self.before, self.after, proof)["accepted"])
        for key in ("adjusted", "edge"):
            bad = deepcopy(proof)
            bad["lake"]["after"][key] = 20
            self.assertIn(f"lake {key} colour discontinuity", compare(self.before, self.after, bad)["issues"])
        self.row("lake", 1)["grain"] = 0
        self.assertIn("lake uneven or missing grain", compare(self.before, self.after, proof)["issues"])

    def test_paired_png_and_camera_required(self):
        pose = next(q for q in json.loads(VIEWS.read_bytes()) if q[0] == "survey")
        rays = []
        for i, ref in enumerate(pose[6]):
            hit = {"point": pose[2], "distance": 0, "paint": 5, "material": "ShaderMaterial",
                   "tile": self.row("survey", i)["address"]}
            rays.append({"reference": ref, "x": ref[0], "y": ref[1], "layers": [hit]})
        frame = {"width": 1344, "height": 840, "invalid": False, "stillChanged": 0, "hits": [], "mean": 100,
                 "ground": {"pose": pose, "rays": rays, "gaps": [], "version": "survey"}}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            views = root / "views.json"
            views.write_text(json.dumps([pose]))
            log = root / "wobble.json"
            log.write_text(json.dumps({"errors": [], "out": {"survey": frame}}))
            with patch("street_shots.VIEWS", views):
                Image.new("RGB", (1344, 840), (100, 100, 100)).save(root / "survey.png")
                self.assertEqual(capture(root)["size"], (1344, 840))
                frame["mean"] = 10
                log.write_text(json.dumps({"errors": [], "out": {"survey": frame}}))
                with self.assertRaisesRegex(ValueError, "stale frame"):
                    capture(root)
                del frame["hits"]
                log.write_text(json.dumps({"errors": [], "out": {"survey": frame}}))
                with self.assertRaisesRegex(ValueError, "camera or sources"):
                    capture(root)


if __name__ == "__main__":
    unittest.main()
