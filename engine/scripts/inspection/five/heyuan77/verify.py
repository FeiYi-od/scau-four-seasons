# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the released GLB rather than rechecking the author's Blender scene."""
import gzip
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parents[2])]
from inspection.sitefit.fixed import Model
from batch import BASIS,ORIGIN
from contacts import east


def probes():
    for i in range(16):
        yield [0,-1.96-(i+.5)*.28,(i+1)*.17]
    for i in range(20):
        yield east([1.9,-2-.29*(i+.5),-.164*(i+1)])
    for d in np.arange(-1.8,5,.20):
        yield east([1.9,d,0])
    for x in [-.39,.39]:
        for y in np.arange(-1.9,12.79,.22):
            yield [x,y,0]
    for i in range(15):
        d,h=(i+.5)*.28,(i+1)*.16
        yield [.38,12.8+d,h]
        for s in [-1,1]:
            yield [s*(2.4+d),18.56,2.4+h]
            yield [s*(6.6-d),15.78,4.8+h]
            yield [s*(2.4+d),18.56,7.2+h]
        for z in [0,4.8]:
            yield [15.465,28.9+(i+.5)*.3,z+h]
            yield [18.535,33.4-(i+.5)*.3,z+2.4+h]
    for s in [-1,1]:
        for x,y,h in [(1.11,18.21,2.4),(7.32,16.27,4.8),(1.25,15.46,7.2),
                      (1.25,18.61,7.2),(7.8,18.67,9.6),(10.87,18.42,9.6),
                      (10.87,18.44,4.8)]:
            yield [x*s,y,h]
    for i in range(10):
        yield [35.2,40+(i+.5)*.32,-i*.164]
        yield [14.9,55.2925+(i+.5)*.315,-i*.164]
    for i in range(10):
        yield [35.2,48.8+(i+.5)*.31,-1.64-(i+1)*.172]
        yield [14.9,58.4425+(i+.5)*.31,-1.476-(i+1)*.17]
    for i in range(20):
        yield [14.91,36.9+i*.93,0]
    for x,y in [(0,10),(8,30),(-16.5,20),(18,30),(35,31)]:
        yield [x,y,14.695 if x==0 else 14.68]


def sampler(t):
    a,b,c=t.transpose(1,0,2)
    d,e=b-a,c-a
    det=d[:,0]*e[:,1]-d[:,1]*e[:,0]
    lo,hi=t.min(1)-.0002,t.max(1)+.0002

    def heights(x,y):
        ids=np.where((lo[:,0]<=x)&(hi[:,0]>=x)&(lo[:,1]<=y)&(hi[:,1]>=y)&(abs(det)>1e-9))[0]
        dx,dy=x-a[ids,0],y-a[ids,1]
        u=(e[ids,1]*dx-e[ids,0]*dy)/det[ids]
        v=(d[ids,0]*dy-d[ids,1]*dx)/det[ids]
        return (a[ids,2]+u*d[ids,2]+v*e[ids,2])[(u>=-.001)&(v>=-.001)&(u+v<=1.001)]
    return heights


def verify(root,site):
    site=json.loads(site.read_text())
    assert np.array_equal(site['p'],ORIGIN)
    path='models/heyuan77.glb.gz'
    data=(root/'public'/path).read_bytes()
    sha=hashlib.sha256(data).hexdigest()
    mesh=Model(dict(asset='heyuan77',path=path,bytes=len(data),rawBytes=len(gzip.decompress(data)),
                    sha256=sha,origins=[site['p']]),root)
    ids=set()
    faces=[]
    tables=triangles=0
    for part in mesh.parts():
        assert not part.order and sum(n for _,n,_ in part.spans)==len(part.index)*part.copies
        for _,_,uid in part.spans:
            assert uid not in ids and uid.startswith('heyuan77.')
            ids.add(uid)
        assert np.isfinite(part.local).all() and np.linalg.norm(part.attrib('NORMAL'),axis=1).min()>.99
        assert part.attrib('COLOR_0').shape==(len(part.local),4)
        triangles+=len(part.index)*part.copies
        if part.repeated:
            tables+=part.copies
        for k in range(part.copies):
            faces.append(((part.positions(k)-ORIGIN)@BASIS.T)[part.index])
    assert tables==731 and triangles<450000 and len(data)<4300000
    assert len(mesh.g['nodes'])==8 and not mesh.g.get('images')
    assert all('uri' not in b for b in mesh.g['buffers'])
    assert site['road'][-1]==site['entry'] and {r[0] for r in site['trees']}=={7380,7466}
    geo=np.concatenate(faces)
    # Half-space checks work on all triangle vertices. The two test axes come
    # from terrain74/inputs/geo/base.json, with y converted to south-positive z.
    xz=(geo.reshape(-1,3)@BASIS+ORIGIN)[:,[0,2]]
    for way,a,b,width in [(205491394,[830.024,-314.873],[1006.633,-313.079],5),
                          (1149815583,[1006.008,-367.491],[1006.633,-313.079],7.2)]:
        line=np.subtract(b,a)
        signed=(xz-a) @ np.array([-line[1],line[0]])/np.linalg.norm(line)
        assert signed.min()>0 or signed.max()<0,way
        margin=abs(signed).min()-width/2
        print('road margin',way,round(float(margin),3),'m')
        assert margin>.5,way
    visual=sampler(geo)
    support=sampler((np.array(site['support']).reshape(-1,3,3)-ORIGIN)@BASIS.T)
    failures=[]
    samples=list(probes())
    for x,y,h in samples:
        v=visual(x,y)
        s=support(x,y)
        if (not len(v) or abs(v-h).min()>.011 or np.any((v>h+.038)&(v<h+1.82)) or
                not len(s) or abs(s-h).min()>.092):
            failures.append([x,y,h,v.round(3).tolist(),s.round(3).tolist()])
    for f in failures[:8]:
        print('probe',f)
    assert not failures,len(failures)
    print('GLB support/headroom',len(samples),'tables',tables,'triangles',triangles,'sources',len(ids),sha)


if __name__=='__main__':
    verify(Path(sys.argv[1]) if len(sys.argv)>1 else Path('.'),
           Path(sys.argv[2]) if len(sys.argv)>2 else HERE/'site.json')
