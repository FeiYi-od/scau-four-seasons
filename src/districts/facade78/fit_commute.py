# SPDX-License-Identifier: MIT
"""Fit six *existing* R57 collection instances to a shelter and two paving strips.
This optional preflight runs outside Blender. Rebuilding the .blend reads the saved fit.
Usage: python -B fit_commute.py <R74.4 terrain74 root> <fresh output.json>
"""
from pathlib import Path
import json,math,argparse
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.optimize import root

# Original ID, site, x/y in canopy world or in shop apron, yaw in degrees.
# These numbers describe an illustration of parking, not real-time rental inventory.
MOVES=[
 (127,'ts-park-78',893.704,-520.114,-84.1),
 (129,'ts-park-78',894.897,-520.026,-93.2),
 (131,'ts-park-78',894.021,-526.517,83.7),
 (133,'ts-park-78',899.993,-526.461,89.6),
 (125,'ts-shop-13',-5.356,-2.721,-2.1),
 (132,'ts-shop-13',5.116,-2.73,177.2)
]


def apron(u):
    return -.299+min(u+4.25,0)*.0105+max(u-3.25,0)*.0105


def grade(xy):
    # Recreate precisely the two triangles from shop.apron, not just a linear slope.
    x,y=xy.T
    xs=np.floor(x/1.054)*1.054
    u=(x-xs)/1.051
    v=(y+2.981)/.849
    a=np.vectorize(apron)(xs);b=np.vectorize(apron)(xs+1.051)
    return -4.8+np.where(u>=v,a*(1-u)+b*(u-v)-.299*v,a*(1-v)-.299*v)


def prepare(f):
    poses=json.loads((f/'curbbase/posed743.json').read_text(encoding='utf8'))
    mats=np.load(f/'model/cycle743.npz')
    hulls=np.load(f/'curbbase/cycle_hulls.npz')
    index={int(r[0].split(' · ')[1]):i for i,r in enumerate(poses) if r[0].startswith('R57 · ')}
    if len(index)!=225:raise ValueError('Expected R74.4 reference population')
    res=[]
    for ident,sid,x,y,angle in MOVES:
        i=index[ident]
        name,_,key,_,_,scale=poses[i]
        assert '泰山公寓' in name
        pts=hulls[key]*np.array(scale)
        # Use entire contact patches, including the foot of the kickstand.
        low=pts[pts[:,2]<.045]
        masks=[(low[:,0]*s>.284)&(abs(low[:,1])<.109)for s in (1,-1)]+[abs(low[:,1])>.109]
        yaw=math.radians(angle)
        z=-.800311158136 if sid=='ts-park-78' else -5.099
        def place(a,q):
            return Rotation.from_euler('xyz',[a[0],a[1],yaw]).apply(q)+[x,y,a[2]]
        def test(a):
            r=place(a,low)
            heights=grade(r[:,:2]) if sid=='ts-shop-13' else z
            h=r[:,2]-heights
            return [float(np.min(h[j])) for j in masks]
        a=root(test,[0,0,z],tol=1.e-11).x
        offsets=test(a)
        assert max(map(abs,offsets))<.0001
        bound=place(a,pts)
        if sid=='ts-shop-13':
            assert (np.abs(bound[:,0])>4.101).all()
            assert bound[:,1].max()<-2.322 and bound[:,1].min()>-3.226
            # The whole tire contact sits on the apron rather than straddling its edge.
            assert place(a,low)[:,1].min()>-2.983
            theta=math.atan2(-21.164,.082)
            u=math.cos(theta);v=math.sin(theta)
            x,y=1013.32+x*u-y*v,-499.156+x*v+y*u
            yaw+=theta
        else:
            assert abs(bound[:,1]+523.2).min()>2.10
            assert abs(bound[:,1]+523.2).max()<5.78
            phase=(bound[:,0]-892.921)%4.872
            assert phase.min()>.24 and phase.max()<4.60
        res.append(dict(name=name,origin=key[5:],site=sid,pos=[x,y,a[2]],rot=[a[0],a[1],yaw],
                        old_xyz=mats['pos'][i].tolist(),old_rot=mats['rot'][i].tolist(),
                        maximum_contact_error_m=max(map(abs,offsets))))
    return res


if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('terrain',type=Path)
    ap.add_argument('output',type=Path)
    a=ap.parse_args()
    data=prepare(a.terrain)
    with a.output.open('x',encoding='utf8') as f:json.dump(data,f,ensure_ascii=False,indent=2)
