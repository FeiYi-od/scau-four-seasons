# SPDX-License-Identifier: MIT
"""Resolve coincident corners and edge cuts in integer survey coordinates.

Different WSP blocks use 0.5, 1 or 2 millimetres per step. Independently
rounding a new kerb intersection in both coordinate frames opens a split,
even when it came from the same line. Only fit the selected ground cohort.
"""
from collections import defaultdict
import numpy as np

class Lattice:
    def __init__(self,p,frames,selected,scope,flush=None):
        self.flush=flush
        self.source=p
        self.frames=frames
        self.selected=selected
        steps=np.array([frames[i][-1]for i in selected])
        self.pitch=float(steps.max())
        if np.max(abs(self.pitch/steps-np.rint(self.pitch/steps)))>1.e-7:
            raise ValueError('Incompatible presentation grid')
        self.by_face={}
        points=defaultdict(list)
        for k in selected:
            frame=frames[k]
            anchor=frame[1:4];step=frame[-1]
            xyz=np.rint((p[k].astype(float)-anchor)/step)*step+anchor
            self.by_face[k]=xyz
            for j,v in enumerate(xyz):
                points[tuple(np.rint(v[::2]*10000).astype(int))].append((v[1],step,k,j))
        self.changed=0
        for (x,z),values in points.items():
            if len(values)<2 or not scope(x/10000,z/10000):continue
            # Old asphalt, gutter and verge had distinct artificial offsets.
            # A single new running surface retires that step in the lane.
            limit=.03001 if flush and flush(x/10000,z/10000) else .00201
            groups=[]
            for item in sorted(values):
                if not groups or item[0]-groups[-1][0][0]>limit:
                    groups.append([])
                groups[-1].append(item)
            # Separate a meaningful step, buried slab or kerb. A seam is
            # eligible within one native grid unit away from the new lane.
            for group in groups:
                if len(group)<2:continue
                common=max(row[1] for row in group)
                y=np.rint(np.mean([row[0]for row in group])/common)*common
                if any(abs(h-y)>.00001 for h,_,_,_ in group):self.changed+=1
                for _,_,k,j in group:self.by_face[k][j,1]=y

    def cuts(self,xyz,abc,origin,step):
        # Endpoints stay bit-exact, generated positions are shared by all
        # contributors including a neighbour whose origin lies on another page.
        q=np.rint(np.round(xyz/self.pitch,5))*self.pitch
        for pos in abc:
            match=np.max(abs(xyz[:,:,[0,2]]-pos[::2]),axis=2)<.00002
            q[match]=pos
        return np.rint((q-origin)/step).astype(int)

def odd_parts(result,paint):
    """The WSP hit resolver stores additional children in pairs. Split an
    integer edge only if its bisector is *exactly* representable in 3D."""
    if len(result)%2:return
    options=[]
    for j,tri in enumerate(result):
        for k in range(3):
            delta=tri[k]-tri[(k+1)%3]
            n=np.gcd.reduce(abs(delta))
            if n>1:options.append((np.dot(delta,delta),j,k,n))
    if not options:raise ValueError('No exact grid bisection')
    _,j,k,n=max(options)
    p,q,r=np.roll(result[j],-k,axis=0)
    mid=p+((q-p)//n)*(n//2)
    result[j]=np.stack((p,mid,r));result.append(np.stack((mid,q,r)))
    paint.append(paint[j])


def conform(lattice,patches,area):
    """Split a long source edge at its shorter neighbour's vertices.

    Work before the WSP pair packing. All points have a single canonical
    position in metres, even when the source files have different frames.
    Only newly continuous road sections can give up their old asphalt lip.
    """
    import shapely as sh
    nodes=defaultdict(list)
    world={}
    pitch=lattice.pitch
    for k,(raw,tri,paint) in patches.items():
        frame=lattice.frames[k]
        pts=tri*frame[-1]+frame[1:4]
        world[k]=pts
        for i,face in enumerate(pts):
            for j,p in enumerate(face):
                if lattice.flush(p[0],p[2]):
                    nodes[tuple(np.rint(p[::2]*10000).astype(int))].append((k,i,j))
    # Rejoin near-coincident cut intersections. Avoid combining two
    # intentional vertices of the same tiny triangle.
    keys=sorted(nodes)
    xy=np.array(keys)*.0001
    tree=sh.STRtree(sh.points(xy))
    seen=set();anchors=[]
    for ix,key in enumerate(keys):
        if ix in seen:continue
        use=[j for j in tree.query(sh.Point(xy[ix]),predicate='dwithin',distance=pitch*1.01)if j not in seen]
        ids=[v for j in use for v in nodes[keys[j]]]
        if len({(k,i)for k,i,_ in ids})!=len(ids):
            ids=nodes[key];use=[ix]
        seen.update(use)
        ps=np.stack([world[k][i,j]for k,i,j in ids])
        if np.ptp(ps[:,1])>.03:continue
        q=np.rint(np.round(ps.mean(0)/pitch,7))*pitch
        for k,i,j in ids:world[k][i,j]=q
        anchors.append(q)
    points=np.array(anchors)
    tree=sh.STRtree(sh.points(points[:,::2]))
    split=0
    for k,(before,_,paint) in patches.items():
        frame=lattice.frames[k];origin=frame[1:4];step=frame[-1]
        triangles=[];slots=[]
        for tri,coating in zip(world[k],paint,strict=True):
            todo=[tri]
            for a,b in zip(tri,np.roll(tri,-1,axis=0)):
                v=b-a
                length=np.linalg.norm(v[::2])
                if length<.015:continue
                line=sh.LineString([a[::2],b[::2]])
                marks=[]
                for index in tree.query(line,predicate='dwithin',distance=pitch*.91):
                    q=points[index]
                    t=(q-a)[::2]@v[::2]/(length*length)
                    if min(t,1.-t)*length<.003 or abs((a+t*v-q)[1])>.018:continue
                    marks.append((t,index))
                left=a
                for _,index in sorted(marks):
                    q=points[index]
                    for at,part in enumerate(todo):
                        match=[j for j in range(3)if np.array_equal(part[j],left)and np.array_equal(part[(j+1)%3],b)]
                        if not match:continue
                        third=part[(match[0]+2)%3]
                        if np.array_equal(third,q):break
                        todo[at]=np.array([left,q,third]);todo.append(np.array([q,b,third]))
                        split+=1
                        break
                    left=q
            triangles.extend(np.rint((np.array(todo)-origin)/step).astype(int))
            slots.extend([coating]*len(todo))
        sign=area(before[None])[0]
        odd_parts(triangles,slots)
        out=np.stack(triangles);signed=area(out)
        if not (len(out)<=97 and np.max(abs(out))<=32767 and np.all(sign*signed>0)):
            raise ValueError(('Invalid shared T vertices',k,signed))
        patches[k]=(before,out,slots)
    return split
