# SPDX-License-Identifier: MIT
"""Compare both rasterizers' common mesh input with the signed TS-011 stones."""
import gzip
import hashlib
import json
import sys
import unittest
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts/inspection/sitefit'))
from fixed import Model, read
from overflight import Plate, plaza_edits


class PlazaCapture(unittest.TestCase):
    def setUp(self):
        source = read(ROOT / 'content/packs/campus.taishan.json')
        key = 'huijinggate'
        owner, = [row for row in source['entities'] if row.get('view', {}).get('asset') == key]
        path = source['models'][key]
        data = (ROOT / 'public' / path).read_bytes()
        self.model = Model(dict(asset=key, path=path, origins=[owner['p']],
                                bytes=len(data), rawBytes=len(gzip.decompress(data)),
                                sha256=hashlib.sha256(data).hexdigest()), ROOT)
        self.edits = read(ROOT / 'src/view/grounds/huijingPits.json')
        table = json.dumps(self.edits, sort_keys=True, ensure_ascii=False, separators=(',', ':'))
        self.stamp = dict(huijingPits=hashlib.sha256(table.encode()).hexdigest())

    def test_gate_hash_and_stale_recipe(self):
        for projection in ({}, dict(huijingPits='0'*64)):
            with self.assertRaisesRegex(ValueError, 'Stale plaza capture'):
                plaza_edits(self.model, projection)
        self.model.row['sha256'] = '0'*64
        self.assertIsNone(plaza_edits(self.model, {}))
        with self.assertRaisesRegex(ValueError, 'Stale plaza asset'):
            plaza_edits(self.model, self.stamp)

    def test_whole_and_cropped_plates_receive_same_corners_and_uv(self):
        part, = [p for p in self.model.parts() if p.node.get('name') == self.edits['part']]
        rows = np.asarray(self.edits['rows'])
        xyz = part.local.astype('f4')
        uv = part.attrib('TEXCOORD_0').astype('f4')
        np.testing.assert_allclose(xyz[rows[:, 0]].astype(float)*1e6, rows[:, 1:4], rtol=0, atol=.501)
        xyz[rows[:, 0]] = rows[:, 4:7]*1e-6
        uv[rows[:, 0]] = rows[:, 7:]*1e-6
        a, b = part.matrix
        world = (xyz @ a.astype('f4').transpose(0, 2, 1) + b[:, None, :].astype('f4'))[0]
        for frame in [None, [956, 650, 992, 723]]:
            plate = Plate.__new__(Plate)
            plate.window, plate.projection, plate.grades = frame, self.stamp, {}
            found = []
            def check(tri, ink, coords, texture):
                if len(tri) == len(part.index):
                    np.testing.assert_array_equal(tri, world[part.index])
                    np.testing.assert_array_equal(coords, uv[part.index])
                    found.append(len(tri))
            plate.draw = check
            plate.include(self.model)
            self.assertEqual(found, [self.edits['triangles']])


if __name__ == '__main__':
    unittest.main()
