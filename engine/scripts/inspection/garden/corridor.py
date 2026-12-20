# SPDX-License-Identifier: MIT
"""Compile a shared, measured verge into the authored street, shade and contact fixtures."""
from pathlib import Path
import json
import numpy as np

CARD=Path(__file__).resolve().parents[3]/'content/authoring/roads/arboretum.json'

def description(ridge,card=CARD):
    data=json.loads(card.read_bytes())
    if data['schema']!=1 or not data['way'].endswith('.0'):raise ValueError('Road source')
    if ridge.ways[int(data['way'].split('.')[0])]!=data['line']:raise ValueError('Re-survey the arboretum street')
    s=data['shoulder']
    if not 0<s['asphalt']<s['kerb']<=s['tie']<s['verge']:raise ValueError('Shoulder order')
    return data

def ease01(t):
    t=np.clip(t,0,1)
    return t*t*(3.-2.*t)

def landing(ridge,d,y):
    """Constant-slope descent with eased end grades between the park fork and the older, flat forecourt.
    End below the slab to avoid a sheet of coincident faces. The ramp has
    the same section on the asphalt, shoulder and the support triangles.
    """
    data=ridge.street
    s=data['shoulder'];g=data['landing']
    dx=g['endX']-g['startX']
    if dx<1:raise ValueError('Empty transition')
    x=ridge.x
    a,b=g['inRun'],g['outRun']
    if a+b>dx or min(a,b)<1:raise ValueError('Transition run')
    station=x-g['startX']
    def roll(t,w):
        # Integral of smoothstep. Slope and curvature both join the tangent.
        f=np.clip(t/w,0,1)
        return w*f**3*(1-.5*f)+np.maximum(t-w,0)
    pitch=(g['endY']-g['height']-.5*a*g['grade'])/(dx-.5*(a+b))
    course=g['height']+g['grade']*station+(pitch-g['grade'])*roll(station,a)-pitch*roll(station-dx+b,b)
    course-=np.maximum(station-dx,0)*.096
    join=ease01((station+1.25)/2.5)*(1.-ease01((d-s['tie'])/(s['verge']-s['tie'])))
    return y+(course-y)*join

def distance(points,way):
    p=np.array(points)[:,None,:]
    a=np.array(way[:-1]);edge=np.diff(way,axis=0)
    t=((p-a)*edge).sum(axis=2)/np.maximum(.00001,(edge*edge).sum(axis=1))
    return float(np.linalg.norm(p-a-edge*np.clip(t,0,1)[:,:,None],axis=2).min())

def resolve(boxes,ridge,card=CARD):
    data=description(ridge,card)
    way=data['line']
    lookup={b['id']:b for b in boxes}
    if len(lookup)!=len(boxes):raise ValueError('Duplicate fixture')
    changes={}
    for record in data['fixtures']:
        name=record['id']
        if name in changes:raise ValueError('Duplicate ownership '+name)
        old=lookup[name]
        x,y,z=record['from'];w,h,d=record['size']
        regraded=record['from']
        if 'root' in record:
            regraded=[x,round(float(max(.10,ridge.sample(x,z))+h*.5),4),z]
            x,z=record['root']
            y=round(float(max(.10,ridge.sample(x,z))+h*.5),4)
        else:
            low,high=record['keepZ']
            if low<z-d*.5-.001 or high>z+d*.5+.001 or low>=high:raise ValueError('Check rail '+name)
            z=round((low+high)*.5,4);d=round(high-low,4)
        center=[x,y,z];size=[w,h,d]
        if (old['center'],old['size']) not in [(record['from'],record['size']),(regraded,record['size']),(center,size)]:
            raise ValueError('Re-survey changed fixture '+name)
        ends=np.linspace(-.5,.5,31)
        probes=[(x+k*w,z+u*d) for k in [-.5,.5] for u in ends]
        if distance(probes,way)<data['width']*.5+data['clearance']:raise ValueError('Carriageway overlap '+name)
        if distance(probes,ridge.ways[854396418])<3.48+data['clearance']:raise ValueError('Gate driveway overlap '+name)
        changes[name]=(center,size)
    for name,(center,size) in changes.items():
        lookup[name].update(center=center,size=size)
    return changes
