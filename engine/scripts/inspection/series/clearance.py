# SPDX-License-Identifier: MIT
"""Continuous steering and spring sweep against the exported triangles.

The rotating wheel fits in an enclosing solid cylinder. Evaluate a conservative
distance to its steering and vertical sweep, with all tyre spin angles included.
The two front wheels may each turn either way to full *inner* lock, an envelope
larger than the Ackermann trajectory. Static body parts, not the other three
wheels or the moving brake pad, are the obstacles.
"""
import argparse
from hashlib import sha256
from pathlib import Path
import gzip
import json
import struct
import numpy as np


def triangles(file):
    data=gzip.decompress(file.read_bytes())
    length=struct.unpack_from('<I',data,12)[0]
    doc=json.loads(data[20:20+length])
    def stream(i):
        a=doc['accessors'][i]
        view=doc['bufferViews'][a['bufferView']]
        n={'VEC3':3,'SCALAR':1}[a['type']]
        return np.frombuffer(data,dtype='<f4' if n==3 else '<u2',count=n*a['count'],
                             offset=28+length+view['byteOffset']).reshape(-1,n)
    for node in doc['nodes']:
        p,=doc['meshes'][node['mesh']]['primitives']
        points=stream(p['attributes']['POSITION'])+np.array(node['translation'])
        yield node['name'],points[stream(p['indices']).reshape(-1,3)]


def sweep(q,w,r,lock,travel):
    x,y,z=np.moveaxis(abs(q),-1,0)
    c,s=np.cos(lock),np.sin(lock)
    h=np.maximum(y-travel,0.)
    # s is the absolute coordinate on the turned axle. Its continuous
    # range has extrema at the endpoints or where the wheel is broadside.
    low=np.maximum(x*c-z*s,0.)
    high=np.where(z*c<x*s,np.hypot(x,z),x*c+z*s)
    d=x*x+z*z+h*h
    # max(s-w, sqrt(d-s*s)-r) is minimised where both terms agree or
    # at an endpoint. The signed result is a lower bound on clearance.
    diff=r-w
    a=np.clip(.5*(np.sqrt(np.maximum(0.,2*d-diff*diff))-diff),low,high)
    return np.maximum(a-w,np.sqrt(np.maximum(0.,d-a*a))-r)


def prove(faces,w,r,lock,travel,goal=.001):
    """Every point of a triangle is within the farthest corner radius
    of its centroid. The bound is 1-Lipschitz. Recursively split only
    triangles where a nearer contact remains possible."""
    lower=np.inf
    for _ in range(15):
        c=faces.mean(1)
        rad=np.linalg.norm(faces-c[:,None],axis=2).max(1)
        d=sweep(c,w,r,lock,travel)
        bad=d-rad<goal
        if not bad.all():lower=min(lower,float(np.min((d-rad)[~bad])))
        if not bad.any():return lower,None
        if np.any(d<goal):
            j=np.argmin(d)
            return float(d[j]),c[j]
        if bad.sum()>150000:break
        a,b,c=np.moveaxis(faces[bad],1,0)
        u=(a+b)/2;v=(b+c)/2;t=(c+a)/2
        faces=np.vstack([np.stack(g,axis=1) for g in [(a,u,t),(b,u,v),(c,v,t),(u,v,t)]])
    raise ArithmeticError('Clearance could not be certified')


def solve(folder,key,stroke=None,report=True,goal=.001,models=None):
    meta=json.loads((folder/(key+'.json')).read_text())
    if stroke is None:stroke=meta['springTravel']
    if not 0<goal<=.25 or not 0<=stroke<=.5:raise ValueError('Invalid clearance parameters')
    source=(models or folder)/(key+'.glb.gz')
    if key!=meta['modelId'] or sha256(source.read_bytes()).hexdigest()!=meta['sha256']:
        raise ValueError('Model and specification mismatch')
    model=dict(triangles(source))
    if set(meta['hubs'])!={'wheelFL','wheelFR','wheelRL','wheelRR'} or set(model)!=set(meta['parts']):
        raise ValueError('Incomplete rig')
    for name,faces in model.items():
        if not np.isfinite(faces).all() or len(faces)!=meta['parts'][name]['triangles']:
            raise ValueError('Invalid mesh '+name)
    failures=[]
    for role,hub in meta['hubs'].items():
        wheel=model[role]-hub
        w=np.max(abs(wheel[...,0]))+.00001
        r=np.linalg.norm(wheel[...,1:],axis=2).max()+.00001
        lock=.725 if role[-2]=='F' else 0.  # src/systems/steering.ts, inner stop
        low=np.inf
        if report:print(role,'width',round(w*2,5),'radius',round(r,5),'travel',stroke)
        for name,source in model.items():
            if name.startswith(('wheel','caliper')):continue
            bounds=np.array([np.hypot(w,r),r+stroke,np.hypot(w,r)])+goal
            # Over the complete door arc, z' = z0 + dz cos(a) - dx sin(a).
            # 0 <= a <= pi/2, and mirroring the left door negates X.
            # A face stays inside its vertices' swept bounds. Even a
            # half-open frameless door must miss the turned tyre.
            if name.startswith(('door','glassDoor')):
                x,y,z=np.moveaxis(source,-1,0)
                door=meta['door']
                if not 0<=door['yaw']<=np.pi/2:raise ValueError('Unsupported door arc')
                x0,_,z0=door['hinge']
                dx=(-x if name.endswith('L') else x)-x0
                near=z0+np.minimum(0,z-z0)-np.maximum(0,dx)
                far=z0+np.maximum(0,z-z0)-np.minimum(0,dx)
                possible=(near.min(1)<hub[2]+bounds[2])&(far.max(1)>hub[2]-bounds[2])&(y.min(1)<hub[1]+bounds[1])
                if possible.any():raise ArithmeticError('Cannot bound swinging '+name+' against '+role)
                continue
            take=np.all((source.min(1)<np.array(hub)+bounds)&(source.max(1)>np.array(hub)-bounds),axis=1)
            if not take.any():continue
            f=source[take]-hub
            base=sweep(f,w,r,lock,stroke)
            if base.min()<goal:
                i=np.unravel_index(base.argmin(),base.shape)
                clearance,p=base[i],f[i]
            else:clearance,p=prove(f,w,r,lock,stroke,goal)
            if p is not None:
                failures.append((role,name,clearance,p+hub))
                if report:print('  ',name,round(clearance*1000,2),'mm at',np.round(p+hub,4))
            low=min(low,clearance)
        if report:print('  bound',round(low*1000,3),'mm')
    return failures


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('folder',type=Path)
    cli.add_argument('key',choices=['so7','cove'])
    cli.add_argument('--models',type=Path,help='Separate directory of GLB files, for example public/models')
    cli.add_argument('--travel',type=float)
    cli.add_argument('--margin',type=float,default=.001)
    args=cli.parse_args()
    bad=solve(args.folder,args.key,args.travel,goal=args.margin,models=args.models)
    if bad:raise SystemExit('Rejected '+str(len(bad))+' wheel/part pairs')
