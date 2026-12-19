# SPDX-License-Identifier: MIT
"""Run with python3 -E -S -B src/districts/qilin_south/dorm32_test.py."""
from collections import Counter
import importlib.util
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector


class QilinSouthDorm32(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('qilin_dorm32_test_mod', HERE / 'dorm32.py')
        cls.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.mod)
        cls.mesh = MeshCollector()
        cls.mesh.district = 'qilin_south'
        cls.mod.build(cls.mesh)
        cls.status = json.loads((HERE / 'dorm32.json').read_text(encoding='utf-8'))

    def test_site_and_replacement(self):
        site = self.mesh.sites['qilin-south-32']
        self.assertEqual(site['pad'], '1159609637')
        record = self.status['sites'][0]
        self.assertEqual(record['id'], 'qilin-south-32')
        self.assertEqual(record['replaceIds'], ['1159609637'])
        self.assertAlmostEqual(self.mod.UPPER[0] + self.mod.PAD32, 3.42 + self.mod.PAD33, places=5)

    def test_closed_manifold_parts(self):
        for site in self.mesh.sites.values():
            for part in site['parts']:
                edges = Counter((a, b) for f in part['faces'] for a, b in zip(f, f[1:] + f[:1]))
                self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), part['name'])

    def test_counts_and_bounds(self):
        report = self.mesh.report()[0]
        self.assertEqual(self.status['localCheck']['shell'], report)
        # Clear of 31栋 (max Y = 107.142), 33栋 south wall (Y = 146.079), and east road (X >= 985).
        self.assertGreater(report['bounds'][1] - 107.142, 11.0)
        self.assertGreater(146.079 - report['bounds'][4], 0.10)
        self.assertLess(report['bounds'][3], 984.5)

        def boxes(label):
            return sum(len(p['verts']) // 8 for p in self.mesh.sites['qilin-south-32']['parts'] if p['name'] == label)

        self.assertEqual(boxes('阳台板'), 8)
        self.assertEqual(boxes('阳台矮墙'), 21 * 8)
        self.assertEqual(boxes('阳台实体分墙'), 10)
        self.assertEqual(boxes('竖向通风井'), 10)
        self.assertEqual(boxes('外机承托挑板'), 21 * 8)
        self.assertEqual(boxes('阳台门铝框'), 2 * 21 * 8)
        self.assertEqual(boxes('宿舍门套'), 2 * 10 * 8)
        self.assertEqual(boxes('罐座'), 5)
        self.assertEqual(boxes('核心筒方格暗腔'), 9 * 8)

    def test_east_bridge_pier_grounding(self):
        local = self.mod.Local(None, self.mod.B32)
        piers = [p for p in self.mesh.sites['qilin-south-32']['parts'] if p['name'] == '东连廊首层柱墩']
        pts = [q for p in piers for q in p['verts']]
        self.assertEqual(len(pts), 8 * 8)
        for i, (x, y, z) in enumerate(pts):
            u = (x - local.x) * local.c + (y - local.y) * local.s
            v = -(x - local.x) * local.s + (y - local.y) * local.c
            gap = z - self.mod.grade(local, u, v)
            if i % 8 < 4:
                self.assertLess(gap, -0.40)
            else:
                self.assertGreater(gap, 0.10)

    def test_tree_relocation_record(self):
        moves = json.loads((HERE / 'trees32.json').read_text(encoding='utf-8'))
        self.assertEqual(len(moves), 1)
        zone, name, idx, old, new = moves[0]
        self.assertEqual(zone, 'qilin_south')
        self.assertEqual((name, idx), ('全域 · 乔木 2', 1519))
        self.assertEqual(len(old), 2)
        self.assertEqual(len(new), 3)
        self.assertGreater((old[0] - new[0]) ** 2 + (old[1] - new[1]) ** 2, 25.0)


if __name__ == '__main__':
    unittest.main()
