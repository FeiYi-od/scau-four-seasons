# SPDX-License-Identifier: MIT
"""Run with python3 -E -S -B src/districts/qilin_south/dorm36_test.py."""
from collections import Counter
import importlib.util
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector


class QilinSouthDorm36(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('qilin_dorm36_test_mod', HERE / 'dorm36.py')
        cls.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.mod)
        cls.mesh = MeshCollector()
        cls.mesh.district = 'qilin_south'
        cls.mod.build(cls.mesh)
        cls.status = json.loads((HERE / 'dorm36.json').read_text(encoding='utf-8'))

    def test_site_and_replacement(self):
        site = self.mesh.sites['qilin-south-36']
        self.assertEqual(site['pad'], '1159609640')
        record = self.status['sites'][0]
        self.assertEqual(record['id'], 'qilin-south-36')
        self.assertEqual(record['replaceIds'], ['1159609640'])
        # 2F–9F and roof must align to 0.000 m with 34栋 in world Z.
        self.assertAlmostEqual(self.mod.UPPER[0] + self.mod.PAD36, 3.42 + self.mod.PAD34, places=5)
        self.assertAlmostEqual(self.mod.ROOF + self.mod.PAD36, 3.42 + 8 * 3.04 + self.mod.PAD34, places=5)

    def test_closed_manifold_parts(self):
        for site in self.mesh.sites.values():
            for part in site['parts']:
                edges = Counter((a, b) for f in part['faces'] for a, b in zip(f, f[1:] + f[:1]))
                self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), part['name'])

    def test_counts_and_bounds(self):
        report = self.mesh.report()[0]
        self.assertEqual(self.status['localCheck']['shell'], report)
        # Clear of north road (Y >= 235), east road (X >= 1000), and 35栋 (max Y = 202.905 on east half).
        self.assertLess(report['bounds'][4], 228.5)
        self.assertLess(report['bounds'][3], 985.0)
        east_ys = [
            v[1]
            for p in self.mesh.sites['qilin-south-36']['parts']
            for v in p['verts']
            if v[0] > 930.0
        ]
        self.assertGreater(min(east_ys) - 202.905, 11.0)

        def boxes(label):
            return sum(len(p['verts']) // 8 for p in self.mesh.sites['qilin-south-36']['parts'] if p['name'] == label)

        self.assertEqual(boxes('阳台板'), 8)
        self.assertEqual(boxes('阳台矮墙'), 33 * 8)
        self.assertEqual(boxes('阳台实体分墙'), 16)
        self.assertEqual(boxes('竖向通风井'), 16)
        self.assertEqual(boxes('外机承托挑板'), 33 * 8)
        self.assertEqual(boxes('阳台门铝框'), 2 * 33 * 8)
        self.assertEqual(boxes('灰铝百叶'), 20 * 16 * 8)
        self.assertEqual(boxes('百叶铝折边'), 20 * 16 * 8)
        self.assertEqual(boxes('宿舍门套'), 2 * 10 * 8)
        self.assertEqual(boxes('罐座'), 8)
        self.assertEqual(boxes('连廊楼梯踏板'), 2 * 9 * 8)
        self.assertEqual(boxes('西连廊白实心栏板'), 8)

    def test_zero_3d_overlap_with_dorm34(self):
        spec34 = importlib.util.spec_from_file_location('qilin_dorm34_ref_mod', HERE / 'model.py')
        mod34 = importlib.util.module_from_spec(spec34)
        spec34.loader.exec_module(mod34)
        m34 = MeshCollector().add('qilin_south')
        l34 = mod34.Local(None, mod34.B34)
        pad34 = self.mod.PAD34
        pad36 = self.mod.PAD36

        def to34(v, zshift):
            dx, dy = v[0] - l34.x, v[1] - l34.y
            return (dx * l34.c + dy * l34.s, -dx * l34.s + dy * l34.c, v[2] + zshift)

        boxes34 = []
        for p in m34.sites['qilin-south-34']['parts']:
            pts = [to34(v, pad34) for v in p['verts']]
            us = [q[0] for q in pts]
            vs = [q[1] for q in pts]
            zs = [q[2] for q in pts]
            if max(vs) > 10.0:
                boxes34.append((p['name'], min(us), max(us), min(vs), max(vs), min(zs), max(zs)))

        for p in self.mesh.sites['qilin-south-36']['parts']:
            pts = [to34(v, pad36) for v in p['verts']]
            us = [q[0] for q in pts]
            vs = [q[1] for q in pts]
            zs = [q[2] for q in pts]
            for name34, u0, u1, v0, v1, z0, z1 in boxes34:
                overlap = (
                    min(max(us), u1) > max(min(us), u0)
                    and min(max(vs), v1) > max(min(vs), v0)
                    and min(max(zs), z1) > max(min(zs), z0)
                )
                self.assertFalse(overlap, f'36栋 {p["name"]} overlaps 34栋 {name34}')

    def test_bridge_pier_grounding(self):
        local = self.mod.Local(None, self.mod.B36)
        for label, count, min_top in (('东连廊首层柱墩', 8, 0.05), ('西连廊棚柱墩', 4, 0.10)):
            piers = [p for p in self.mesh.sites['qilin-south-36']['parts'] if p['name'] == label]
            pts = [q for p in piers for q in p['verts']]
            self.assertEqual(len(pts), count * 8)
            for i, (x, y, z) in enumerate(pts):
                u = (x - local.x) * local.c + (y - local.y) * local.s
                v = -(x - local.x) * local.s + (y - local.y) * local.c
                gap = z - self.mod.grade(local, u, v)
                if i % 8 < 4:
                    self.assertLess(gap, -0.45, f'{label} bottom not buried')
                else:
                    self.assertGreater(gap, min_top, f'{label} top below grade')

    def test_tree_relocation_record(self):
        moves = json.loads((HERE / 'trees36.json').read_text(encoding='utf-8'))
        self.assertEqual(len(moves), 11)
        self.assertEqual(len({(name, idx) for _, name, idx, _, _ in moves}), len(moves))
        self.assertEqual(sum('乔木' in name for _, name, _, _, _ in moves), 4)
        self.assertEqual(sum('林下' in name for _, name, _, _, _ in moves), 7)
        for zone, name, idx, old, new in moves:
            self.assertEqual(zone, 'qilin_south')
            self.assertEqual(len(old), 2)
            self.assertEqual(len(new), 3)
            dist2 = (old[0] - new[0]) ** 2 + (old[1] - new[1]) ** 2
            self.assertGreater(dist2, 10.0)
            self.assertLess(dist2, 100.0)


if __name__ == '__main__':
    unittest.main()
