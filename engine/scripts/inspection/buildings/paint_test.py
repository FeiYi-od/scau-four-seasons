# SPDX-License-Identifier: MIT
"""Check Blender fallbacks against the actual compiled campus batches."""
import gzip
import json
from pathlib import Path
import struct
import sys
import unittest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT / p) for p in ("scripts", "scripts/campus", "scripts/inspection")]
from inspection.buildings.paint import procedural_colours
from inspection.buildings.source import read


def inflate(path):
    return gzip.decompress((ROOT / path).read_bytes())


class ProceduralColours(unittest.TestCase):
    def test_only_reviewed_colourless_materials(self):
        mat = dict(name="tile", pbrMetallicRoughness={})
        spec = dict(glb={"sha256": "g"}, blend={"sha256": "b"})
        self.assertEqual(procedural_colours(spec, [mat]), {})
        rgb = [.8, .2, 0]
        card = dict(blend="b", glb="g", linearRGB={"tile": rgb})
        spec["proceduralColours"] = card
        self.assertEqual(procedural_colours(spec, [mat]), {0: rgb})
        for other in ([], [mat, mat], [dict(mat, name="old")],
                      [dict(mat, pbrMetallicRoughness={"baseColorTexture": {"index": 0}})],
                      [dict(mat, pbrMetallicRoughness={"baseColorFactor": [0, 0, 0, 1]})]):
            with self.assertRaises(ValueError):
                procedural_colours(spec, other)
        for bad in (dict(glb="changed"), dict(blend="changed"), dict(linearRGB={}),
                    *[dict(linearRGB={"tile": v}) for v in
                      ([.3, .4], [True, .5, 0], [4, 0, 0], [0, 0, float("nan")])]):
            with self.assertRaises(ValueError):
                procedural_colours(dict(spec, proceduralColours={**card, **bad}), [mat])

    def test_batches_keep_their_source_tints(self):
        for file in sorted((HERE / "sites").glob("*.json")):
            site = read(file)
            if "proceduralColours" not in site:
                continue
            colours = site["proceduralColours"]["linearRGB"]
            refs = json.loads(inflate(f'content/authoring/districts/{site["site"]}.json.gz'))
            blob = inflate(f'public/models/{site["asset"]}.glb.gz')
            doc = json.loads(blob[20:20+struct.unpack_from("<I", blob, 12)[0]])
            painted = set()
            for mesh in doc["meshes"]:
                for part in mesh["primitives"]:
                    if "COLOR_0" in part["attributes"]:
                        painted.add(part["material"])
            by_name = {m["name"]: m for i, m in enumerate(doc["materials"]) if i not in painted}
            seen = set()
            for obj in refs["objects"]:
                label = refs["materials"][obj["materials"][0]]
                if label not in colours:
                    continue
                for draw in obj["draw"]:
                    mat = by_name.get(draw["node"])
                    if not mat or "wushanFinish" in mat.get("extras", {}):
                        continue
                    self.assertEqual(mat["pbrMetallicRoughness"]["baseColorFactor"][:3],
                                     colours[label], (file.name, label))
                    seen.add(label)
            self.assertEqual(seen, set(colours), file.name)


if __name__ == "__main__":
    unittest.main()
