# SPDX-License-Identifier: MIT
"""Scan exposed surfaces for large unblocked protrusions.

The 2D reachability check is conservative. It does not simulate turns, jumps,
doors, or the two sloping stair runs (checked individually by audit.py).
Usage: python3 -B scripts/grounds/perimeter.py "$SOURCE/tools" "$OUT"
"""
from collections import deque
from pathlib import Path
import base64
import json
import sys
import numpy as np

def side_halls():
    data=json.loads(Path('src/view/grounds/wings.json').read_bytes())
    raw=base64.b64decode(data['packed'])
    xyz=np.frombuffer(raw,dtype=[('x','<i2'),('y','<i2'),('z','<u2')],count=data['vertices'])
    pts=np.stack([xyz['x'],xyz['y'],xyz['z']],1)*.01
    indices=np.frombuffer(raw,dtype=[('a','<u2'),('b','<u2'),('c','<u2'),('color','u1')],offset=len(xyz)*6)
    return pts[np.stack([indices['a'],indices['b'],indices['c']],1)]

def flood(blocked,start):
    # Edges are closed; the four neighbours of any open cell are valid.
    blocked[0,:]=blocked[-1,:]=blocked[:,0]=blocked[:,-1]=1
    width=blocked.shape[1]
    queue=deque([start[0]*width+start[1]])
    raw=bytearray(blocked.tobytes())
    delta=[-1,1,width,-width]
    assert raw[queue[0]]==0,'spawn obstructed'
    raw[queue[0]]=2
    while queue:
        i=queue.popleft()
        for d in delta:
            j=i+d
            if raw[j]==0:
                raw[j]=2
                queue.append(j)
    return np.frombuffer(raw,dtype='u1').reshape(blocked.shape)==2

def scan(meshes,boxes,top,bounds,spawn,step):
    x0,z0,x1,z1=bounds
    X=np.arange(x0,x1,step)
    Z=np.arange(z0,z1,step)
    grid=np.zeros((len(X),len(Z)),dtype='u1')
    if top>1.5:
        grid[:]=1
        for id in ['gallery-deck','gallery-east-landing']:
            floor=next(r for r in boxes if r['id']==id)
            x,_,z=floor['center']
            a,_,b=np.array(floor['size'])*.5
            grid[np.ix_(np.abs(X-x)<=a,np.abs(Z-z)<=b)]=0
    for r in boxes:
        x,y,z=r['center']
        a,h,b=np.array(r['size'])*.5
        if y+h<=top+.197 or y-h>top+1.76:continue
        yaw=r.get('yaw',0)
        co,si=np.cos(yaw),np.sin(yaw)
        u=np.where(abs(X-x)<a+abs(b*si)+.32)[0]
        v=np.where(abs(Z-z)<b+abs(a*si)+.32)[0]
        if not len(u) or not len(v):continue
        dx,dz=np.ix_(X[u]-x,Z[v]-z)
        s=np.maximum(0,abs(dx*co-dz*si)-a)
        t=np.maximum(0,abs(dx*si+dz*co)-b)
        # Player radius 29 cm plus the controller's 12 mm contact offset.
        grid[np.ix_(u,v)]|=(s*s+t*t<.302**2)
    if top<1.5:grid[:,Z>=518.25]=1
    reach=flood(grid,[round((spawn[0]-x0)/step),round((spawn[1]-z0)/step)])
    print('floor',top,'reachable',reach.sum(),'cells',round(reach.sum()*step*step,2),'m²')
    if top<1.5:
        outside=(X[:,None]<84)|(X[:,None]>200.12)|(Z[None,:]<449)
        assert not (outside&reach).any(),'open perimeter'
    # Four-cell diamond dilation accounts for most of the capsule while
    # allowing for sampling error, rounded corners and small trim pieces.
    hull=reach.copy()
    for _ in range(4):
        prior=hull.copy()
        hull[1:,:]|=prior[:-1,:]
        hull[:-1,:]|=prior[1:,:]
        hull[:,1:]|=prior[:,:-1]
        hull[:,:-1]|=prior[:,1:]
    for name,t in meshes:
        lo=t.min(1)
        hi=t.max(1)
        m=(lo[:,0]<x1)&(hi[:,0]>x0)&(lo[:,2]<z1)&(hi[:,2]>z0)&(lo[:,1]<top+1.68)&(hi[:,1]>top+.27)
        if not m.any():continue
        tris=t[m]
        # Probe vertices, edge midpoints, centroids and clipped crossings of
        # the shins and crown. The tests also sample doors and stairs directly.
        a=tris.reshape((-1,3))
        b=np.roll(tris,-1,axis=1).reshape((-1,3))
        p=[a,b,(a+b)/2,tris.mean(1)]
        for h in [top+.29,top+1.65]:
            d=b-a
            d[d[:,1]==0,1]=1e-9
            p.append(a+d*np.clip((h-a[:,1])/d[:,1],0.,1.)[:,None])
        p=np.concatenate(p)
        p=p[(p[:,1]>=top+.27)&(p[:,1]<=top+1.68)]
        ids=((p[:,[0,2]]-[x0,z0])/step).round().astype(int)
        ok=((ids>0)&(ids<grid.shape)).all(1)
        bad=p[ok][hull[tuple(ids[ok].T)]]
        if len(bad):
            raise ValueError((name,'unblocked visual probes',len(bad),bad[:5].round(3).tolist()))

if __name__=='__main__':
    tools,root=map(Path,sys.argv[1:])
    sys.path.insert(0,str(tools.resolve()))
    from verify import read_gltf
    scene=json.loads((root/'arena.json').read_bytes())
    grounds=json.loads(Path('content/venues/grounds.json').read_bytes())
    boxes=grounds['boxes']+[b for b in scene['boxes'] if b['id'] not in grounds['replaces']]
    meshes=[(name,t) for name,t in read_gltf((root/'arena.glb').read_bytes()) if name in ('facade','plaza','foyer')]
    meshes.append(('side halls',side_halls()))
    scan(meshes,boxes,.1,[83,448,201,519],[97,467],.055)
    scan(meshes,boxes,5.22,[129,495,198,511],[142,506],.05)
