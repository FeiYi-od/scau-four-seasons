# SPDX-License-Identifier: MIT
"""SS-003 R3. Before rebatching, use repair(node, primitive, triangles) or
repair_with_source(node, primitive, triangles). WorldGLB float64 (N,3,3),
no game origin offset, node/primitive IDs zero-based. For UV use
np.einsum("ijk,ikl->ijl", weights, data[parents]) for any per-corner float data
(data indexed like xyz, e.g. UV). Preserve source (node,primitive,parents[i]).
This only reshapes the approved five source primitives. No game file I/O.
"""
import hashlib
import numpy as np
from shapely import Polygon, box, get_parts, constrained_delaunay_triangles

PINS = {(21,0):'435d5d391e200d2f48143c0b11cc25c033963a5b7e05894862322e011bcdc411',(22,0):'9c221f3c6e46ec23a227bda3c6813d73e409eb75d2ece20dbe62dd6c1b05c97b',
        (30,0):'7d4193d38efdad8d28e37d5da8194516cb372b901d1844d7e562c7378affc8dd',(31,1):'dfda9df17840493956cde10820b3f242a9e683e310d8dae3bbdad5b8b448bda9',
        (178,1):'6cb3fb4768c2464a7f70a291232db63a067bd328be65945bcd6691e97b05815d'}
ROOFS = {31:(18,40.209999084472656,-56.76000213623047,86.4000015258789,-38.73999786376953),178:(25.2,17.450000762939453,-19.549999237060547,102.10000610351562,-.25)}

def _stairs(node, xyz):
    data = xyz.reshape(-1,12,3,3)
    count = 2 if node==30 else len(data)
    rear = {21:22.25,22:35.80,30:56.80}[node]
    pieces=[]; parents=[]
    for k in range(count):
        p=data[k].copy()
        if node==30:
            hi=-(k+1)*.14
            p[:,:,1]=np.where(p[:,:,1]==p[:,:,1].max(),hi,p[:,:,1])
            front=56.80+.42*(k+1)
            back=56.80+.42*k
        else:
            front=-p[:,:,2].min()
            back=-data[k+1,:,:,2].min() if k+1<count else rear
        # Nested original boxes overlap by .40 m (22) or .45 m (21)
        # at the landings, and every vertical side is duplicated.
        p[:,:,2]=np.where(p[:,:,2]==p[:,:,2].max(),-back,-front)
        # Retain the lateral sides, underside and actual top of each
        # block, but no hidden interior faces buried by a neighbour.
        if node==30 and k==0:
            before=-.28
        elif node!=30 and k>0:
            before=data[k-1,:,:,1].max()
        else:
            before=None
        if before is not None:
            y=p[2:4,:,1]
            y[y==y.min()]=before
        sel=[0,1,2,3,4,5,8,9,10,11]
        pieces.extend(p[sel]); parents.extend(12*k+i for i in sel)
    return np.asarray(pieces),np.asarray(parents),np.broadcast_to(np.eye(3),(len(parents),3,3))

def _roof(node, xyz):
    y,*boxcoords=ROOFS[node]
    # Recover the same float32 corners as the retained plaster cap #66/#235.
    used=box(*np.asarray(boxcoords,dtype='<f4').astype(float))
    xyz=xyz.astype(float)
    faces=[]; parents=[]; weights=[]
    for i,t in enumerate(xyz):
        normal=np.cross(t[1]-t[0], t[2]-t[0])
        if normal[1]<=0 or np.max(np.abs(t[:,1]-y))>3e-6:
            faces.append(t); parents.append(i); weights.append(np.eye(3));continue
        xz=t[:,(0,2)]
        poly=Polygon(xz)
        exposed=poly.difference(used)
        used=used.union(poly)
        source=np.column_stack([xz,np.ones(3)])
        for patch in get_parts(constrained_delaunay_triangles(exposed)):
            if patch.area<1e-9:continue
            uv=np.asarray(patch.exterior.coords)[:3]
            if patch.exterior.is_ccw:uv=uv[::-1]
            w=np.linalg.solve(source.T,np.column_stack([uv,np.ones(3)]).T).T
            tri=w@t
            if np.min(w)<-1e-6: raise ValueError("SS-003 roof escaped parent")
            tri[:,(0,2)]=uv
            wound=tri.astype("<f4")
            if np.cross(*(wound[1:]-wound[0]))[1]<=0:continue
            faces.append(tri);parents.append(i);weights.append(w)
    return np.asarray(faces),np.asarray(parents),np.asarray(weights)

