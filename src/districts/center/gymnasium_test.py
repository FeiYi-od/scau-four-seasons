# SPDX-License-Identifier: MIT
"""Unit checks for Tianjiabing Comprehensive Training Gymnasium (gymnasium.py)."""
from collections import Counter
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from center import gymnasium
from scene import MeshCollector

# Existing R57 shared bike world coordinates north of way/205485826 (must not collide!)
R57_BIKES_WORLD = [
    (-83.493, -190.104, 8.488),
    (-80.935, -190.101, 8.745),
    (-81.865, -190.176, 8.652),
    (-79.725, -190.105, 8.863),
]


class TianjiabingGymnasium(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = 'center'
        gymnasium.build(cls.m)
        cls.site = cls.m.sites['center-tianjiabing']
        cls.groups = cls.site['parts']
        cls.meta = json.loads((HERE / 'gymnasium.json').read_text(encoding='utf-8'))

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

    def test_wave_roof_and_eaves_watertight_manifold(self):
        shell_names = [
            '钢桁架屋盖 · 波浪金属屋面',
            '透光挑檐 · 西侧半透明阳光板',
            '透光挑檐 · 东侧半透明阳光板',
            '透光挑檐 · 南侧半透明阳光板',
            '透光挑檐 · 北侧半透明阳光板',
            '钢桁架屋盖 · 西檐暗灰封边',
            '钢桁架屋盖 · 东檐暗灰封边',
            '钢桁架屋盖 · 南檐暗灰封边',
            '钢桁架屋盖 · 北檐暗灰封边',
        ]
        for name in shell_names:
            part, = [p for p in self.groups if p['name'] == name]
            edges = Counter()
            for f in part['faces']:
                for i, j in zip(f, f[1:] + f[:1]):
                    edges[i, j] += 1
            self.assertTrue(all(n == edges[j, i] == 1 for (i, j), n in edges.items()), name)

    def test_wave_roof_profile_signature(self):
        # Verify S-wave signature: North tip highest, concave trough around y=+18,
        # convex south arch crest around y=-22, gentle dip to South tip.
        z_n = gymnasium.roof_z(56.19)
        z_trough = gymnasium.roof_z(18.0)
        z_crest = gymnasium.roof_z(-22.47)
        z_s = gymnasium.roof_z(-56.19)
        self.assertGreater(z_n, 20.0)
        self.assertLess(z_trough, 14.1)
        self.assertGreater(z_crest, 16.5)
        self.assertLess(z_s, z_crest)
        self.assertGreater(z_n - z_trough, 5.5)

    def test_observed_photo_features_and_bike_clearance(self):
        # Structural piers: 15 West + 15 East + 4 South + 4 North
        self.assertEqual(len(gymnasium.PIER_YS), 15)
        self.assertEqual(len(gymnasium.PIER_XS), 6)
        self.assertTrue(self.parts('柱网 · 西侧主柱墩'))
        self.assertTrue(self.parts('主场立面 · 西立面 · 白色面砖凸板'))
        self.assertTrue(self.parts('主场立面 · 南立面墨绿瓷砖基座'))
        self.assertTrue(self.parts('南入口 · 玻璃门扇'))
        self.assertTrue(self.parts('南入口 · 门扇红色防撞条'))
        self.assertTrue(self.parts('南入口 · 雨棚斜拉钢杆'))
        self.assertTrue(self.parts('南入口 · 无障碍坡道'))
        self.assertTrue(self.parts('南入口 · 场馆石铭牌'))
        self.assertTrue(self.parts('玻璃楼梯厅 · 通高幕墙玻璃'))
        self.assertTrue(self.parts('玻璃楼梯厅 · 折返楼梯斜跑'))
        self.assertTrue(self.parts('北翼三层 · 西侧二层浅绿磨砂玻'))
        self.assertTrue(self.parts('北翼三层 · 外推气窗扇'))
        self.assertTrue(self.parts('绿百叶高窗 · 北翼西侧斜三角'))
        self.assertTrue(self.parts('钢桁架屋盖 · 桁架斜腹杆'))
        self.assertTrue(self.parts('钢桁架屋盖 · 挑檐钢斜撑'))

        # Ground-level geometry (z < 4.0 m) must stay >= 3.0 m clear of all 4 existing R57 shared bikes
        low_pts = [
            (vx, vy)
            for p in self.groups
            for vx, vy, vz in p['verts']
            if vz < 4.0
        ]
        for bx, by, _ in R57_BIKES_WORLD:
            d_min = min(math.hypot(vx - bx, vy - by) for vx, vy in low_pts)
            self.assertGreater(d_min, 3.0, f'Too close to R57 bike at ({bx},{by}): {d_min:.2f}m')

    def test_footprint_and_metadata_alignment(self):
        rep = self.m.report()[0]
        x0, y0, z0, x1, y1, z1 = rep['bounds']
        # Footprint 205485826 is [-118.68..-69.07] x [-299.47..-194.44]; with eaves ~3.8m
        self.assertGreater(x0, -123.5)
        self.assertLess(x1, -64.5)
        self.assertGreater(y0, -304.5)
        self.assertLess(y1, -189.5)
        # Must descend below NW corner terrain (world Z=4.83m -> local z=-6.04m)
        self.assertLess(z0, -6.1)
        self.assertGreater(z1, 20.0)

        row, = self.meta['sites']
        self.assertEqual(row['id'], self.site['id'])
        self.assertEqual(row['ids'], [gymnasium.PAD_ID])
        self.assertEqual(list(self.site['xy']), row['xy'])
        self.assertEqual(row['replaceNames'], ['田家炳体育馆 ｜ 205485826'])


if __name__ == '__main__':
    unittest.main()
