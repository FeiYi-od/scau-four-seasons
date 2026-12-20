# SPDX-License-Identifier: MIT
"""Find coincident faces with conflicting pigments in signed campus models.
The solver only examines positive-area intersections on the same physical
plane. It does not merge vertices, cut holes, move a contact or rewrite GLBs.
Work on an instanced template once instead of expanding a whole precinct.
"""
import argparse,base64
from fixed import *
import shapely
import screens
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def overlaps(p,stamp):
    e=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    length=np.linalg.norm(e,axis=1)
    axis=abs(e).argmax(1)
    rows=np.arange(len(e))
    e*=np.sign(e[rows,axis])[:,None]/np.maximum(length[:,None],1.e-16)
    for k in range(3):
        i=np.flatnonzero((axis==k)&(length>3.e-7))
        if len(i)<2:continue
        xy=[(k+1)%3,(k+2)%3]
        # Bucket by the actual axis extent, not by rounded plane normals.
        # Two edges quantised to 0.1 mm can give different normals despite
        # occupying the same sloping stair or printed label. Duplicate only
        # the faces crossing a slice. Limit duplication for long diagonals.
        lo=p[i,:,k].min(1);hi=p[i,:,k].max(1)
        step=max(.23,float(np.max(hi-lo))/128.)
        firstbin=np.floor((lo-.00008)/step).astype('i8')
        lastbin=np.floor((hi+.00008)/step).astype('i8')
        counts=1+lastbin-firstbin
        bins=np.repeat(firstbin-np.cumsum(counts)+counts,counts)
        bins+=np.arange(len(bins))
        raw=np.repeat(i,counts)
        where=np.repeat(firstbin,counts)
        if len(raw)<2:continue
        for off in range(0,len(raw),150000):
            if not off:order=np.argsort(bins,kind='stable')
            end=min(len(raw),off+150000)
            first=np.searchsorted(bins,bins[order[off]],sorter=order)
            last=np.searchsorted(bins,bins[order[end-1]],side='right',sorter=order)
            begin=where[order[first:last]]
            bucket=bins[order[first:last]]
            ids=raw[order[first:last]]
            flat=p[ids][:,:,xy]
            lo=flat.min(1);hi=flat.max(1)
            # Spread unrelated planes out along the horizontal index axis.
            shift=bins[order[first:last]]*(hi[:,0].max()-lo[:,0].min()+1.)
            boxes=shapely.box(lo[:,0]+shift,lo[:,1],hi[:,0]+shift,hi[:,1])
            a,b=shapely.STRtree(boxes).query(boxes[off-first:end-first])
            a=a+off-first
            ok=(a<b)&(bucket[a]==np.maximum(begin[a],begin[b]))&(stamp[ids[a]]!=stamp[ids[b]])&((np.minimum(hi[a],hi[b])-np.maximum(lo[a],lo[b]))>.00012).all(1)
            a,b=a[ok],b[ok]
            for start in range(0,len(a),32000):
                j=a[start:start+32000];l=b[start:start+32000]
                def close(x,y):
                    diff=p[ids[x]]-p[ids[y],:1]
                    return np.max(abs(np.einsum('ijk,ik->ij',diff,e[ids[y]])),axis=1)
                # A large plane can be covered by a small, slightly quantised
                # triangle. Check residual over the smaller of the two polygons.
                good=np.einsum('ik,ik->i',e[ids[j]],e[ids[l]])>.99987
                keep=good&(np.minimum(close(j,l),close(l,j))<.000115)
                j,l=j[keep],l[keep]
                def inside(x,y):
                    # Separating axes of both triangles. Shared edges, seams
                    # at an angle and mere point contacts are not overlaps.
                    poly=flat[x];edge=np.roll(poly,-1,axis=1)-poly
                    sign=np.sign(np.linalg.det(edge[:,:2]))
                    sep=np.stack([-edge[:,:,1],edge[:,:,0]],axis=2)*sign[:,None,None]
                    q=np.einsum('ijk,ilk->ijl',sep,flat[y])-np.einsum('ijk,ijk->ij',sep,poly)[:,:,None]
                    return (q.max(2)>np.linalg.norm(edge,axis=2)*.00011).all(1)
                ok=inside(j,l)&inside(l,j)
                if ok.any():yield ids[j[ok]],ids[l[ok]]

def pack(data):
    # Signed runs of vertices. Varints keep repeated box corners cheap.
    out=bytearray()
    def push(n):
        while n>=128:
            out.append((n&127)|128);n>>=7
        out.append(n)
    pos=0
    breaks=np.r_[0,np.flatnonzero(np.diff(data))+1,len(data)]
    for start,end in zip(breaks[:-1],breaks[1:]):
        value=int(data[start])
        if not value:continue
        push(int(start)-pos);push(((int(end-start)-1)<<4)+(value+7))
        pos=int(end)
    return base64.b64encode(out).decode('ascii')

