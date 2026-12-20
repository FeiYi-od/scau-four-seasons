# SPDX-License-Identifier: MIT
"""A shared section for two neighbouring tenants of one residential block."""
from joinery import *

def sidewalk(q,span,front,left,right,sides=(-1,1)):
    # Edge levels rise towards campus west. No per-vertex grading of doors or structures.
    b=q.part('门前红砖 · 交错铺装','floor')
    low=-.19
    # The WSP pavement starts at z=-230.20. End there rather than burying the kerb or asphalt.
    start=-230.20-front
    length=-1.615-start
    def surface(x,y):
        r=(y-start)/length
        return [x,y,low*r+(left+(right-left)*(.5+x/(2*span)))*(1-r)+.009*sin(pi*r)]
    t=[surface(-span,start),surface(span,start),surface(span,-1.615),surface(-span,-1.615)]
    for y0,y1 in zip(np.linspace(start,-1.615,4),np.linspace(start,-1.615,4)[1:]):
        b.quad([surface(-span,y0),surface(span,y0),surface(span,y1),surface(-span,y1)],None,hit='floor')
    # Short joints. Alternate bonds in pairs, as in the inset of the actual front view.
    cols=['c47d64','c6816b','b87365','ca8a79','c98670','c58068','b96c5d','c37c69']
    count=round(2*span/.253)
    for i in range(17):
        for j in range(count+1):
            d=length/17;w=span*2/count
            x0=-span+(j-.5*(i%2))*w
            x1=min(span,x0+w)-.002;x0=max(-span,x0)+.002
            y=start+i*d+.002
            if x0>=x1:continue
            a=np.array([surface(x0,y),surface(x1,y),surface(x1,y+d-.004),surface(x0,y+d-.004)])
            b.quad(a,cols[(i*11+j*3+i*j*17)%len(cols)],'stone')
        b.quad(np.array([surface(-span,y-.002),surface(span,y-.002),surface(span,y+d-.002),surface(-span,y+d-.002)])-[0,0,.003],'80584e','stone')
    for k in sides:
        for y0,y1 in zip(np.linspace(start,-1.615,18),np.linspace(start,-1.615,18)[1:]):
            a=np.array(surface(k*span,y0));u=np.array(surface(k*span,y1))
            b.quad([a,u,u-[0,0,.225],a-[0,0,.225]],'9c6e5d','stone')
    b.quad([t[0],t[1],np.array(t[1])-[0,0,.17],np.array(t[0])-[0,0,.17]],'986653','stone')

def apron(q,span,front,left,right,sides=(-1,1)):
    sidewalk(q,span,front,left,right,sides)
    low=-.19
    count=round(span/.1012)
    a=q.part('花岗岩门前散水 · 两道浅槛','entry')
    a.box(0,-1.122,-.382,2*span,.987,.514,'c9c4b8','stone')
    a.box(0,-.292,-.32,2*span,.67,.64,'c9bca9','stone')
    tile_lines(a,0,-1.122,-.125,2*span,.98,.61,'9c9387')
    tile_lines(a,0,-.297,0,2*span,.64,.605,'a89e91')
    for i in range(2*count):
        x=-span+(i+.5)*span/count
        if abs(x)<span-.249:
            for j in range(2):
                a.box(x,-.632,-.031-.061*j,.097,.013,.057,'d2c5b7'if i%2 else 'cdbfb0','stone')
    a.box(0,-.619,-.014,span*2-.532,.058,.032,'ddd4c6','stone')
    a.box(0,-1.592,-.135,span*2-.046,.055,.032,'d6cfc0','stone')
    for k in (-1,1):
        a.box(k*(span-.136),-1.123,-.059,.264,.975,.139,'bdbaaf','stone')
    # Only one support per footfall. Treads are separate visible solids without vertical barriers.
    for y0,y1,z0,z1 in ((-1.615,-1.456,low,-.125),(-1.456,-.734,-.125,-.125),
                        (-.734,-.508,-.125,0),(-.508,.041,0,0)):
        rake(a,0,y0,span*2,y1-y0,z0,z1,draw=False)


def header(q,span,h):
    s=q.part('学院门楣 · 竖向白格栅','sign').at(z=h)
    s.wall(0,-.222,3.692,2*span,.133,1.452,'687174','metal')
    s.box(0,-.302,3.687,span*2,.038,1.34,'677178','metal')
    for z in [3.004,3.371,4.206,4.246]:
        s.box(0,-.35,z,2*span-.012,.049,.033,'bac0bd','metal')
    slats(s,0,-.417,3.621,span*2,1.219,.101,.046,.16,'edeee8','paint',-.065)
    for height in (3.004,4.239):
        s.box(0,-.418,height,2*span-.013,.187,.021,'d6d8d3','metal')
    s.wall(0,-.111,4.432,span*2,.412,.494,'b7bfbd','stone')
