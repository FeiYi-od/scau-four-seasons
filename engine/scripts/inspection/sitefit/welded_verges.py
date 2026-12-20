# SPDX-License-Identifier: MIT
"""Bake shared weights along existing turf / apron boundaries in source space.
Use the imported tag, swatch, slope AND an adjacent grass edge. Keep masonry,
routes, stairs and unrelated horizontal patios under their own materials.
"""
from assembly import *
from scipy.spatial import cKDTree

def ease(v):
    t=np.clip(v,0,1)
    return t*t*(3.-2.*t)

def triangles(l,grid):
    raw=l.faces
    field=raw['ink']
    base=np.flatnonzero((l.labels>>24)==l.names.index('ground'))
    ink=field[base]
    # Pavement, paint, roads, bridges and water never receive this material.
    i=base[(ink==[174,170,153,0]).all(1)]
    # A replacement asset or a roadbed that owns an original face keeps
    # its own appearance and authoring lookup. Exclude even a single edited
    # corner before building the adjacency table, including retired faces.
    occupied=np.zeros(len(i),dtype=bool)
    chunks=defaultdict(list)
    for key,spans in l.occupied.items():chunks[key].extend(spans)
    for ref in l.atlas.get('layers',[]):
        if ref.get('sha256')!=l.road:continue
        buf=gzip.decompress((l.base/'public'/ref['path']).read_bytes())
        header=json.loads(buf[4:4+int.from_bytes(buf[:4],'little')])
        for part in header['roadbed'].get('render',[]):
            row=chunks[part['page'],part['chunk']]
            row.extend((j//3,1)for j,_,_ in part.get('lower',[]))
            row.extend(part.get('drop',[]))
    for b in l.blocks:
        key=(l.pages[int(b[7])][11],int(b[8]))
        if key not in chunks:continue
        for start,count in chunks[key]:
            lft=int(b[0])+start
            occupied[i.searchsorted(lft):i.searchsorted(lft+count)]=True
    i=i[~occupied]
    grass=base[(ink[:,3]==4)|(ink[:,3]==7)]
    streets=base[(ink[:,3]==5)|(ink[:,3]==3)|(ink==[181,173,153,0]).all(1)|(ink==[170,148,122,0]).all(1)]
    def points(ids):
        p=raw['p'][ids].astype(float)
        j=ids.searchsorted(grid[0]).clip(max=len(ids)-1)
        use=ids[j]==grid[0]
        p[j[use]]=grid[1][use]
        return p
    tri=points(i)
    # Snap points only in the adjacency table. Use the same result at all
    # occurrences, including the two copies held by adjacent streamed cells.
    u,inv=np.unique(np.rint(tri.reshape(-1,3)*250).astype('i4'),axis=0,return_inverse=True)
    faces=inv.reshape(-1,3);dots=u*.004
    def distance(pool):
        q=points(pool).reshape(-1,3)
        return cKDTree(q).query(dots,distance_upper_bound=5.)[0]
    soil=distance(grass)
    stone=distance(streets)
    cross=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    area=np.linalg.norm(cross,axis=1)
    length=np.linalg.norm(np.diff(np.concatenate([tri,tri[:,:1]],axis=1),axis=1),axis=2).max(1)
    sine=np.linalg.norm(cross[:,[0,2]],axis=1)/np.maximum(area,1.e-7)
    safe=(area>.0001)&(length<17.)&(sine<.953)
    weights=np.where(safe,np.minimum(area,8.)**.5,0.)
    index=faces.ravel()
    mass=np.bincount(index,np.repeat(weights,3))
    def scatter(values):
        return np.bincount(index,np.repeat(values*weights,3))/np.maximum(mass,1.e-6)
    grade=scatter(ease((sine-.126)/.265))
    contact=soil<.045
    route=(stone<.075)
    protect=np.zeros(len(dots),bool)
    protect[faces[~safe].ravel()]=True
    # Require a real boundary, not grass seen through another level.
    anchor=(contact[faces].sum(1)>=2)&safe
    reaches=np.zeros(len(dots),bool)
    reaches[faces[anchor].ravel()]=True
    for _ in range(2):
        adjacent=np.minimum(grade*1.7,1.)*scatter(grade[faces].max(1))
        reaches[faces[(reaches[faces].sum(1)>=2)&(sine>.14)&safe].ravel()]=True
        grade=np.maximum(grade,adjacent)
    weight=np.where(contact,.61+.39*grade,grade*.89)
    weight*=np.maximum(ease((5.4-soil)/2.4),np.where(contact,1.,.45))
    weight[~reaches|route|protect|(grade<.054)]=0.
    quant=np.rint(np.clip(weight,0.,1.)*3.).astype(int)
    code=quant[faces]@[1,4,16]
    keep=(code>0)&safe
    check(not np.any(quant[route]),'Road material was changed')
    return i[keep],code[keep]+100,dict(candidates=len(i),protected=int(occupied.sum()),faces=int(keep.sum()),points=int((quant>0).sum()),
        grassEdges=int(anchor.sum()),metres2=round(float(.5*area[keep].sum()),2))

def compile_edges(l,roadbed,positions):
    j,style,stats=triangles(l,positions)
    blocks=l.blocks
    b=blocks[:,0].searchsorted(j,side='right')-1
    cuts=np.r_[0,np.flatnonzero(np.diff(b))+1,len(j)]
    rows=[]
    for start,end in zip(cuts[:-1],cuts[1:]):
        origin,total,_,_,_,_,material,page,chunk=map(int,blocks[b[start]])
        check(material==0 and j[end-1]<origin+total,'Stale terrain primitive')
        ids=j[start:end]-origin;s=style[start:end]
        borders=np.r_[0,np.flatnonzero((np.diff(ids)!=1)|(np.diff(s)!=0))+1,len(ids)]
        spans=[[int(ids[x]),int(y-x),int(s[x])]for x,y in zip(borders[:-1],borders[1:])]
        rows.append(dict(page=l.pages[page][11],chunk=chunk,fragment=int(origin-l.first[page]),faces=total,finish=spans))
    stats['blocks']=len(rows)
    stats['pages']=len(set(r['page']for r in rows))
    return 'banks',dict(grid=[],roots=[],display=rows,contact=[],roadbed=roadbed),stats,[]
