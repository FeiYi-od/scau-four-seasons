# SPDX-License-Identifier: MIT
"""Recognize repeated rail profiles after Blender has re-indexed each storey."""
from collections import defaultdict
import numpy as np
from scipy.spatial import cKDTree


def components(t,n):
    # Join only by vertex id. Adjacent pieces with touching coordinates
    # remain separate even when steel and concrete meet at the same point.
    edges = t[:,[0,1,1,2,2,0]].reshape(-1,2)
    ix = np.arange(n)
    while True:
        y = ix.copy()
        a,b = ix[edges].T
        np.minimum.at(y,np.maximum(a,b),np.minimum(a,b))
        y = y[y]
        if np.array_equal(ix,y):break
        ix = y
    assert (ix[t]==ix[t[:,:1]]).all()
    _,inv,count = np.unique(ix[t[:,0]],return_inverse=True,return_counts=True)
    return np.split(np.argsort(inv.ravel(),kind='stable'),np.cumsum(count[:-1]))


def winding(faces):
    # Cyclically rotate each triplet and sort rows, never reverse winding.
    start = np.argmin(faces,axis=1)
    ordered = faces[np.arange(len(faces))[:,None],(start[:,None]+np.arange(3))%3]
    return ordered[np.lexsort(ordered.T)]


class Prototype:
    def __init__(self,p,faces):
        self.tree = cKDTree(p)
        self.triangles = faces
        self.order = winding(faces)
        self.uses = []
        self.error = 0.

    def identical(self,p,faces):
        # 0.08 mm cap on *all* vertices, allowing only subpixel float32
        # noise. Refuse a relabelled nearest neighbour or changed diagonal.
        d,k = self.tree.query(p,distance_upper_bound=.00008)
        if d.max()>=.00008 or len(np.unique(k))!=len(k):return False
        if not np.array_equal(winding(k[faces]),self.order):return False
        self.error = max(self.error,float(d.max()))
        return True


def rails(entries,model):
    groups = defaultdict(list)
    for p,t,styles,slots,colors,ref in entries:
        for part in components(t,len(p)):
            if len(part)<80 or styles[part[0]] not in ('paint','strip') or not np.all(slots[part]==slots[part[0]]):continue
            indices,tri = np.unique(t[part],return_inverse=True)
            tri = tri.reshape(-1,3)
            v = p[indices]
            offset = v.min(0)
            v -= offset
            color = colors[part[0]]
            key = len(tri),len(v),tuple(np.rint(np.ptp(v,axis=0)*500)),tuple(color)
            choices = groups[key,styles[part[0]]]
            for batch in choices:
                if batch.identical(v,tri):break
            else:
                batch = Prototype(v,tri)
                choices.append(batch)
            batch.uses.append((styles,part,offset,ref))
    count = shared = 0
    worst = 0
    for ((_,_,_,color),material),choices in groups.items():
        for batch in choices:
            t,uses = batch.triangles,batch.uses
            if len(t)*len(uses)<5000 or len(uses)<4:continue
            matrices,refs = [],[]
            for styles,part,offset,ref in uses:
                styles[part] = ''
                matrices.append((offset,[0,0,0,1],[1,1,1]))
                refs.append(ref)
            label = 'hs17-rail-'+str(count)
            model.add_part(label,material,batch.tree.data,t,np.broadcast_to(color,(len(t),3)),refs,matrices)
            hints = model.nodes[-1]['extras']
            span = np.ptp(batch.tree.data,axis=0)
            if max(span)<.1:
                hints['siteBands'] = dict(near=3,reach=6,faces=[])
            elif len(t)>650 and span[0]>2 and span[1]<.08:
                # Thin repeated arcs must remain continuous from the
                # street. At distance keep the top and side strips along
                # every bend. The near draw still uses the entire mesh.
                a,b,c = batch.tree.data[t].transpose(1,0,2)
                normal = np.cross(b-a,c-a)
                normal /= np.maximum(np.linalg.norm(normal,axis=1,keepdims=True),1e-14)
                score = np.maximum(abs(normal[:,1]),abs(normal[:,2]))
                ids = np.argsort(-score,kind='stable')[:min(512,len(t)//3)]
                hints['siteBands'] = dict(near=8,reach=64,faces=np.sort(ids).tolist())
            else:
                hints['siteBands'] = dict(near=16,reach=36,faces=[])
            count += 1
            shared += len(t)*(len(uses)-1)
            worst = max(worst,batch.error)
    print('Shared profiles',count,'saved',shared,'faces. Maximum vertex delta',round(worst*1000,5),'mm',flush=True)
