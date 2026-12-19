# SPDX-License-Identifier: MIT
"""Run with python3 -E -S -B src/districts/qilin_south/dorm35_test.py."""
from collections import Counter
import importlib.util
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector


class QilinSouthDorm35(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location('qilin_dorm35_test_mod', HERE / 'dorm35.py')
        cls.mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.mod)
        cls.mesh = MeshCollector()
        cls.mesh.district = 'qilin_south'
        cls.mod.build(cls.mesh)
        status_path = HERE / 'dorm35.json'
        cls.status = json.loads(status_path.read_text(encoding='utf-8')) if status_path.is_file() else None

    def test_site_and_replacement(self):
        site = self.mesh.sites['qilin-south-35']
        self.assertEqual(site['pad'], '1159609635')
        if self.status:
            record = self.status['sites'][0]
            self.assertEqual(record['id'], 'qilin-south-35')
            self.assertEqual(record['replaceIds'], ['1159609635'])
        # 2F–9F and roof must align to 0.000 m with 34栋 and 36栋 in world Z.
        self.assertAlmostEqual(self.mod.UPPER[0] + self.mod.PAD35, 3.42 + self.mod.PAD34, places=5)
        self.assertAlmostEqual(self.mod.ROOF + self.mod.PAD35, 3.42 + 8 * 3.04 + self.mod.PAD34, places=5)

    def test_closed_manifold_parts(self):
        for site in self.mesh.sites.values():
            for part in site['parts']:
                edges = Counter((a, b) for f in part['faces'] for a, b in zip(f, f[1:] + f[:1]))
                self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), part['name'])

    def test_counts_and_bounds(self):
        report = self.mesh.report()[0]
        if self.status:
            self.assertEqual(self.status['localCheck']['shell'], report)
        # Clear of 34栋 (max X ≈ 924.99), 33栋 (max Y ≈ 160.40), and east athletics road (X >= 1003.0).
        self.assertGreater(report['bounds'][0], 933.5)
        self.assertLess(report['bounds'][3], 986.0)
        self.assertGreater(report['bounds'][1], 189.5)
        self.assertLess(report['bounds'][4], 216.0)

        def boxes(label):
            return sum(len(p['verts']) // 8 for p in self.mesh.sites['qilin-south-35']['parts'] if p['name'] == label)

        self.assertEqual(boxes('阳台板'), 8)
        self.assertEqual(boxes('阳台矮墙'), 13 * 8)
        self.assertEqual(boxes('阳台实体分墙'), 6)
        self.assertEqual(boxes('竖向通风井'), 6)
        self.assertEqual(boxes('外机承托挑板'), 13 * 8)
        self.assertEqual(boxes('阳台门铝框'), 2 * 13 * 8)
        self.assertEqual(boxes('灰铝百叶'), 20 * 6 * 8)
        self.assertEqual(boxes('百叶铝折边'), 20 * 6 * 8)
        self.assertEqual(boxes('宿舍门套'), 2 * 10 * 8)
        self.assertEqual(boxes('罐座'), 4)
        self.assertEqual(boxes('连廊楼梯踏板'), 2 * 9 * 8)
        self.assertEqual(boxes('东连廊白实心栏板'), 8)

    def test_zero_3d_overlap_with_dorm36_and_dorm34(self):
        spec36 = importlib.util.spec_from_file_location('qilin_dorm36_ref_mod', HERE / 'dorm36.py')
        mod36 = importlib.util.module_from_spec(spec36)
        spec36.loader.exec_module(mod36)
        m36 = MeshCollector()
        m36.district = 'qilin_south'
        mod36.build(m36)
        l36 = mod36.Local(None, mod36.B36)
        pad36 = mod36.PAD36
        pad35 = self.mod.PAD35

        def to36(v, zshift):
            dx, dy = v[0] - l36.x, v[1] - l36.y
            return (dx * l36.c + dy * l36.s, -dx * l36.s + dy * l36.c, v[2] + zshift)

        boxes36 = []
        for p in m36.sites['qilin-south-36']['parts']:
            pts = [to36(v, pad36) for v in p['verts']]
            us = [q[0] for q in pts]
            vs = [q[1] for q in pts]
            zs = [q[2] for q in pts]
            if max(us) > 55.0 and min(vs) < 3.0:
                boxes36.append((p['name'], min(us), max(us), min(vs), max(vs), min(zs), max(zs)))

        for p in self.mesh.sites['qilin-south-35']['parts']:
            pts = [to36(v, pad35) for v in p['verts']]
            us = [q[0] for q in pts]
            vs = [q[1] for q in pts]
            zs = [q[2] for q in pts]
            if max(vs) < -2.0:
                continue
            for name36, u0, u1, v0, v1, z0, z1 in boxes36:
                overlap = (
                    min(max(us), u1) > max(min(us), u0)
                    and min(max(vs), v1) > max(min(vs), v0)
                    and min(max(zs), z1) > max(min(zs), z0)
                )
                self.assertFalse(overlap, f'35栋 {p["name"]} overlaps 36栋 {name36}')

        # Also verify horizontal separation from 34栋.
        m34 = MeshCollector().add('qilin_south')
        max_x34 = max(v[0] for p in m34.sites['qilin-south-34']['parts'] for v in p['verts'])
        min_x35 = min(v[0] for p in self.mesh.sites['qilin-south-35']['parts'] for v in p['verts'])
        self.assertGreater(min_x35 - max_x34, 8.5)

    def test_bridge_pier_grounding(self):
        local = self.mod.Local(None, self.mod.B35)
        for label, count, min_top in (('西连廊首层柱墩', 8, 0.08), ('东连廊首层柱墩', 8, 0.08)):
            piers = [p for p in self.mesh.sites['qilin-south-35']['parts'] if p['name'] == label]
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
        moves = json.loads((HERE / 'trees35.json').read_text(encoding='utf-8'))
        self.assertEqual(len(moves), 13)
        keys = {(name, idx) for _, name, idx, _, _ in moves}
        self.assertEqual(len(keys), len(moves))
        self.assertEqual(sum('乔木' in name for _, name, _, _, _ in moves), 3)
        self.assertEqual(sum('林下' in name for _, name, _, _, _ in moves), 10)
        # Zero duplicates against existing trees.json / trees32.json / trees36.json
        prior = set()
        for fn in ('trees.json', 'trees32.json', 'trees36.json'):
            for _, name, idx, _, _ in json.loads((HERE / fn).read_text(encoding='utf-8')):
                prior.add((name, idx))
        self.assertEqual(keys & prior, set())
        for zone, name, idx, old, new in moves:
            self.assertEqual(zone, 'qilin_south')
            self.assertEqual(len(old), 2)
            self.assertEqual(len(new), 3)
            dist2 = (old[0] - new[0]) ** 2 + (old[1] - new[1]) ** 2
            self.assertGreater(dist2, 10.0)
            self.assertLess(dist2, 64.0)


if __name__ == '__main__':
    unittest.main()
