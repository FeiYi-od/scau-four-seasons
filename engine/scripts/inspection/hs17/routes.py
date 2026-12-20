# SPDX-License-Identifier: MIT
"""Continuous walking routes through the common tower and new landings."""
import json
from pathlib import Path
from contact import axes, place, OPEN, LEVELS


def at(tag,x,y,h):
    return place(tag,[x,y,h]).round(4).tolist()


def stairs(tag,start,end,west=False):
    n = 6 if west else 13 if tag=='12' else 14
    left = axes(tag)[1][n]
    x = left+(3.039 if tag=='13' and not west else 1.066)
    X = left+(1.066 if tag=='13' and not west else 3.039)
    if tag=='12':yy = [-1,-2.2,-4.9,-8.392,-11.092,-12.18]
    elif west:yy = [27.68,26.092,23.392,20.9,18.2,17.08]
    else:yy = [17.08,18.2,20.9,24.392,27.092,28.1]
    p = []
    for i in range(min(start,end),max(start,end)):
        z,Z = LEVELS[i:i+2]
        h = (z+Z)/2
        p.extend(at(tag,x,y,v) for y,v in zip(yy,[z,z,h,h,Z,Z]))
        p.extend(at(tag,X,y,Z) for y in (yy[-1],yy[0]))
    if start>end:p.reverse()
    return p


def path13(level):
    h = LEVELS[level]
    return [[-1035.76,round(h+6.58,4),-381.4],[-1039,round(h+6.58,4),-392.8],
            at('13',70.24,17.10,h),at('13',60.81,17.10,h)]


def refit(raw,dest):
    path = Path('content/campus/corridors.json')
    sites = json.loads(path.read_bytes())
    site = next(r for r in sites if r['id']=='hs')
    b = site['branches']
    a = b['campus.hs.dorm12'][:6]
    e = b['campus.hs.dorm13'][:6]
    t = b['campus.hs.tower']
    b['campus.hs.tower'] = a + stairs('12',1,2) + t[t.index([-1037.4,10.39,-378.2]):]
    b['campus.hs.sky'] = a + stairs('12',1,5) + [[-1034.6,20.9,-378.2],[-1034.6,20.9,-384.4],[-1035.,20.9,-384.8]]
    descent = b['campus.hs.yard'][:6] + [[-1039.4,6.6,-393.4]] + stairs('13',1,0)
    for key in ['campus.hs.yard','campus.hs.west']:
        old = b[key]
        b[key] = descent + [at('13',60.8,17.1,LEVELS[0])] + [at('13',60.8,15.89,-3.586),at('13',60.8,15.55,-3.73),at('13',60.8,15.13,-3.868)] + old[old.index([-1052.4,2.71,-391.2]):]
    (dest/path).parent.mkdir(parents=True,exist_ok=True)
    (dest/path).write_text(json.dumps(sites,ensure_ascii=False,indent=1)+'\n')
    routes = Path('content/authoring/ascent/routes.json')
    courses = json.loads(routes.read_bytes())
    for r in courses:
        if not r['id'].startswith('hs1'):continue
        tag,n = r['id'][2:4],int(r['id'][5])
        r['prefix'] = len(a)+len(stairs('12',1,n))
        h = LEVELS[n]
        x = axes(tag)[1][3 if n==4 else 6]
        y = -1 if tag=='12' else 27.72
        start = path13(n)+[at('13',60.81,y,h)] if tag=='13' else []
        if tag=='12':
            # Confirm both ends of the long gallery before the terrace.
            start = [at(tag,u,y,h)for u in (72.2,62.48,52.2)]
        r['points'] = start+[at(tag,x+1,y,h),at(tag,x-1,y,h),at(tag,x-5.5,y-3,h)]
    (dest/routes).parent.mkdir(parents=True,exist_ok=True)
    (dest/routes).write_text('[\n'+',\n'.join(json.dumps(r,ensure_ascii=False)for r in courses)+'\n]\n')
    rows = json.loads((raw/'rooms.json').read_bytes())
    demos = []
    for key in OPEN:
        r = next(r for r in rows if r['bay']==key)
        tag,n = key[:2],int(key[3])
        start = a+stairs('12',1,n) if n>1 else a if tag=='12' else e
        if tag=='12' and n==1:start += [b['campus.hs.dorm12'][6]]
        if tag=='13':
            start = start+path13(n) if n>1 else start+[at(tag,73.0,17.1,LEVELS[n])]
            if r['d']==-1:
                if n==1:start += [at(tag,60.81,17.1,LEVELS[n])]
                start += [at(tag,60.81,27.72,LEVELS[n])]
        def point(depth,dz=0):
            return at(tag,r['x'],r['y']+depth*r['d'],r['z']+dz)
        entry = start+[point(-1.58 if tag=='13' and r['d']==-1 else -1.14),point(-.44),point(.63),point(3.06)]
        demos.append(dict(id=key,kind=r['kind'],target=point(7.9,1.48),points=entry,end=point(8.04)))
    return site,demos


def probes(site):
    b = site['branches']
    z = LEVELS[0]
    down = b['campus.hs.dorm12'][:6]+stairs('12',1,0)
    aisle = b['campus.hs.yard'][:16]+[at('13',60.8,28.19,z)]
    def path(name,steps):
        return dict(id=name,points=steps[:-1],end=steps[-1])
    return [
        path('east-passage',down+[at('12',76.10,-1,z),at('12',76.10,-12.13,z),at('12',76.10,-13.25,z),at('12',76.10,-14.15,-3.82)]),
        path('west-passage',down+[at('12',50.82,-1,z),at('12',50.82,-12.13,z),at('12',50.82,-13.25,z),at('12',50.82,-14.15,-3.82)]),
        path('bike-aisle',aisle+[at('13',10.74,28.19,z)]),
        path('bike-exit',aisle+[at('13',50.8,28.19,z),at('13',50.8,29.26,z),
                                at('13',50.8,29.82,-3.8),at('13',50.8,30.65,-3.66)]),
        path('west-stair',aisle+[at('13',31.96,28.19,z)]+stairs('13',0,1,True)),
    ]
