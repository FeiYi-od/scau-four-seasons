# SPDX-License-Identifier: MIT
"""Glasshouse, roof rails, frameless door panes and mirrors."""
from math import pi
import numpy as np

from .mesh import rows, xyz, norm_grid, unit
from ..fleet_rig import rounded
from .body import COWL, A, B, PILLAR, leaf, stations


def daylight(s,k,z,v):
    bottom=s.side_point(z,s.belt(z),k)
    bottom[...,0]=k*s.ledge(z)
    upper=s.roof(z,1.,k)
    d=upper[...,1]-bottom[...,1]
    return xyz(k*(s.ledge(z)*(1.-v)+abs(upper[...,0])*v+.038*d*v*(1-v)),
               bottom[...,1]+v*d,z)


def canopy(s,k):
    t=s.t
    # Front and back glass are separated by a dark, panoramic roof
    # with a bonded perimeter strip and a thin painted side rail.
    front=-.187
    rear=.942+.271*s.c
    z=rows(np.linspace(COWL,s.C,38),[COWL+.038,A,front-.036,front,.033,B,PILLAR,
                                     rear,rear+.043,s.C-.067])
    u=rows(np.linspace(0,.84,10),[.886,.921,.956,.982,1.])
    roof=s.roof(z[:,None],u,k)
    n=norm_grid(roof)
    i,j,b,c=stations(z,[front-.036,front,rear,rear+.043])
    for role,key,lo,hi,last in [
        ('body','frit',0,stations(z,[COWL+.038])[0],11),
        ('glassFront','glass',stations(z,[COWL+.038])[0],i,11),
        ('body','frit',i,j,11),('glassRoof','glass',j,b,10),
        ('body','frit',b,c,11),('glassBack','glass',c,len(z)-1,11)]:
        sel=np.s_[lo:hi+1,:last+1]
        t.patch(role,key,roof[sel],[0,1,0],n[sel])
    for lo,hi,start in [(0,j,11),(j,b,10),(b,len(z)-1,11)]:
        sel=np.s_[lo:hi+1,start:13]
        t.patch('body','frit',roof[sel],[0,1,0],n[sel])
    t.patch('body','coat',roof[:,12:],[0,1,0],n[:,12:])
    for i,key in [(11,'frit'),(12,'inkBlue')]:t.bead('body',key,roof[:,i],.0035)
    # Close the cabin's top edge with a real upper rail. Glazing stops
    # below it, so an open door cannot pull a pillar into the road.
    hi=roof[:,-1]
    edge=daylight(s,k,z,.904)
    t.bridge('body','coat',hi,edge,[k,0,0])
    inner=hi-[k*.031,.013,0]
    t.bridge('body','leather',edge,inner,[0,-1,0])
    t.bridge('body','nubuck',inner,roof[:,11]-[0,.003,0],[-k,-1,0])
    t.bead('body','frit',edge,.004)
    t.bead('body','metal',daylight(s,k,z,.891),.0027)
    # Metal recessed shelf where glass meets the door shoulder.
    sill=daylight(s,k,z,0.)
    outside=s.side_point(z,s.belt(z),k)
    for lo,hi,door in [(COWL,A,'body'),(A,B,leaf(k)),(B,s.C,'body')]:
        a,b=stations(z,[lo,hi])
        sl=slice(a,b+1)
        t.bridge(door,'coat',sill[sl],outside[sl],[0,1,0])
        t.bead(door,'carbon',sill[sl],.008)
        t.bead(door,'gunmetal',sill[sl]+[k*.006,.005,0],.0027)
    # Flat spacing in z, nonuniform A and C pillar widths in elevation.
    # Every boundary between the clear and opaque bands shares vertices.
    h=np.array([.0,.065,.19,.46,.67,.786,.862,.889,.904])
    front=daylight(s,k,A,h)
    tip=1.551+.157*s.c-.133*h
    spans=[(COWL,A,'body','frit'),(A,A+.052,leaf(k),'carbon'),
           (A+.052,B-.034,'glassDoorL' if k<0 else 'glassDoorR','glass'),
           (B-.034,B,leaf(k),'frit'),(B,PILLAR,'body','frit'),
           (PILLAR,PILLAR+.031,'body','frit'),(PILLAR+.031,1.117,'glassSide','glass'),
           (1.117,1.145,'body','frit'),(1.145,tip,'glassSide','glass'),
           (tip,tip+.033,'body','frit'),(tip+.033,s.C,'body','coat')]
    for lo,hi,role,paint in spans:
        count=max(2,1+round(float(np.max(hi-lo))/.078))
        r=np.linspace(0,1,count)[:,None]
        z0=(1-r)*lo+r*hi
        p=daylight(s,k,z0,h)
        if paint=='glass':
            t.patch(role,paint,p[:,1:-1],[k,0,0])
            name=leaf(k) if role.startswith('glassDoor') else 'body'
            t.patch(name,'frit',p[:,:2],[k,0,0])
            t.patch(name,'frit',p[:,-2:],[k,0,0])
        else:t.patch(role,paint,p,[k,0,0])
    # Pillar trim and seatbelt guides. Leave the opening between A and B clear.
    # Terminate the flared trim before it meets the driver's entry arc.
    a=s.roof(np.linspace(COWL,-.341,12),.951,k)
    t.bead('body','leather',a-[k*.012,.016,0],.017,7)
    bp=daylight(s,k,PILLAR,h)
    t.bridge('body','leather',bp,bp-[k*.047,0,0],[0,0,-1])
    t.bead('body','carbon',front,.003)
    t.bead(leaf(k),'ink',daylight(s,k,B,h),.0026)
    t.bead('body','ink',daylight(s,k,1.117,h),.0023)
    if s.c:
        u=np.linspace(0.,1.,14)
        spoiler=s.roof(1.268,u,k)
        end=spoiler+[0,.006,.132]
        t.bridge('body','carbon',spoiler,end,[0,1,0])
        t.bridge('body','ink',end,s.roof(1.318,u,k),[0,-1,0])
        t.bead('body','carbon',end,.011)
    mirror(s,k)
    # Soft cover over the edge of the defroster tray.
    rail=s.roof(COWL,np.linspace(0,.963,21),k)
    t.bead('body','rubber',rail,.012)
    arm=s.roof(COWL+.046,np.linspace(.06,.782,17),k)
    t.bead('body','frit',arm+[0,.007,0],.007,5)


