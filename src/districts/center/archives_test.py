# SPDX-License-Identifier: MIT
"""Unit checks for SCAU Archives Building (archives.py, OSM way 614119183)."""
import json
import math
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from center import archives
from scene import MeshCollector

# Existing R78 flowering tree instances near way/614119183 (must maintain clear separation)
R78_NEAR_TREES_WORLD = [
    (-456.659, 115.661, 9.686),  # 宫粉与白花 · 花径.1033 (NE)
    (-465.149, 113.760, 9.995),  # 宫粉与白花 · 花径.1034 (N)
    (-492.474,  82.563, 10.803), # 宫粉与白花 · 花径.1041 (W)
    (-490.248,  74.153, 10.816), # 宫粉与白花 · 花径.1042 (SW)
]


class ScauArchivesBuilding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = 'center'
        archives.build(cls.m)
        cls.site = cls.m.sites['center-archives']
        cls.groups = cls.site['parts']
        cls.meta = json.loads((HERE / 'archives.json').read_text(encoding='utf-8'))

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

    def test_observed_photo_and_satellite_features(self):
        required = [
            '白门框 · 右主墩面板',
            '白门框 · 左主墩面板',
            '白门框 · 上部幕屏',
            '白门框 · 面板暗缝',
            '西阳台 · 白色马赛克栏板',
            '西阳台 · 不锈钢栏杆横管',
            '西入口 · 花岗岩下级台阶',
            '西入口 · 门厅红地垫',
            '西入口 · 银铝门楣横梁',
            '西入口 · 玻璃门扇',
            '西入口 · 红色防撞条',
            '西入口 · 不锈钢门拉手',
            '西入口 · 档案馆金属挂牌',
            '西入口 · 学术机构挂牌',
            '西立面 · 西南马赛克窗间梁',
            '西立面 · 西北马赛克窗间梁',
            '西南角塔 · 马赛克阳台栏板',
            '西北角塔 · 马赛克阳台栏板',
            '东南角塔 · 马赛克阳台栏板',
            '东北角塔 · 马赛克阳台栏板',
            '室内 · 折返楼梯斜跑',
            '天窗 · 白色边框底座',
            '天窗 · 采光玻璃顶',
            '屋面 · 东檐花架横梁',
            '屋面 · 不锈钢护栏横杆',
        ]
        for key in required:
            self.assertTrue(self.parts(key), f'Missing required feature: {key}')

        # Verify signature asymmetric 3F balcony cantilevers past portal North edge while stopping short of South edge
        self.assertGreater(archives.Y_BALCONY_N, archives.Y_PORTAL_N + 0.5)
        self.assertGreater(archives.Y_BALCONY_S, archives.Y_PORTAL_S + 0.8)

    def test_true_three_story_height_and_grounding(self):
        rep = self.m.report()[0]
        _, _, z0, _, _, z1 = rep['bounds']
        # Foundation buried to -2.20 m (world 9.06 m < NE slope 9.56 m)
        self.assertLessEqual(z0, -2.1)
        # True 3-story building + parapet + rooftop rail (~14.6 m above PAD_Z -> world ~25.9 m,
        # fixing R74.4's erroneous 5-story generic box that reached world 36.70 m!)
        self.assertGreater(z1, 14.0)
        self.assertLess(z1, 15.2)
        self.assertLess(archives.PAD_Z + z1, 26.5)

    def test_footprint_bounds_and_tree_clearance(self):
        rep = self.m.report()[0]
        x0, y0, _, x1, y1, _ = rep['bounds']
        # OSM way/614119183 spans [-488.64..-443.42] x [78.91..112.09]
        self.assertGreater(x0, -490.5)
        self.assertLess(x1, -442.0)
        self.assertGreater(y0, 77.5)
        self.assertLess(y1, 113.5)

        # Must stay clear of all 4 nearest existing R78 tree trunks
        pts = [(vx, vy) for p in self.groups for vx, vy, vz in p['verts'] if vz > -1.0]
        for tx, ty, _ in R78_NEAR_TREES_WORLD:
            d_min = min(math.hypot(vx - tx, vy - ty) for vx, vy in pts)
            self.assertGreater(d_min, 3.5, f'Too close to existing R78 tree ({tx},{ty}): {d_min:.2f}m')

    def test_metadata_and_triangle_budget(self):
        rep = self.m.report()[0]
        self.assertEqual(self.site['pad'], '614119183')
        self.assertEqual(self.meta['sites'][0]['id'], 'center-archives')
        self.assertEqual(self.meta['sites'][0]['ids'], ['614119183'])
        self.assertEqual(
            self.meta['sites'][0]['replaceNames'],
            ['图书馆 · 后座 ｜ 614119183', '检修层 ｜ 614119183'],
        )
        self.assertLess(rep['triangles'], 60000)


if __name__ == '__main__':
    unittest.main()
