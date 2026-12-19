# SPDX-License-Identifier: MIT
"""Unit checks for Zhuyuan Hotel Lakeside East Wing (lakeside.py)."""
from collections import Counter
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from center import lakeside
from scene import MeshCollector


class ZhuyuanEast(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = 'center'
        lakeside.build(cls.m)
        cls.site = cls.m.sites['center-zhuyuan-east']
        cls.groups = cls.site['parts']
        cls.meta = json.loads((HERE / 'lakeside.json').read_text(encoding='utf-8'))

    def parts(self, word):
        return [p for p in self.groups if word in p['name']]

    def test_no_duplicate_faces_or_orphan_verts(self):
        seen = set()
        for p in self.groups:
            pts = [tuple(round(c, 5) for c in pt) for pt in p['verts']]
            used = set()
            for face in p['faces']:
                key = tuple(sorted(pts[i] for i in face))
                self.assertNotIn(key, seen, p['name'])
                seen.add(key)
                used.update(face)
            self.assertEqual(len(used), len(pts), p['name'])

    def test_roof_inscription_manifold_and_order(self):
        expected = ['竹', '園', '賓', '館']
        xs = []
        for ch in expected:
            poly, = self.parts('屋顶金字 · ' + ch)
            xs.append(sum(v[0] for v in poly['verts']) / len(poly['verts']))
            edges = Counter()
            for f in poly['faces']:
                for i, j in zip(f, f[1:] + f[:1]):
                    edges[i, j] += 1
            self.assertTrue(all(n == edges[j, i] == 1 for (i, j), n in edges.items()), ch)
        # Seen from north (+Y), left-to-right is East (+X) to West (-X) -> strictly descending X
        self.assertEqual(xs, sorted(xs, reverse=True))

    def test_observed_photo_features(self):
        # East 3F grid wing: 2 stories of louvers, windows, mint panels
        self.assertTrue(self.parts('东翼 · 满幅百叶'))
        self.assertTrue(self.parts('东翼 · 浅绿饰板'))
        self.assertTrue(self.parts('东翼 · 格构深窗'))
        # West 3F recessed wing: 5 windows on 3F + cat-ladder + rain hood + exterior stair
        win3 = self.parts('西翼 · 三层白框窗 · 推拉窗玻璃')
        self.assertEqual(sum(len(p['verts']) // 8 for p in win3), 10)  # 5 windows * 2 sashes
        self.assertTrue(self.parts('西翼 · 外墙爬梯'))
        self.assertTrue(self.parts('西翼 · 西门挑板雨棚'))
        self.assertTrue(self.parts('西翼 · 外梯石踏步'))
        self.assertTrue(self.parts('西翼 · 外梯整片栏墙'))
        self.assertTrue(self.parts('西翼 · 落地石阶'))
        # Verify cat-ladder is cleanly clear of doorway rain hood (no Z/Y collision)
        c, s = math.cos(-lakeside.ANGLE), math.sin(-lakeside.ANGLE)
        x0, y0 = lakeside.ANCHOR
        def to_local_y(verts):
            return [(vx - x0) * s + (vy - y0) * c for vx, vy, _ in verts]
        lad_y = to_local_y([v for p in self.parts('西翼 · 外墙爬梯') for v in p['verts']])
        hood_y = to_local_y([v for p in self.parts('西翼 · 西门挑板雨棚') for v in p['verts']])
        self.assertLess(max(lad_y), min(hood_y))
        # Verify exterior stair landing stays cleanly south of 滨湖西段 rear wall (Y = 10.65)
        stair_y = to_local_y([v for p in self.parts('西翼 · 落地石阶') for v in p['verts']])
        west_y = to_local_y([v for p in self.parts('滨湖西段 · 后侧墙体') for v in p['verts']])
        self.assertLess(max(stair_y), min(west_y) - 0.5)
        # Curved canopy shell is closed manifold
        canopy, = self.parts('弧棚 · 透光弧形顶板')
        edges = Counter()
        for f in canopy['faces']:
            for i, j in zip(f, f[1:] + f[:1]):
                edges[i, j] += 1
        self.assertTrue(all(n == edges[j, i] == 1 for (i, j), n in edges.items()))
        # Hollow exhaust fan shroud is closed manifold ring (no solid end cap)
        shroud, = self.parts('滨湖矮楼 · 排风扇外圈')
        s_edges = Counter()
        for f in shroud['faces']:
            for i, j in zip(f, f[1:] + f[:1]):
                s_edges[i, j] += 1
        self.assertTrue(all(n == s_edges[j, i] == 1 for (i, j), n in s_edges.items()))
        # Lakeside pavilion: circular exhaust fan, rooftop clerestory monitor, 3 chimney piers, mint wing
        self.assertTrue(self.parts('滨湖矮楼 · 排风扇外圈'))
        self.assertTrue(self.parts('屋顶夹层 · 暗色高窗'))
        self.assertTrue(self.parts('屋顶竖墩 · 高排风烟道'))
        self.assertTrue(self.parts('滨湖西段 · 浅绿磨砂玻'))
        self.assertTrue(self.parts('滨湖东段 · 小红坡雨棚'))

    def test_footprint_and_metadata_alignment(self):
        rep = self.m.report()[0]
        x0, y0, z0, x1, y1, z1 = rep['bounds']
        # Must stay closely aligned with EAB 03148d54 (-200.55..-163.21, -259.53..-224.91)
        self.assertGreater(x0, -203.0)
        self.assertLess(x1, -161.0)
        self.assertGreater(y0, -261.0)
        self.assertLess(y1, -223.0)
        self.assertLess(z0, -1.5)
        self.assertGreater(z1, 12.0)

        row, = self.meta['sites']
        self.assertEqual(row['id'], self.site['id'])
        self.assertEqual(row['ids'], [lakeside.PAD_ID])
        self.assertEqual(list(self.site['xy']), row['xy'])
        names = row['replaceNames']
        self.assertEqual(len(set(names)), 3)
        self.assertTrue(all('湖畔东翼' in n or '露台与弧形雨棚' in n for n in names))
        self.assertFalse(any('南排' in n or '湖畔西翼' in n or '水面' in n for n in names))


if __name__ == '__main__':
    unittest.main()
