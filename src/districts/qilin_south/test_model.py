# SPDX-License-Identifier: MIT
"""Run with python -B src/districts/qilin_south/test_model.py."""
from collections import Counter
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from scene import MeshCollector


class QilinSouth(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mesh = MeshCollector().add('qilin_south')
        cls.status = json.loads((HERE / 'status.json').read_text(encoding='utf-8'))

    def test_replacements(self):
        records = {s['id']: s for s in self.status['sites']}
        for name, pad in [('qilin-south-33', '1159609641'), ('qilin-south-34', '1159609639')]:
            self.assertEqual(self.mesh.sites[name]['pad'], pad)
            self.assertEqual(records[name]['replaceIds'], [pad])

    def test_closed_parts(self):
        for site in self.mesh.sites.values():
            for part in site['parts']:
                edges = Counter((a, b) for f in part['faces'] for a, b in zip(f, f[1:] + f[:1]))
                self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), part['name'])

    def test_bays_and_clearance(self):
        report = {r['id']: r for r in self.mesh.report()}
        expected = self.status['localCheck']
        self.assertEqual(expected['shell'], report)
        self.assertEqual(expected['totalShellTriangles'], sum(r['triangles'] for r in report.values()))
        self.assertGreater(report['qilin-south-33']['bounds'][1] - 133.4666, .25)
        self.assertGreater(215.0 - report['qilin-south-34']['bounds'][4], 9.)
        def boxes(site, label):
            return sum(len(p['verts']) // 8 for p in self.mesh.sites[site]['parts'] if p['name'] == label)
        self.assertEqual(boxes('qilin-south-34', '阳台板'), 8)
        self.assertEqual(boxes('qilin-south-34', '阳台矮墙'), 13 * 8)
        self.assertEqual(boxes('qilin-south-34', '阳台实体分墙'), 6)
        self.assertEqual(boxes('qilin-south-34', '竖向通风井'), 6)
        self.assertEqual(boxes('qilin-south-33', '通长外廊板'), 8)
        self.assertEqual(boxes('qilin-south-33', '宿舍门套'), 2 * 5 * 8)
        self.assertEqual(boxes('qilin-south-33', '横廊楼梯踏板'), 2 * 9 * 8)
        self.assertEqual(boxes('qilin-south-34', '阳台门铝框'), 2 * 13 * 8)
        self.assertEqual(boxes('qilin-south-34', '百叶铝折边'), 20 * 6 * 8)
        self.assertEqual(boxes('qilin-south-34', '外机承托挑板'), 13 * 8)




    def test_canopy_supports(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location('qilin_shell_checks', HERE / 'model.py')
        model = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(model)
        for sid, anchor, label, expected in (
                ('qilin-south-33', model.B33, '廊棚柱脚水泥台', 4),
                ('qilin-south-34', model.B34, '雨棚混凝土柱墩', 10)):
            local = model.Local(None, anchor)
            piers = [p for p in self.mesh.sites[sid]['parts'] if p['name'] == label]
            points = [q for p in piers for q in p['verts']]
            self.assertEqual(len(points), 8*expected)
            for i, (x, y, z) in enumerate(points):
                u = (x-local.x)*local.c + (y-local.y)*local.s
                v = -(x-local.x)*local.s + (y-local.y)*local.c
                gap = z-model.grade(local, u, v)
                if i % 8 < 4:
                    self.assertLess(gap, -.12)
                else:
                    self.assertGreater(gap, .05)

    def test_planting_edits(self):
        moves = json.loads((HERE / 'trees.json').read_text())
        self.assertEqual(len(moves), 13)
        self.assertEqual(len({(name, idx) for _,name,idx,_,_ in moves}), len(moves))
        self.assertEqual(sum('乔木' in name for _,name,_,_,_ in moves), 8)
        self.assertNotIn(('全域 · 乔木 1',1490), [(name, idx) for _,name,idx,_,_ in moves])
        for zone, name, idx, old, new in moves:
            self.assertEqual(zone, 'qilin_south')
            self.assertEqual(len(old), 2)
            self.assertEqual(len(new), 3)
            self.assertLess((old[0]-new[0])**2 + (old[1]-new[1])**2, 36.)


if __name__ == '__main__':
    unittest.main()
