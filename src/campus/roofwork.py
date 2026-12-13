# SPDX-License-Identifier: GPL-3.0-only
"""Roof fit-out, inferred from the existing schematic plant locations.
Requires design.py buildings and arena/gym.py from the Wushan assembly.
No survey of mechanical equipment is implied. Does not save the open file.
"""
import bpy,bmesh,csv
from pathlib import Path
from math import atan2,sin,cos,tau
from random import Random
import numpy as np
from mathutils import Matrix
from arena.gym import Fabric, FINISH
D=bpy.data
STEEL='镀锌管皮'
DARK='风口内衬'
RIM='素铝压边'
PAD='预制支座'
PIPE='护套深灰'
BODY=['机箱米灰','机箱青灰','机箱灰白']
PALETTE={STEEL:('a6a59c',.44,.4),DARK:('283437',.62,.17),RIM:('c8c8bd',.47,.34),
         PAD:('887e71',.84,.015),PIPE:('586061',.62,.21),
         BODY[0]:('aea699',.59,.21),BODY[1]:('82908d',.54,.26),BODY[2]:('c3c1b7',.57,.18)}
LABEL='屋面 · 机组与管道'
NOTE='依原模型位置和同类建筑推定。屋面机位、管径、走向及检修细节未经实测。'

def identify(v):
    # Coordinates relative to the unfinished structural slab. The eight-vertex
    # boxes are emitted by drafting.Piece.box in bottom-first, CCW order.
    def box(i,w,d,z0,z1):
        p=v[i:i+8]
        if len(p)!=8:return False
        if not (np.allclose(p[:4,2],z0,atol=.00014) and np.allclose(p[4:,2],z1,atol=.00014)):return False
        if not np.allclose(p[:4,:2],p[4:,:2],atol=.00014):return False
        a,b=p[1]-p[0],p[3]-p[0]
        return abs(a@a-w*w)<.001 and abs(b@b-d*d)<.001 and abs(a@b)<.001 and np.max(abs(p[2]-p[0]-a-b))<.00015
    def starts(z):
        return np.flatnonzero((abs(v[:-4,2]-z)<.00014)&(abs(v[4:,2]-z)>.001)&(abs(np.roll(v[:,2],1)[:-4]-z)>.001))
    regions=[]
    for i in starts(.20):
        if (box(i,1.83,1.46,.20,.46) and box(i+8,1.63,1.21,.45,1.37)
            and box(i+16,1.26,.94,1.364,1.416)
            and all(box(i+j,.049,.94,1.4055,1.4405) for j in (24,32,40))):
            regions.append((i,48))
    for i in starts(.159):
        if box(i,1.8,1.32,.159,1.069) and box(i+8,1.31,.98,1.064,1.104):
            regions.append((i,16))
    cores=[]
    for z,h,w,d in [(.085,3.295,5.54,4.34),(.115,2.985,4.2,4.84)]:
        for i in starts(z):
            if box(i,w,d,z,h):cores.append((i,w,d))
    return regions,cores

def condenser(m,x,y,c,double,high):
    # Finished roof at .16, concrete sleepers and resilient bearing strips.
    for a in (-.55,.55):
        m.box(x+a-.113,x+a+.113,y-.66,y+.66,.16,.324,PAD)
        m.box(x+a-.08,x+a+.08,y-.56,y+.56,.324,.375,DARK)
    m.box(x-.753,x+.753,y-.52,y+.52,.375,high,c)
    m.box(x-.77,x+.77,y-.54,y+.54,high,high+.051,RIM)
    for s in [-1,1]:
        b=y+s*.52
        m.box(x-.65,x+.37,b-.011,b+.011,.49,high-.08,DARK)
        for z in np.linspace(.536,high-.126,5):
            m.box(x-.65,x+.37,b-.024,b+.024,z-.018,z+.018,STEEL)
    for dx in ((-.36,.36) if double else (0,)):
        a=x+dx;r=.311 if double else .423
        m.column(a,y,high+.051,high+.104,r+.037,PIPE,16)
        m.column(a,y,high+.104,high+.119,r,DARK,16)
        m.column(a,y,high+.119,high+.153,.085,STEEL,8)
        for j in range(3):
            t=tau*j/3
            m.bar((a,y,high+.132),(a+r*cos(t),y+r*sin(t),high+.132),.038,.028,STEEL)

