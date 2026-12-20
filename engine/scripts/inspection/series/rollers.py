# SPDX-License-Identifier: MIT
"""Turned rims and split, swept blades. Calipers have their own pivots."""
from math import pi, sin, cos
import numpy as np
from .mesh import angle, orient, xyz


def blade(t,role,hub,m,a,outer,offset,split):
    # Paired struts start in one web and separate towards the machined lip.
    path=np.array([.19,.29,.48,.76,.887,.967])
    width=np.array([.068,.113,.114,.106,.118,.139])*outer
    bend=np.array([-.167,-.092,.003,.042,.037,.014])
    splay=np.array([.025,.041,.088,.16,.187,.219])
    if t.cove:
        # The crossover has paired Y blades and a broader machined lip.
        bend=np.array([-.114,-.114,-.121,-.074,.03,.123])
        splay=np.array([.073,.088,.106,.138,.214,.262])
        width*=np.array([1.01,1.09,1.02,1.19,1.26,1.33])
    theta=a+bend+split*splay
    z=offset+np.array([-.021,-.013,.001,.0035,.001,-.005])
    u=np.stack([np.cos(theta),np.sin(theta),np.zeros(len(path))],axis=1)
    v=np.stack([-np.sin(theta),np.cos(theta),np.zeros(len(path))],axis=1)
    centre=path[:,None]*outer*u+xyz(0.,0.,z)
    def rail(w,d):
        return (centre+(width*w)[:,None]*v+[0,0,d])@m.T+hub
    p0,p1,p2=rail(-1.,-.021),rail(-.91,-.002),rail(-.7,.002)
    p3,p4,p5=rail(.645,.002),rail(.88,-.002),rail(1.,-.021)
    outer_normal=m[:,2]
    t.bridge(role,'carbon',p0,p1,-v@m.T)
    t.bridge(role,'bright',p1,p2,outer_normal)
    t.bridge(role,'edge' if split>0 else 'alloy',p2,p3,outer_normal)
    t.bridge(role,'bright',p3,p4,outer_normal)
    t.bridge(role,'gunmetal',p4,p5,v@m.T)
    t.bridge(role,'carbon',p5,p0,-outer_normal)
    cut=rail(.102,.00246)
    t.bead(role,'gunmetal',cut[2:],.0013,4)


def corners(t,s):
    r=s['wheelRadius']
    wid=.131 if t.cove else .124
    lip=.263 if t.cove else .251
    for role,at in s['hubs'].items():
        hub=np.array(at)
        k=1 if role.endswith('R') else -1
        m=orient((k,0,0))
        # Rounded shoulders and two circumferential drainage channels. The
        # tangent envelope remains circular after any rotation.
        h=wid
        edge=[(lip,-h+.013),(lip+.025,-h+.001),(r-.032,-h),(r-.011,-h+.007),
              (r-.002,-h+.021),(r,-h+.036),(r,-.048),(r-.006,-.044),
              (r-.006,-.037),(r,-.033),(r,.033),(r-.006,.037),(r-.006,.044),
              (r,.048),(r,h-.036),(r-.002,h-.021),(r-.011,h-.007),(r-.032,h)]
        t.rim(role,'tyre',hub,m,edge,64)
        t.rim(role,'sidewall',hub,m,[(r-.032,h),(r-.051,h),(lip+.024,h-.003),(lip,h-.009)],64)
        t.rim(role,'gunmetal',hub,m,[(lip,h-.009),(lip-.019,h-.009),
              (lip-.019,-h+.01),(lip,-h+.013)],56)
        t.rim(role,'edge',hub,m,[(lip+.003,h-.009),(lip-.001,h-.004),(lip-.012,h-.004),
            (lip-.017,h-.01),(lip-.021,h-.026)],64)
        disk=lip*.782
        t.rim(role,'alloy',hub,m,[(disk,.024),(disk,.05),(disk-.004,.054),(.071,.054),(.071,.062)],48)
        t.rim(role,'carbon',hub,m,[(.077,.059),(.069,.087),(.015,.085)],32)
        t.rim(role,'gunmetal',hub,m,[(.068,h-.027),(.063,h-.017),(.035,h-.016),(.03,h-.021)],32)
        t.rim(role,'edge',hub,m,[(.036,h-.019),(.034,h-.012),(.029,h-.012),(.026,h-.019)],24)
        t.rod(role,'carbon',hub+m@[0.,0.,h-.035],hub+m@[0.,0.,h-.014],.031,24)
        t.emblem(role,hub+m@[0.,0.,h-.014],m,.596)
        # Five fasteners with black recesses and unpainted heads.
        for j in range(5):
            a=j*pi*.4+.2
            q=np.array([.05*cos(a),.05*sin(a),h-.018])
            t.rod(role,'ink',hub+m@(q-[0,0,.003]),hub+m@(q+[0,0,.005]),.011,9)
            t.rod(role,'edge',hub+m@q,hub+m@(q+[0,0,.008]),.0078,6)
            for side in (-1.,1.):blade(t,role,hub,m,a+.31,lip,h-.009,side)
            for a0 in (.18,.537,.925):
                for j0 in range(2):
                    d=a+a0+j0*.044
                    rad=disk-.017-j0*.016
                    spot=hub+m@[rad*cos(d),rad*sin(d),.0546]
                    t.rod(role,'carbon',spot-m[:,2]*.001,spot,.0039,5)
        # A disc, the tyre and spokes spin; the caliper only steers and
        # compresses. Its outboard face is behind the swept spokes.
        role='caliper'+role[-2:]
        c=hub+np.array([k*.07,0.,disk*.884])
        t.pad(role,'ceramicBrake',c,[.026,.166,.065],.011)
        t.pad(role,'ink',c+[k*.013,.0,0],[.003,.109,.018],.001)
        for y in [-.029,-.013,.003,.019]:
            t.pad(role,'alloy',c+[k*.015,y,0],[.001,.008,.012],0.)
