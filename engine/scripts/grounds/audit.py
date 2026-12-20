# SPDX-License-Identifier: MIT
"""Validate the two stairways against exported geometry, independent of Rapier.
Usage: python3 -B audit.py <tools-directory-with-verify.py> <export-directory> <grounds.json>
"""
from pathlib import Path
import sys,json,hashlib
import numpy as np

tools,root,contacts=map(Path,sys.argv[1:])
sys.path.insert(0,str(tools.resolve()))
from verify import read_cache, read_gltf, support, crossed

def circuit():
    xz=[[118.2,506.22],[120.86,506.22],[131.4,506.22],[178.15,506.22],
        [178.15,499.18],[181.7,499.18],[196.4,499.18],[198,499.18],[198,489.2]]
    for i,(a,b) in enumerate(zip(xz,xz[1:])):
        u=np.array(a,float)
        v=np.array(b,float)
        normal=(v-u)/np.linalg.norm(v-u)
        side=np.array([-normal[1],normal[0]])
        if i in [1,5]:
            for j in range(32):
                h=.1+.16*(1+j if i==1 else 32-j)
                start=u+(v-u)*(j/32)
                end=u+(v-u)*((j+1)/32)
                yield i,j,start,end,side,h
        else:
            yield i,0,u,v,side,.1 if i in (0,6,7) else 5.22

def audit(it):
    triangles=[]
    names=[]
    id=[]
    for name,g in it:
        sel=(g[:,:,0].max(1)>117.72)&(g[:,:,0].min(1)<198.38)&(g[:,:,1].max(1)>.03)&(g[:,:,1].min(1)<7.35)&(g[:,:,2].min(1)<507.1)&(g[:,:,2].max(1)>488.8)
        if not sel.any():continue
        id.append(np.full(int(sel.sum()),len(names)))
        names.append(name)
        triangles.append(g[sel])
    tri=np.concatenate(triangles)
    ids=np.concatenate(id)
    low,high=tri.min(1),tri.max(1)
    count=0
    max_delta=0.
    gaps=[]
    hits=[]
    for i,j,a,b,side,h in circuit():
        stations=max(4,int(np.ceil(np.linalg.norm(a-b)/.045)))
        lanes=np.vstack([np.linspace(a,b,stations,endpoint=False)+.5*(b-a)/stations+side*d for d in (-.255,0,.255)])
        p=np.c_[lanes[:,0],np.full(len(lanes),h),lanes[:,1]]
        lo=p.min(0)-[.30,.05,.30]
        hi=p.max(0)+[.30,1.90,.30]
        zone=(low<hi).all(1)&(high>lo).all(1)
        floor=zone&(high[:,1]<h+.054)&(np.ptp(tri[:,:,1],axis=1)<.0015)
        foot=support(tri[floor],p)
        delta=np.max(abs(foot-h))
        max_delta=max(delta,max_delta)
        if delta>.030:gaps.append([i,j,p[np.argmax(abs(foot-h))].round(3).tolist()])
        # Capsule may overlap the next riser, but no object can intersect above step height.
        lo[1]=h+.193
        lo[[0,2]]=np.minimum(a,b)-.289
        hi[[0,2]]=np.maximum(a,b)+.289
        blocked=zone&(high[:,1]>lo[1])
        cut=crossed(tri[blocked],lo,hi)
        if np.any(cut):
            bad=tri[blocked][cut]
            hits.append([i,j,[names[n] for n in set(ids[blocked][cut])],bad.min((0,1)).round(3).tolist(),bad.max((0,1)).round(3).tolist()])
        count+=len(lanes)
    for label,errors in [('gaps',gaps),('obstructions',hits)]:
        print(label,len(errors),errors[:6])
    if gaps or hits:raise ValueError('broken circuit')
    print('passed',count,'vertical samples, max height error',round(1000*max_delta,2),'mm')

def boxes():
    rows=json.loads(contacts.read_text())['boxes']
    boxes={q['id']:q for q in rows}
    assert len(boxes)==len(rows)
    for i,j,a,b,side,h in circuit():
        if i not in (1,5):continue
        key=('west' if i==1 else 'east')+'-step-%02d'%((j+1) if i==1 else 32-j)
        row=boxes[key]
        assert abs(row['center'][1]+row['size'][1]*.5-h)<.000001
        assert np.allclose(np.array(row['center'])[[0,2]],(a+b)*.5,atol=.000001,rtol=0)
    # Existing 1F paths and calls for the two independent vehicles must stay clear.
    arena=json.loads((root/'arena.json').read_text())
    points=[]
    for line in arena['paths'].values():
        for a,b in zip(line,line[1:]):
            points.extend(np.linspace(a,b,max(2,int(np.ceil(np.linalg.norm(np.subtract(a,b))/.0625)))))
    for x,z,axis in [(102,466,2),(105,466,2),(154,493,2),(157,493,2),(116.4,492,0),(143.5,505,0)]:
        for offset in np.linspace(-1,1,9):
            p=np.array([x,.1,z])
            p[axis]+=offset
            points.append(p)
    points=np.asarray(points)
    for row in rows:
        center=np.array(row['center'])
        extent=np.array(row['size'])*.5
        active=(center[1]+extent[1]>points[:,1]+.2)&(center[1]-extent[1]<points[:,1]+1.85)
        if not np.any(active):continue
        yaw=row.get('yaw',0)
        co,si=np.cos(yaw),np.sin(yaw)
        d=(points[active]-center)[:,[0,2]]@np.array([[co,si],[-si,co]])
        dist=np.linalg.norm(np.maximum(abs(d)-extent[[0,2]],0),axis=1)
        assert dist.min()>.31,(points[active][dist.argmin()],row)
    print('passed',len(points),'previous route and parking clearances')
if __name__=='__main__':
    audit(read_gltf((root/'arena.glb').read_bytes()))
    audit(read_cache(root/'cache',hashlib.sha256((root/'arena.blend').read_bytes()).hexdigest()))
    boxes()
