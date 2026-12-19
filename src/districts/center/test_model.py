# SPDX-License-Identifier: MIT
from collections import Counter
from pathlib import Path
import json
from math import cos, sin, pi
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
        cls.model=sys.modules['district_center']
        fit=json.loads((HERE.parent/'facade78/fit.json').read_text(encoding='utf8'))
        cls.pad=fit['pads'][cls.site['pad']]

    def parts(self,word):
        return [p for p in self.groups if word in p['name']]

    def local(self,name):
        angle=pi-.005195
        x0,y0=self.site['xy']
        return [((x-x0)*cos(angle)+(y-y0)*sin(angle),
                 (y-y0)*cos(angle)-(x-x0)*sin(angle),z+self.pad)
                for p in self.groups if p['name']==name for x,y,z in p['verts']]

    def test_geometry(self):
        seen=set()
        for p in self.groups:
            pts=[tuple(round(c,5) for c in pt)for pt in p['verts']]
            for face in p['faces']:
                key=tuple(sorted(pts[i]for i in face))
                if key in seen:
                    self.fail(f'Duplicate face in {p["name"]}: {key}')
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
        # From Poyang Road, west is on the viewer's left.
        self.assertEqual(x,sorted(x))

    def test_road_facing(self):
        self.assertAlmostEqual(self.site['xy'][0],-212.79840347)
        self.assertAlmostEqual(self.site['xy'][1],-276.46221857)
        self.assertAlmostEqual(self.model.PAD_Z,self.pad)
        self.assertAlmostEqual(self.model.ANGLE,pi-.005195)
        for key,direction in [('东翼',1),('西翼',-1)]:
            self.assertTrue(all((x-self.site['xy'][0])*direction>0
                                for p in self.parts(key+' · 深窗玻璃') for x,y,z in p['verts']))
        # Road, stairs, canopy, door, reception, then the lake to the north.
        ys=[]
        for label in ('上下两跑 · 踏步','门廊 · 电子屏外框','大堂 · 浅石门梃','大堂 · 接待台'):
            part,=self.parts(label)
            ys.append(sum(p[1] for p in part['verts'])/len(part['verts']))
        self.assertTrue(all(a<b for a,b in zip(ys,ys[1:])))
        self.assertGreater(min(y for p in self.groups for x,y,z in p['verts']),-297.7)

    def test_threshold_and_foundation(self):
        frame=self.local('大堂 · 浅石门梃')
        self.assertAlmostEqual(max(x for x,y,z in frame)-min(x for x,y,z in frame),4.5)
        self.assertGreater(min(abs(x) for x,y,z in self.local('大堂 · 门扇竖边')),.85)
        self.assertLess(max(y for x,y,z in self.local('大堂 · 推拉玻璃')),
                        min(y for x,y,z in frame))
        self.assertAlmostEqual(max(z for x,y,z in self.local('大堂 · 石地')),9.23053,places=5)
        for part in ('东翼 · 石勒脚','西翼 · 石勒脚','大堂 · 地台','前场 · 台基','前场 · 侧廊挡土'):
            self.assertLess(min(z for x,y,z in self.local(part)),5.85,part)

    def test_stairs_and_verge(self):
        steps=self.local('上下两跑 · 踏步')
        for i in range(17):
            ys=[y for x,y,z in steps[8*i:8*i+8]]
            self.assertAlmostEqual(max(ys)-min(ys),.32)
            self.assertAlmostEqual(min(ys),11.975+.32*i+(1.4 if i>=8 else 0.))
        low=min(y for p in self.parts('上下两跑 · 踏步') for x,y,z in p['verts'])
        self.assertAlmostEqual(low,-295.295,delta=.015)
        apron=self.local('前场 · 道路衔接')
        lip=sorted((x,z) for x,y,z in apron if abs(y-20.8)<1.e-5 and z>6)
        self.assertEqual(len(lip),5)
        for i,(x,z) in enumerate(lip):
            self.assertAlmostEqual(x,2.1*(i-2))
            self.assertAlmostEqual(z,[6.96,6.87,6.77,6.661,6.544][i],delta=.007)
        foot=max(z for x,y,z in self.local('上下两跑 · 石踏面') if y>18.81)
        self.assertAlmostEqual(foot,max(z for x,y,z in apron if y<18.81),delta=.001)
        self.assertAlmostEqual(foot,6.927,delta=.001)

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

    def test_closeups(self):
        for name,n in [('内廊 · 读卡片',40),('候客 · 木茶几脚垫',4),
                       ('雨棚 · 玻璃承垫',7),('雨棚 · 前缘封胶',6)]:
            self.assertEqual(len(self.local(name)),8*n,name)
        for name,n in [('内廊 · 金属颈座',40),('内廊 · 门镜暗色镜片',40),
                       ('雨棚 · 不锈钢垫圈',28)]:
            self.assertEqual(len(self.local(name)),24*n,name)
        floor=max(z for x,y,z in self.local('大堂 · 石地'))
        pads=self.local('候客 · 木茶几脚垫')
        self.assertAlmostEqual(min(z for x,y,z in pads),floor)
        self.assertAlmostEqual(max(z for x,y,z in pads),
                               min(z for x,y,z in self.local('候客 · 茶桌腿')))
        seats=self.local('雨棚 · 玻璃承垫')
        self.assertAlmostEqual(min(z for x,y,z in seats),
                               max(z for x,y,z in self.local('雨棚 · 铝梁')))
        self.assertAlmostEqual(max(z for x,y,z in seats),
                               min(z for x,y,z in self.local('雨棚 · 夹胶玻璃')))


    def test_legacy_scope(self):
        meta=json.loads((HERE/'status.json').read_text(encoding='utf8'))
        names=meta['sites'][0]['replaceNames']
        self.assertEqual(len(set(names)),14)
        self.assertFalse(any('湖畔' in n or '水面' in n for n in names))
        self.assertEqual(self.site['pad'],'986109451')

if __name__=='__main__':
    unittest.main()