def adjust(node,prim,xyz):
    key=node,prim
    if key not in PINS:
        return xyz,np.arange(len(xyz)),np.broadcast_to(np.eye(3),(len(xyz),3,3))
    xyz=np.asarray(xyz,dtype='<f4')
    if xyz.ndim!=3 or xyz.shape[1:]!=(3,3) or hashlib.sha256(xyz.tobytes()).hexdigest()!=PINS[key]:
        raise ValueError('Changed SS-003 local coordinates '+str(key))
    v,p,w=(_roof if node in ROOFS else _stairs)(node, xyz)
    return v.astype('<f4'),p,w

# Retained paired landing/platform surfaces. Never cut their exclusive areas.
PAIR={(26,0):'8628a7072ee3611d88a301d6ce874a62bb249561ff0511f3e696752a65f5d61c',
      (30,1):'9af2b0fc7d7377c1ffeda839b967714faa76143cee1b8af44065a947de619dc9',
      (66,0):'ec71746288ab84b35f04921ee98951abacf3f924619000d3b2d24bb17e407540',
      (235,0):'9fff0745d40987d5f427579a9b1000820f60eaed4ea521978c6fbf7a0bf9872d',
      (261,0):'35cd6b6dc18a0a163029e998c7106ad68ff8461386512e533d850e663652ea6e'}
TRANSLATION=np.array([123.76100158691406,5.099999904632568,-146.13499450683594])

def repair_with_source(node,primitive,triangles):
    key=node,primitive
    if key not in PINS and key not in PAIR:
        return triangles,np.arange(len(triangles)),np.broadcast_to(np.eye(3),(len(triangles),3,3))
    p=np.asarray(triangles,dtype=float)
    if p.ndim!=3 or p.shape[1:]!=(3,3):
        raise ValueError('Missing SS-003 world triangles')
    y=.0017889617010951042
    # Blender wrote an approximately unit quaternion. Reconstruct either
    # reader convention and accept only a full source match.
    for unit in (2/(1+y*y),2.0):
        c=1-unit*y*y; s=unit*y
        rot=np.array([[c,0,s],[0,1,0],[-s,0,c]])
        raw=(p-TRANSLATION)@np.linalg.inv(rot).T
        raw[abs(raw)<1e-10]=0
        # glTF Z = -V. Restore the source sign bit at the south facade.
        raw[:,:,2][raw[:,:,2]==0]=-0.0
        local=raw.astype('<f4')
        if hashlib.sha256(local.tobytes()).hexdigest()!=PINS.get(key,PAIR.get(key)):continue
        if np.max(abs(raw-local))>1e-9:continue
        if key in PAIR:
            return triangles,np.arange(len(p)),np.broadcast_to(np.eye(3),(len(p),3,3))
        f,ids,w=adjust(node,primitive,local)
        out=f@rot.T+TRANSLATION
        untouched=(local[ids]==f).all((1,2))
        out[untouched]=p[ids[untouched]]
        if node in (21,22):
            from .stair_bevel import bevel
            # Ordered, signed 6- and 15-riser flights. _stairs kept the
            # front pair at offsets 2:4 and uphill side at offsets 0:2.
            flight = out.reshape(6 if node==22 else 15, 10, 3, 3)
            edges = [(q[2,1], q[2,2], (q[0,1]-q[0,2])[[0,2]]) for q in flight]
            faces, parents, uv = bevel(out, edges, run=.03, drop=.03)
            return faces, ids[parents], uv @ w[parents]
        return out,ids,w
    raise ValueError("Changed SS-003 R3 pose or source: "+str(key))

def repair(node:int, primitive:int, triangles:np.ndarray)->np.ndarray:
    return repair_with_source(node,primitive,triangles)[0]