def mirror(s,k):
    t=s.t
    door=leaf(k)
    y=s.belt(-.755)
    t.rod(door,'carbon',[k*.856,y-.027,-.765],[k*1.011,y+.095,-.741],.024,9)
    # Aim the actual glass at the driver by bisecting the incident
    # and reflected rays. The far mirror has a narrower angular span.
    q=np.array([k*1.034,y+.119,-.697])
    view=unit(s.s['eye']-q)
    n=unit(view+unit([-.152 if k<0 else .111,-.064,1.]))
    r=unit([n[2],0.,-n[0]])
    basis=np.column_stack([r,np.cross(n,r),n])
    p=q-n*.067
    t.lens(door,'carbon',p,[.232,.123,.129],basis,24)
    t.lens(door,'coat',p+basis@[0,.016,-.012],[.23,.102,.119],basis,24)
    t.lens(door,'edge',p+basis@[k*.028,-.004,-.061],[.134,.009,.017],basis,18,5)
    t.lens(door,'mirror',q-n*.003,[.201,.091,.006],basis,32,6)
    a=np.linspace(0.,2*pi,37)
    edge=xyz(.101*np.cos(a),.046*np.sin(a),0.)@basis.T+q
    t.bridge(door,'carbon',edge,edge-n*.046,edge-q)
    t.bead(door,'graphite',edge,.0038,7)
    pivot=np.array(s.s['door']['hinge'])*[k,1,1]
    s.s.setdefault('mirrors',{})[door]=dict(schema=1,center=rounded(q+n*.001-pivot),
        normal=rounded(n),size=[.197,.088],radius=1.35)


def glasshouse(s):
    for k in (-1,1):canopy(s,k)
    # The rear view mirror is on the bonded front glass, not on the roof.
    h=s.roof(-.205,0.)
    s.t.rod('cockpit','graphite',h-[0,.009,0],h-[0,.104,-.021],.012)
    s.t.pad('cockpit','leather',h-[0,.102,-.023],[.245,.067,.035],.016)
    s.t.pad('cockpit','mirror',h-[0,.102,-.042],[.238,.059,.006],.002)
