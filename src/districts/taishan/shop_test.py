# SPDX-License-Identifier: MIT
"""Run with python -B src/districts/taishan/shop_test.py."""
from collections import Counter
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))
import shop
from scene import MeshCollector


class Storefront(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = MeshCollector()
        cls.m.district = 'taishan'
        shop.build(cls.m)
        cls.site = cls.m.sites['ts-shop-13']
        cls.info = json.loads((HERE/'shop.json').read_text(encoding='utf8'))

    def parts(self, name):
        return [p for p in self.site['parts'] if p['name'] == name]

    def test_position_and_summary(self):
        site = self.info['sites'][0]
        self.assertEqual(site['replaceIds'], [self.site['pad']])
        self.assertEqual(list(self.site['xy']), site['xy'])
        self.assertEqual(self.m.report()[0]['triangles'],self.info['localCheck']['triangles'])
        self.assertAlmostEqual(shop.SILL - 3.4884405230347255, site['terrainCut']['storeFloor'])
        self.assertGreater(self.m.report()[0]['bounds'][0], 1010.05)

    def test_two_steps_and_platform(self):
        def count(label):
            return sum(len(p['verts']) // 8 for p in self.parts(label))
        self.assertEqual(count('门厅宽阶'), 2)
        self.assertEqual(count('浅蓝陶砖护墙'), 12)
        self.assertEqual(count('木平台窄板'), 102)
        self.assertEqual(count('雨后灰石板'), 90)
        self.assertEqual(count('树池角台'), 1)
        self.assertFalse(self.parts('树冠'))
        tops = [v[2]-shop.SILL for v in self.parts('门厅宽阶')[0]['verts'][4::8]]
        self.assertAlmostEqual(tops[0], -.146)
        self.assertAlmostEqual(tops[0]-tops[1], .145)

    def test_text_and_geometry(self):
        for label in ('13 号白字', '校园超市独立字', '入口英文', '入口中文', '泰山小字'):
            self.assertTrue(self.parts(label))
        self.assertEqual(self.parts('入口英文')[0]['material'], '#fff4ce')
        for p in self.site['parts']:
            if p['name'].startswith('R74.4'):
                continue
            edges = Counter((a, b) for f in p['faces'] for a, b in zip(f, f[1:] + f[:1]))
            self.assertTrue(all(edges[a, b] == edges[b, a] == 1 for a, b in edges), p['name'])

    def test_interior_metadata(self):
        site=self.info['sites'][0]
        self.assertEqual(site['terrainCut']['additionalGridMin'],[1029,-509])
        self.assertEqual(site['terrainCut']['additionalGridMax'],[1031,-489])
        self.assertAlmostEqual(site['terrainCut']['interiorFloor'],-4.77)
        self.assertEqual(site['cameras']['sensorWidthMM'],36)
        self.assertIn('register',site['cameras']['views'])
        for key in ('space','stock','cafe','service','foyer','interior','weather','verify'):
            self.assertTrue((HERE/('shop_'+key+'.py')).is_file())
        glyphs=json.loads((HERE/'shop_type.json').read_text(encoding='utf8'))
        for c in '办公区西亚兴安回家吃饭入口':
            self.assertIn(c,glyphs)
        for c,(p,fs) in glyphs.items():
            self.assertTrue(all(len(set(f))==len(f) and min(f)>=0 and max(f)<len(p)*2 for f in fs),c)


if __name__ == '__main__':
    unittest.main()