def run(m,xs,y,side,r):
    c=r.choice(BODY);high=r.choice([1.08,1.19,1.34]);double=r.random()<.51
    t=y+side*.95
    for x in xs:
        condenser(m,x,y,c,double,high)
        m.box(x-.106,x+.106,t-.23,t+.23,.16,.364,PAD)
        m.box(x-.091,x+.091,t-.222,t+.222,.364,.409,PIPE)
        m.rod((x+.52,y+.51*side,.565),(x+.52,t,.565),.048,STEEL)
        m.column(x+.52,t,.458,.58,.048,STEEL,8)
    for d,c in [(-.086,STEEL),(.086,PIPE)]:
        a=xs[0]-.47;b=xs[-1]+.58
        m.rod((a,t+d,.477),(b,t+d,.477),.071,c)
        m.column(a,t+d,.16,.477,.073,c,8)
        m.column(a,t+d,.16,.268,.085,DARK,8)
    for x in xs:
        m.rod((x+.52,t-.092,.477),(x+.52,t+.092,.477),.054,STEEL)

def housing(o,col,story=3.15):
    mesh=o.data
    h=float(o['地上层数'])*story+.43
    v=np.empty(len(mesh.vertices)*3,np.float32);mesh.vertices.foreach_get('co',v)
    v=v.reshape(-1,3);v[:,2]-=h
    regions,cores=identify(v)
    if not regions or not cores:return
    i=regions[0][0]
    a,b,_=v[i+1]-v[i];angle=atan2(b,a)
    uv=v[:,:2]@np.array([[cos(angle),-sin(angle)],[sin(angle),cos(angle)]])
    def center(i):return tuple(uv[i:i+4].mean(axis=0))
    blocks=[(*center(i),w/2+.24,d/2+.24) for i,w,d in cores]
    def clear(x,y,w,d):return all(abs(x-u)>w+l or abs(y-v)>d+k for u,v,l,k in blocks)
    r=Random('roof'+o['地理编码'])
    m=Fabric(col);m.part('检修层 ｜ '+o['地理编码'])
    # Cluster short runs at the original centres; leave a passage at each core.
    lanes={};vents=[]
    for i,n in regions:
        x,y=center(i)
        if n==48:lanes.setdefault(round(y,3),[]).append(x)
        else:vents.append((x,y))
    installed=0
    for y,xs in lanes.items():
        side=-1 if y>0 else 1
        take=False;prev=-999;remain=0;groups=[]
        for x in sorted(xs):
            if x-prev>2.32:
                groups.append([]);remain=r.randrange(2,6)
            if not remain or not clear(x,y,.97,1.25):
                remain=r.randrange(2,6);groups.append([]);prev=x;continue
            groups[-1].append(x);blocks.append((x,y,.98,1.28));remain-=1;prev=x
        for group in groups:
            if group:run(m,group,y,side,r);installed+=len(group)
    nvent=0
    for x,y in vents:
        if nvent>=4 or not clear(x,y,.69,.69):continue
        blocks.append((x,y,1.2,1.2));nvent+=1
        z=r.uniform(.55,.83)
        m.box(x-.39,x+.39,y-.39,y+.39,.16,.317,PAD)
        m.column(x,y,.317,z,.244,PIPE)
        m.column(x,y,z,z+.151,.26,DARK)
        m.column(x,y,z+.15,z+.212,.391,STEEL)
    # Add recessed-looking louvres on both end walls of each stair enclosure.
    for i,w,d in cores:
        x,y=center(i)
        for s in [-1,1]:
            u=x+s*w*.5
            m.box(u-.031,u+.031,y-.82,y+.82,1.28,2.36,DARK)
            for z in np.linspace(1.34,2.32,8):
                m.box(u-.078,u+.078,y-.84,y+.84,z-.026,z+.026,STEEL)
    # Remove only disconnected placeholder shells. Check connectivity before
    # touching the source mesh, preserving the roof slab and all facade data.
    bm=bmesh.new()
    try:
        bm.from_mesh(mesh);bm.verts.ensure_lookup_table()
        old={bm.verts[k] for i,n in regions for k in range(i,i+n)}
        if any(e.other_vert(t) not in old for t in old for e in t.link_edges):return
        for i,w,d in cores:
            for k in range(i,i+16):
                for f in bm.verts[k].link_faces:f.smooth=False
        bmesh.ops.delete(bm,geom=list(old),context='VERTS')
        bm.to_mesh(mesh);mesh.update()
    finally:bm.free()
    m.flush();obj=m.parts[-1]
    obj.parent=o
    obj.matrix_basis=Matrix.Translation((0,0,h))@Matrix.Rotation(angle,4,'Z')@Matrix.Translation(obj.location)
    obj['依据']=NOTE;obj['机组']=installed;obj['风帽']=nvent
    return (len(regions),installed,nvent)

