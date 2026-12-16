# SPDX-License-Identifier: MIT
from collections import Counter
from pathlib import Path
import json
import sys
import unittest

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent))
from scene import MeshCollector


class Zhuyuan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.site=MeshCollector().add('center').sites['center-zhuyuan']
        cls.groups=cls.site['parts']

    def parts(self,word):
        return [p for p in self.groups if word in p['name']]

    def test_geometry(self):
        seen=set()
        for p in self.groups:
            pts=[tuple(round(c,5) for c in pt)for pt in p['verts']]
            for face in p['faces']:
                key=tuple(sorted(pts[i]for i in face))
                self.assertNotIn(key,seen,p['name'])
                seen.add(key)

    def test_signs(self):
        expected=['竹','園','賓','館']
        x=[]
        for ch in expected:
            poly,=self.parts('独立字 · '+ch)
            x.append(sum(v[0] for v in poly['verts'])/len(poly['verts']))
            edges=Counter()
            for f in poly['faces']:
                for i,j in zip(f,f[1:]+f[:1]):
                    edges[i,j]+=1
            self.assertTrue(all(n==edges[j,i]==1 for (i,j),n in edges.items()))
        self.assertEqual(x,sorted(x,reverse=True))

    def test_reference_features(self):
        self.assertEqual(len(self.parts('圆柱')[0]['verts']),4*36*2)
        steps,=self.parts('上下两跑 · 踏步')
        self.assertEqual(len(steps['verts']),8*(9+8))
        levels=[max(v[2]for v in steps['verts'][i:i+8]) for i in range(0,8*17,8)]
        for a,b in zip(levels,levels[1:]):
            self.assertAlmostEqual(a-b,.138)
        for side in ('东翼','西翼'):
            panes=self.parts(side+' · 深窗玻璃')
            self.assertTrue(panes)
            levels={round(p['verts'][i][2],3)for p in panes for i in range(0,len(p['verts']),8)}
            self.assertEqual(len(levels),4)

    def test_legacy_scope(self):
        meta=json.loads((HERE/'status.json').read_text(encoding='utf8'))
        names=meta['sites'][0]['replaceNames']
        self.assertEqual(len(set(names)),14)
        self.assertFalse(any('湖畔' in n or '水面' in n for n in names))
        self.assertEqual(self.site['pad'],'986109451')

if __name__=='__main__':
    unittest.main()
