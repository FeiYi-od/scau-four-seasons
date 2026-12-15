# SPDX-License-Identifier: MIT
"""Local metre geometry for district authors. No Blender dependency."""
from __future__ import annotations
import argparse
import importlib.util
import json
import math
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
COLORS = dict(stone='a99e8d', granite='968e85', concrete='b6b2a8', plaster='e0dacc',
              cream='e3d0af', brick='a25c48', red='9d3b31', tile='84776c',
              green='3b6c5f', steel='879296', dark='3a4446', brass='a07c46',
              glass='58757a', wood='895b3c', white='eeece2', blue='46778f',
              rubber='343738', asphalt='666966', leaf='537140', earth='695043',
              paint='e1d7b9')
CUBE = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
SQUARE = [(-1,-1),(1,-1),(1,1),(-1,1)]

def color(key):
    s = COLORS.get(key, str(key).removeprefix('#'))
    if not re.fullmatch('[a-fA-F0-9]{6}',s):
        raise ValueError(f'Unknown material {key!r}')
    return tuple(bytes.fromhex(s))

def xyz(v, n=3):
    v = tuple(float(x) for x in v)
    if len(v)!=n or not all(math.isfinite(x) for x in v):
        raise ValueError(f'Invalid coordinate {v}')
    return v

def sub(a,b):
    return (a[0]-b[0],a[1]-b[1],a[2]-b[2])

def cross(a,b):
    return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])

def unit(v):
    mag = math.hypot(*v)
    if mag < 1.e-8: raise ValueError(f'Degenerate vector {v}')
    return tuple(x/mag for x in v)

def frame(a,b):
    d = unit(sub(b,a))
    u = unit((-d[1],d[0],0)) if max(abs(d[0]),abs(d[1]))>1.e-7 else (1.,0.,0.)
    return u,unit(cross(d,u))

def profile(a,b,ring):
    u,v=frame(a,b)
    return [tuple(p[i]+u[i]*x+v[i]*y for i in range(3)) for p in (a,b) for x,y in ring]

class MeshCollector:
    def __init__(self):
        self.sites={}
        self.current=None
        self.district=None
        self._groups={}

    def site(self,id,name,xy,pad=None):
        if not re.fullmatch(r'[a-z0-9_-]+',id) or id in self.sites or not name:
            raise ValueError(f'Invalid or duplicate site {id!r}')
        self.current=self.sites[id]=dict(id=id,zone=self.district,name=name,xy=xyz(xy,2),
                          pad=None if pad is None else str(pad),parts=[])
        self._groups={}
        return self.current

    def box(self,group,center,size,material,yaw=0):
        x,y,z=xyz(center)
        w,d,h=xyz(size)
        if min(w,d,h)<=0: raise ValueError((group,size))
        c,s=math.cos(yaw),math.sin(yaw)
        verts=[(x+(w*u*c-d*v*s)*.5, y+(w*u*s+d*v*c)*.5, z+k*h*.5)
               for k in (-1,1) for u,v in SQUARE]
        self.mesh(group, verts, CUBE, material)

    def beam(self,group,a,b,width,depth,material):
        if min(width,depth)<=0: raise ValueError((group,width,depth))
        verts=profile(xyz(a),xyz(b),[(i*width/2,j*depth/2) for i,j in SQUARE])
        self.mesh(group,verts,CUBE,material)

    def cylinder(self,group,a,b,radius,material,sides=12):
        if radius<=0 or not 3<=sides<=512: raise ValueError((group,radius,sides))
        ring=[(radius*math.cos(i*math.tau/sides),radius*math.sin(i*math.tau/sides)) for i in range(sides)]
        verts=profile(xyz(a),xyz(b),ring)
        faces=[tuple(reversed(range(sides))), tuple(range(sides,2*sides))]
        faces.extend((i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides))
        self.mesh(group,verts,faces,material)

    def mesh(self,group,verts,faces,material):
        if not group or not self.current: raise ValueError('Call site() first, then give the part a name')
        color(material)
        key=(str(group),material)
        if key not in self._groups:
            self._groups[key]=dict(name=key[0],material=material,verts=[],faces=[])
            self.current['parts'].append(self._groups[key])
        part=self._groups[key]
        points=list(map(xyz,verts))
        offset=len(part['verts'])
        for f in faces:
            f=tuple(f)
            if len(f)<3 or len(set(f))!=len(f) or min(f)<0 or max(f)>=len(points):
                raise ValueError(f'{self.current["id"]} {group}: bad face {f}')
            for j in range(1,len(f)-1):
                a,b,c=(points[i] for i in (f[0],f[j],f[j+1]))
                if math.hypot(*cross(sub(b,a),sub(c,a)))<1.e-10:
                    raise ValueError(f'{self.current["id"]} {group}: zero area triangle {a,b,c}')
            part['faces'].append(tuple(int(i)+offset for i in f))
        part['verts'].extend(points)

    def add(self,zone):
        if not re.fullmatch(r'[a-z0-9_]+',zone):
            raise ValueError(zone)
        source=HERE/zone/'model.py'
        spec=importlib.util.spec_from_file_location('district_'+zone,source)
        module=importlib.util.module_from_spec(spec)
        sys.modules[spec.name]=module
        spec.loader.exec_module(module)
        self.current=None
        self.district=zone
        module.build(self)
        self.current=None
        return self

    def report(self):
        out=[]
        for s in self.sites.values():
            points=[v for p in s['parts'] for v in p['verts']]
            tris=sum(len(f)-2 for p in s['parts'] for f in p['faces'])
            if not points or not tris: raise ValueError(s['id'])
            lo=[round(min(v[i] for v in points),4) for i in range(3)]
            hi=[round(max(v[i] for v in points),4) for i in range(3)]
            out.append(dict(id=s['id'],pad=s['pad'],groups=len(s['parts']),triangles=tris,bounds=lo+hi))
        return out

if __name__=='__main__':
    sys.dont_write_bytecode=True
    ap=argparse.ArgumentParser()
    ap.add_argument('zones',nargs='*')
    ap.add_argument('--out',type=Path)
    args=ap.parse_args()
    m=MeshCollector()
    for region in args.zones or [f.parent.name for f in sorted(HERE.glob('*/model.py'))]:
        m.add(region)
    for row in m.report():print(json.dumps(row,ensure_ascii=False))
    if args.out:args.out.write_text(json.dumps(m.sites,ensure_ascii=False,separators=(',',':')),encoding='utf8')