def halls(col):
    m=Fabric(col)
    def guards(x,y,z):
        for i in range(4):
            t=i*tau/8;dx=.46*cos(t);dy=.46*sin(t)
            m.bar((x-dx,y-dy,z+1.558),(x+dx,y+dy,z+1.558),.032,.036,DARK)
        for sign in (-1,1):
            a=x+.68*sign
            m.box(a-.018,a+.018,y-.51,y+.51,z+.30,z+1.2,DARK)
            for j in range(6):
                q=z+.36+j*.154
                m.box(a-.033,a+.033,y-.51,y+.51,q,q+.044,STEEL)
    def bank(xs,ys,base,edge):
        z=base+.46
        for x in [edge,edge+.38]:
            for y in [ys[0]-.97,ys[-1]+.5]:
                m.column(x,y,base,z,.137,PIPE)
                m.column(x,y,base,base+.182,.173,PAD)
            m.rod((x,ys[0]-.97,z),(x,ys[-1]+.5,z),.132,STEEL)
        for y in ys:
            m.box(edge-.27,edge+.65,y-.127,y+.127,base,z-.12,PAD)
            k=y-.968
            m.rod((xs[0],k,z),(edge,k,z),.091,PIPE)
            for x in xs:
                guards(x,y,base)
                m.rod((x,k,z),(x,y-.618,z),.078,STEEL)
                m.box(x-.115,x+.115,k-.134,k+.134,base,z-.084,PAD)
            m.rod((edge-.16,k,z),(edge+.46,k,z),.098,PIPE)
    m.part('竞赛馆 · 集管与檐沟')
    for start in [-576,-516]:bank([200.2,202.25,204.3,206.35],[start,start+4,start+8],22.21,208.14)
    # Flat technical strip only. The central standing seam span remains clear.
    for x in (209.72,210.83):
        m.box(x-.066,x+.066,-577.5,-505.7,22.21,22.32,PIPE)
    for i in range(60):
        y=-577.4+i*1.19
        m.box(209.61,210.94,y,y+1.155,22.32,22.36,STEEL)
    for y,z in [(-511.96,22.14),(-578.62,22.14),(-548.04,23.53)]:
        m.box(106.4,195.22,y-.11,y+.11,z-.02,z+.086,PIPE)
        for x in range(107,195,4):m.box(x,x+.078,y-.14,y+.14,z+.085,z+.114,RIM)
    m.part('训练馆 · 风机软接与支架')
    bank([225.1,228.46,231.82],[-523+2.03*j for j in range(4)],20.12,233.5)
    m.part('游泳馆 · 分支与管托')
    for i in range(4):
        x=9+i*4.6
        for j in range(4-i):
            y=-541+j*2.3
            for u in (x,x+1.73):
                guards(u,y,13.57)
                m.rod((u,y-.616,13.87),(u,y-.962,13.87),.071,STEEL)
            m.rod((x,y-.962,13.87),(x+2.69,y-.962,13.87),.076,PIPE)
            m.box(x+2.51,x+2.87,y-.21,y+.21,13.57,13.744,PAD)
    for x in range(7,28,3):m.box(x-.13,x+.13,-545.43,-543.78,13.57,13.73,PAD)
    m.flush()
    for o in m.parts:o['依据']=NOTE

def build(parent_collection):
    if LABEL in parent_collection.children:return parent_collection.children[LABEL]
    FINISH.update(PALETTE)
    col=D.collections.new(LABEL);parent_collection.children.link(col);col['依据']=NOTE
    with (Path(__file__).resolve().parent/'build/建筑台账.csv').open(encoding='utf-8-sig') as f:
        ids={r['地理编码'] for r in csv.DictReader(f) if r['类别']=='宿舍' and r['片区']!='校外环境'}
    totals=[]
    for o in list(D.objects):
        if o.type!='MESH' or o.get('地理编码') not in ids or o.data.users!=1:continue
        if not any(c.name.startswith('宿舍 · ') for c in o.users_collection):continue
        counts=housing(o,col)
        if counts:totals.append(counts)
    if D.objects.get('主馆 / 双坡立边咬合屋面'):halls(col)
    col['宿舍数']=len(totals)
    for key,k in zip(('原占位组','宿舍机组','宿舍风帽'),range(3)):col[key]=sum(t[k] for t in totals)
    print('Roof fit-out',dict(col.items()),flush=True)
    return col