def solve(parts,stats):
    if not parts:return []
    # Keep every triangle's local vertex references for stable pick ordinals.
    v=[];tri=[];codes=[];score=[];offsets=[0]
    for a in parts:
        loc=a.positions()
        v.append(loc);tri.append(a.index.astype('i8')+offsets[-1]);offsets.append(offsets[-1]+len(loc))
        colour=a.attrib('COLOR_0')[a.index[:,0],:3] if 'COLOR_0'in a.prim['attributes']else np.ones((len(a.index),3))
        k=(np.clip(colour,0,1)*255+.5).astype('i8')@[65536,256,1]
        mat=a.prim['material'];name=a.material.get('name','').lower()
        codes.append((mat<<24)+k)
        printed=a.material.get('alphaMode')=='MASK'
        # Preserve printed cutouts and light inserts over their boards.
        priority=5 if printed else 2 if 'light'in name else 1 if 'letter'in name else 0
        score.append(priority-(np.clip(colour,0,1)@[.3,.59,.11])**.455)
    ids=np.vstack(tri);points=np.vstack(v)[ids];codes=np.concatenate(codes)
    pairs=list(overlaps(points,codes))
    if not pairs:return []
    a,b=np.hstack([pair[0]for pair in pairs]),np.hstack([pair[1]for pair in pairs])
    active,inv=np.unique(np.r_[a,b],return_inverse=True)
    vertices,edges=np.unique(ids[active].reshape(-1),return_inverse=True)
    edges=edges.reshape(-1,3)
    g=coo_matrix((np.ones(len(edges)*2,dtype='u1'),(np.repeat(edges[:,0],2),edges[:,1:].ravel())),
                 shape=(len(vertices),len(vertices)))
    count,labels=connected_components(g,directed=False)
    group=labels[edges[:,0]]
    # Opposed exterior and interior quads can reuse the same pigment.
    # A participating patch stays rigid, including its shared diagonal.
    weights=np.bincount(group)
    area=np.linalg.norm(np.cross(points[active,1]-points[active,0],points[active,2]-points[active,0]),axis=1)
    score=np.bincount(group,weights=np.concatenate(score)[active])/weights
    score-=.10*np.log10(np.maximum(1.e-6,np.bincount(group,weights=area)))
    order=np.argsort(np.argsort(score,kind='stable'))
    x,y=np.split(group[inv],2)
    x,y=np.where(order[x]<order[y],x,y),np.where(order[x]<order[y],y,x)
    # Longest path over the ordered conflict graph, centred around zero.
    # Two ordinary layers get +/-1. Clamp rare stacks to seven steps.
    lo=np.zeros(count,'i2');hi=lo.copy()
    for _ in range(7):
        prev=lo.copy()
        np.maximum.at(lo,y,lo[x]+1);np.maximum.at(hi,x,hi[y]+1)
        if np.array_equal(prev,lo):break
    levels=(hi-lo).clip(-7,7)
    stats['pairs']+=len(x);stats['faces']+=len(active)
    stats['unresolved']+=int((levels[x]<=levels[y]).sum())
    bins=np.zeros(offsets[-1],dtype='i1');bins[vertices]=levels[labels]
    records=[]
    for a,start,end in zip(parts,offsets[:-1],offsets[1:]):
        mask=bins[start:end]
        # An opaque part may also be the substrate for a print with
        # sub-millimetre stand-off. Never drag it across that adjacent decal.
        if a.material.get('alphaMode')=='MASK':mask[:]=-3
        if not mask.any():continue
        stats['picked']+=int(np.count_nonzero(mask))
        stats['bytes']+=len(mask)
        stats['copies']+=a.copies
        records.append(dict(node=a.node['name'],material=a.material.get('name',''),primitive=a.order,
                    vertices=len(a.local),faces=len(a.index),runs=pack(mask)))
    return records

def build(m,folder=None):
    byzone=defaultdict(list)
    stats=dict(pairs=0,faces=0,picked=0,bytes=0,copies=0,unresolved=0)
    for a in m.parts():
        if screens.course(a):continue
        if a.material.get('alphaMode')=='BLEND' or 'indices'not in a.prim:continue
        byzone[a.node['name']if a.repeated else ''].append(a)
    parts=[]
    for group in byzone.values():parts+=solve(group,stats)
    data=dict(sha256=m.row['sha256'],parts=parts)
    if m.key=='eastlab':data['screens']=screens.bake(m,folder)
    return data,stats

if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('book',type=Path);cli.add_argument('folder',type=Path)
    cli.add_argument('assets',nargs='*')
    args=cli.parse_args()
    args.folder.mkdir(exist_ok=True,parents=True)
    index={};report={}
    for row in read(args.book)['files']:
        name=row['asset']
        if args.assets and name not in args.assets:continue
        plan,stats=build(Model(row),args.folder)
        report[name]=stats
        if plan['parts']:index[name]=plan
        print(name,stats)
        write(args.folder/'overlaps.json',index)
        write(args.folder/'audit.json',report,True)
