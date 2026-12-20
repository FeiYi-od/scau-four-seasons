# SPDX-License-Identifier: MIT
"""Separable exhibit vignettes, independent of campus coordinates."""
from study import Survey
from joinery import *
from cabinet import trophy,event_chair,open_shelf
from life import pot
from marine import aquaria
from shopfront import line

def track(s,w):
    d=w*.57
    meal_table(s,w,d,'315b49','444344','four')
    a=s.at(0,0,.773,name='道路教具 · 环形试验台',role='furniture')
    a.box(0,0,.012,w,d,.024,'578168')
    for j in range(2):
        a.box(0,(1-2*j)*d*.453,.041,w,.028,.071,'bfbdb6')
        a.box((1-2*j)*w*.491,0,.041,.024,d,.068,'d2d1c8')
    def ring(t,b,z):
        r=.369+.044*sin(3*t)+.03*sin(5*t)+b
        return [w*r*cos(t),d*r*.865*sin(t),z]
    for j in range(88):
        start=tau*j/88;end=tau*(j+1)/88
        for v,r,c,z in [(0,.067,'3d474c',.028),(-.066,.005,'eee4d8',.029),(.066,.005,'eee4d8',.029)]+(
                [] if j%2==0 else [(0,.003,'e0d6bf',.03)]):
            a.quad([ring(t,b,z)for t,b in[(start,v-r),(start,v+r),(end,v+r),(end,v-r)]],c)
    for j in range(3):
        a.pole(-.097+j*.087,.0,.027,.058-j*.008,.007,'489ab6','paint',n=16)
    for j in range(5):
        x=(j-2)*.104
        a.box(x,.169,.077,.093,.102,.103+j*.016,'f8f4ec')
        a.box(x,.169,.135+j*.008,.096,.113,.019,'99948b')
def entries():
    return {'scocean-tank':aquaria}
