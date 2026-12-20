# SPDX-License-Identifier: MIT
import json
import os
from pathlib import Path
from dataclasses import replace
import unittest

from scripts.inspection.relief.fit import fitted,split
from scripts.inspection.relief.inputs import matches,overlay_veto
from scripts.inspection.relief.measure import at
from scripts.inspection.relief.repair import Face,cross,edges,gap,plan
from scripts.inspection.relief.__main__ import output

CENTER=(0,0)


class Grid:
    step=2
    def sample(self,x,z):
        return .4


def ring(narrow=False):
    # A shoulder and the clipped remainder of the same two original
    # triangles share the north and south radii. Only the centre disagrees.
    outer=[(2.,0.,0.),(0.,0.,1.),(-.15 if narrow else -1.,.65 if narrow else 0.,0.),(0.,0.,-1.)]
    faces,cuts=[],[]
    for i,p in enumerate(outer):
        rim=i in (1,2)
        v=((0.,.65 if rim else .1,0.),p,outer[(i+1)%4])
        faces.append(Face('b' if rim else 'a',i,v,456,4,'rim' if rim else 'legacy',.001))
        if rim:
            corners=[dict(east=x,south=z,base=y,rise=0.,baked=y,soil=.1,elevated=.1,tile=None)
                     for x,y,z in v]
            cuts.append(dict(frame=1,face=i,kind=4,ink=456,vertices=corners))
    return faces,cuts,edges(faces)[0]


class Boundary(unittest.TestCase):
    def test_only_clipped_children_may_move(self):
        faces,cuts,pairs=ring()
        self.assertEqual(len(pairs),2)
        old=faces.copy()
        trial,points,_=plan(faces,cuts,pairs)
        self.assertEqual(faces,old)
        self.assertEqual(set(points),{CENTER})
        for f,g in zip(faces,trial):
            self.assertEqual(f.keys,g.keys)
            self.assertEqual(g.y(CENTER),.1)
            self.assertEqual(f.v[1:],g.v[1:])
            if f.role=='legacy':
                self.assertIs(f,g)
        for e,pair in edges(trial)[0].items():
            self.assertEqual(gap(e,pair),0)

    def test_unrelated_overpass_cut_and_tile_are_protected(self):
        for case in ('bridge','cut','tile','multi-level','open','material','stale','missing','overlap'):
            with self.subTest(case=case):
                faces,cuts,pairs=ring()
                veto=set()
                if case=='bridge':
                    roof=Face('span',1,((-2.,5.,1.),(2.,5.,1.),(0.,5.,-2.)),456,5,'bridge',.001)
                    veto=overlay_veto(faces+[roof],{CENTER},Grid())
                    self.assertIn(CENTER,veto)
                if case=='cut':veto.add(CENTER)
                if case=='tile':cuts[0]['vertices'][0]['tile']=.65
                if case=='multi-level':faces[1]=faces[1].moved({CENTER:.85})
                if case=='open':faces.pop()
                if case=='material':faces[1]=replace(faces[1],kind=5)
                if case=='stale':cuts[1]['vertices'][0]['soil']=.16
                if case=='missing':cuts.pop()
                if case=='overlap':cuts.append(cuts[0])
                trial,moves,why=plan(faces,cuts,pairs,veto)
                self.assertFalse(moves)
                self.assertIn(CENTER,why)
                self.assertEqual(faces,trial)

    def test_slope_veto_and_bounded_second_trial(self):
        faces,cuts,pairs=ring(True)
        _,moves,why=plan(faces,cuts,pairs)
        self.assertFalse(moves)
        self.assertEqual(why[CENTER],'steepened-cliff')
        trial,moves,_=fitted(faces,cuts,pairs,set(),Grid())
        y=moves[CENTER]['after']
        self.assertLessEqual(abs(y-.4),.25)
        self.assertTrue(.1<=y<=.65)
        self.assertLessEqual(max(f.slope() for f in trial),55.)
        self.assertEqual(len({f.y(CENTER) for f in trial}),1)

    def test_midpoint_keeps_original_baseline_and_winding(self):
        faces,_,pairs=ring()
        edge,pair=next(iter(pairs.items()))
        for f in pair:
            a,b=split(f,edge)
            self.assertEqual(cross(*a.keys)+cross(*b.keys),cross(*f.keys))
            for child in (a,b):
                for x,y,z in child.v:
                    self.assertAlmostEqual(at(f,x,z),y)

    def test_only_winding_preserving_wsp_quantisation(self):
        f=ring()[0][0]
        v=list(f.v)
        v[1]=(2.001,0.,0.)
        self.assertTrue(matches(f,replace(f,v=tuple(v),step=.002)))
        self.assertFalse(matches(f,replace(f,v=tuple(v),step=.001)))
        self.assertFalse(matches(f,replace(f,v=f.v[::-1])))
        self.assertFalse(matches(f,replace(f,ink=457)))

    def test_no_output_in_source_trees(self):
        for path in (Path('public'),Path('content'),Path('scripts'),Path('local').resolve().parent):
            with self.assertRaises(ValueError):
                output(path)

    @unittest.skipUnless(os.environ.get('RELIEF_REPORT'),'set RELIEF_REPORT to test the measured edition')
    def test_measured_campus(self):
        result=json.loads(Path(os.environ['RELIEF_REPORT']).read_bytes())
        simple,trial=result['strict'],result['constrained']
        self.assertEqual(result['source']['count'],5107)
        self.assertEqual(result['bridge']['count'],67)
        self.assertEqual(len(result['otherMaterials']),2)
        self.assertEqual(simple['stats']['gameTrial']['withinMM'],5)
        self.assertEqual(trial['stats']['gameTrial']['withinMM'],9)
        self.assertEqual(trial['stats']['gameBefore']['maximum'],.869)
        self.assertLess(abs(trial['actor']['trialMinusFoot']),.05)
        self.assertEqual(trial['support']['before']['count'],9655)
        self.assertEqual(trial['support']['trial']['count'],9655)
        self.assertLess(trial['support']['trial']['p95'],trial['support']['before']['p95'])
        self.assertGreater(trial['support']['worsened'],0)
        self.assertEqual(len(trial['knots']),6)
        self.assertLessEqual(trial['maxDisplayAngle'],55.)
        self.assertEqual(len(trial['anchors']),8)
