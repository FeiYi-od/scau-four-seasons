# SPDX-License-Identifier: MIT
"""Read the installed GLBs and WSP corners independently of the join compiler.
Sample the three walk-ins at Huashan 19. A large visual step can exist even
when the player's underlying contact mesh is continuous.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np

from fixed import Model, read
from parcel_grades import digest
from road_join import route
from roster import check
from section import Field, Section
from verge_pairs import MEADOW, SOD


def field(root,key,suffix):
    index = read(root/'content/authoring/huashan/index.json')
    item, = [r for r in index['sites'] if r['asset']==key]
    path = 'models/'+key+'.glb.gz'
    raw = (root/'public'/path).read_bytes()
    check(digest(raw)==item['glbSHA256'],'Stale asset '+key)
    model = Model(dict(path=path, asset=key, sha256=item['glbSHA256'], origins=[[0,0,0]],
                       bytes=len(raw),rawBytes=len(gzip.decompress(raw))),root)
    part, = [m for m in model.parts() if m.node['name']==key+suffix]
    p = part.positions()[part.index]
    a,b,c = p.transpose(1,0,2)
    return Field(p[np.cross(b-a,c-a)[:,1]>1.e-8])


def profile(root):
    road = field(root,'hsbank','-road_mesh-0')
    entries = field(root,'hsporch','-entries-mesh')
    _,_,paths = route('d19')
    report = {}
    for name,path in paths.items():
        a,b = np.asarray(path.coords[:2])
        d = (b-a)/np.linalg.norm(b-a)
        tangent = np.array([-d[1],d[0]])
        worst = None
        count = 0
        for side in np.arange(-.95,1.,.08):
            previous = None
            for t in np.arange(.7,min(5.71,np.linalg.norm(b-a)),.047):
                x,z = a+d*t+side*tangent
                _,one = road.ray(x,z)
                _,two = entries.ray(x,z)
                check(len(one)+len(two)>0,('Missing ground',name,x,z))
                y = max(one.max(initial=-np.inf),two.max(initial=-np.inf))
                if previous is not None:
                    step = abs(y-previous)
                    if not worst or step>worst['step']:
                        worst = dict(x=x,z=z,step=step)
                previous = y
                count += 1
        report[name] = dict(samples=count,worst=worst)
    return report


def check_seams(scene,stations):
    focused = Section(scene)
    expected = {(x,z):(y,n) for x,z,_,y,_,n in read(stations)}
    check(expected,'Missing paired verges')
    count = {k:[] for k in expected}
    for i,row in enumerate(focused.tris):
        ink = tuple(row['ink'])
        if ink not in (MEADOW,SOD) or focused.scene[focused.si[i]][2]!=0:continue
        for x,y,z in row['p']:
            key = round(float(x),3),round(float(z),3)
            if key in expected:count[key].append((ink,float(y)))
    for key,(y,n) in expected.items():
        hits = count[key]
        check(len(hits)==n and {k for k,_ in hits}=={MEADOW,SOD},('Missing source fan',key))
        check(max(abs(h-y) for _,h in hits)<.00015,('Detached verge',key))
    return dict(stations=len(count),corners=sum(map(len,count.values())))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--prior-engine',type=Path)
    p.add_argument('--out',type=Path)
    p.add_argument('--capture',type=Path)
    p.add_argument('--seams',type=Path)
    a = p.parse_args()
    check(bool(a.capture)==bool(a.seams),'Supply both the local capture and the staged seams.json')
    result = dict(after=profile(Path('.')))
    if a.prior_engine:result['before'] = profile(a.prior_engine)
    if a.capture:result['verge'] = check_seams(a.capture,a.seams)
    if a.out:
        raw = json.dumps(result,indent=2,allow_nan=False)
        with a.out.open('x') as f:f.write(raw+'\n')
    print(json.dumps(result))
    check(len(result['after'])==3 and all(r['worst']['step']<.08 for r in result['after'].values()),
          'A joined path still has a step over 8 cm in 47 mm')


if __name__=='__main__':
    main()
