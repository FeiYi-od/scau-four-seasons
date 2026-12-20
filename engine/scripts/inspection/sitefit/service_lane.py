# SPDX-License-Identifier: MIT
"""Author a fit around a real retained building. No survey claims, shortcuts
through a wall, additional road collider, or duplication of the old OSM way."""
from pathlib import Path
import numpy as np
from project_roads import read,check,Section
from trim import Grade,line
from gallery import Portico

PLAN=read(Path(__file__).resolve().parents[3]/'content/authoring/roads/qnsouth.json')
KEY=PLAN['way']

def route():
    start,_,end=PLAN['before']
    (x,z),(u,v)=PLAN['straight']
    r=x-start[0]
    check(abs(r-start[1]+z)<.0001 and z==v,'West corner must be tangent')
    turn=[(x-r*np.cos(t),start[1]-r*np.sin(t))for t in np.linspace(0,np.pi/2,13)]
    approach=[(u+(end[0]-u)*t,v+(end[1]-v)*t*t*(3.-2.*t)) for t in np.linspace(0,1,13)]
    return np.round(turn+approach,4).tolist()

def verge(base,source,contact):
    e=Section(base)
    check(e.meta['geometry']==source and e.meta['contact']==contact,'Re-survey the service road')
    check(e.meta['rect'][0]<=675 and e.meta['rect'][2]>=803 and
          e.meta['rect'][1]<=-480 and e.meta['rect'][3]>=-463,'Incomplete service road')
    ground=Grade(e,np.fromfile(base/'survey.i16','<i2'))
    roots=np.fromfile(base/'forest.f32','<f4').reshape(-1,6)
    item=Portico(PLAN['id'],'教五组团 · 架空外廊与花带',[PLAN['host']],[736,-11,-469],PLAN['source'],205)
    item.connect(e,ground,PLAN['gallery'])
    change=[]
    # Match roots in the open gallery, including the two at its very ends.
    # Place on the outer grass band, same streaming cell and tree identity.
    for i in PLAN['trees']:
        x,y,z=roots[i,:3].astype(float)
        check(681<x<779 and -469.4<z<-468.5,('Already moved tree',i))
        rz=PLAN['row']
        h=ground.raw(x,rz)
        _,hits=ground.visible.ray(x,rz)
        check(len(hits) and min(abs(hits-h))<.11,('Missing grass',i))
        h=min(hits,key=lambda v:abs(v-h))-.037
        check(np.min(np.hypot(roots[:,0]-x,roots[:,2]-rz))>3.35,('Occupied tree pit',i))
        change.append([i,*np.rint(np.array([x,y,z,x,h,rz])*100).astype(int).tolist()])
    item.desc['transplants']=change
    # Retain openings between planters. Metal posts, the existing gallery
    # and its actual stair landings do not acquire new colliders.
    for j,(left,right) in enumerate(PLAN['beds']):
        item.garden(line([left,-469.69],[right,-469.69],.398),lambda t:.65,ground,.075,j%2==0)
    return item
