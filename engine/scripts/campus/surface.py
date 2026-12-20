# SPDX-License-Identifier: MIT
"""Bake a tiled collision stream from the elevated R78 contacts and site-nav.
The global 2 m support field is shared by avatars, items, tyres and routing.
Storey geometry and bridge decks remain independent triangle layers."""
from common import *
from crossings import rails
from roots import forest
from collections import defaultdict
from shapely import Point, Polygon, box, union_all, contains_xy, intersects_xy, get_parts, constrained_delaunay_triangles

def lower_span(grid):
    # The road survey is biased by the deck above it. Sample the ACTUAL lower
    # carriageway triangles under the span. Don't blend through the two levels.
    span=orient(floats('span',3)).reshape(-1,4,3)
    floor=grid.copy()
    gutter=np.full_like(grid,-np.inf)
    for p,_,k,n,_ in get_meshes('ground'):
        mask=((k==4)|(k==5)|(k==9))&(abs(n[:,2])>95)
        lo,hi=p.min(1),p.max(1)
        mask&=(hi[:,0]>=306)&(lo[:,0]<=562)&(hi[:,2]>=467)&(lo[:,2]<=498)
        for a,b,c in p[mask]:
            x0,y0,z0=a
            bx,by,bz=b-a;cx,cy,cz=c-a
            det=bx*cz-bz*cx
            if abs(det)<.0001: continue
            x=np.arange(math.ceil(max(min(x0,b[0],c[0]),306)/2)*2,min(562,max(x0,b[0],c[0]))+.001,2)
            z=np.arange(math.ceil(max(min(z0,b[2],c[2]),467)/2)*2,min(498,max(z0,b[2],c[2]))+.001,2)
            if not x.size or not z.size:continue
            u,v=np.meshgrid(x,z)
            s=((u-x0)*cz-(v-z0)*cx)/det
            t=((v-z0)*bx-(u-x0)*bz)/det
            h=y0+by*s+cy*t
            ok=(s>=-.0001)&(t>=-.0001)&(s+t<=1.0001)
            deck=span[np.clip(u.astype(int)-307,0,len(span)-1)]
            ok&=(h<deck[:,:,0,1]-.10)|(v<deck[:,:,0,2]-.29)|(v>deck[:,:,3,2]+.29)
            ij=((v[ok].astype(int)-Z)//2,(u[ok].astype(int)-X)//2)
            gutter[ij]=np.maximum(gutter[ij],h[ok])
    m=np.isfinite(gutter)&(gutter>-15)
    # Tiny seams between separately quantized land patches leave isolated grid
    # nodes unsampled. Never substitute a deck-contaminated road height there.
    from scipy.interpolate import LinearNDInterpolator
    uv=np.array(np.where(m)).T
    interp=LinearNDInterpolator(uv,gutter[m])
    measured=m.copy()
    for x in range(310,558,2):
        deck=span[x-307]
        for z in range(472,494,2):
            if z<deck[0,2]-1.5 or z>deck[3,2]+1.5:continue
            j,i=(z-Z)//2,(x-X)//2
            if not m[j,i]:
                h=interp(j,i)
                # Four measured neighbours form a cyclic quadrilateral.
                # Delaunay libraries may choose either opposing pair. On
                # the lower road keep the lower profile when the other
                # diagonal would introduce a >2 cm bump into the seam.
                if (measured[j-1,i] and measured[j+1,i] and
                        measured[j,i-1] and measured[j,i+1]):
                    a=(gutter[j-1,i]+gutter[j+1,i])*.5
                    b=(gutter[j,i-1]+gutter[j,i+1])*.5
                    if abs(a-b)>.02:h=min(a,b)
                if np.isfinite(h):
                    gutter[j,i]=h
                    m[j,i]=True
    floor[m]=gutter[m]
    # Join at the two ends; the two slabs meet without a horizontal step.
    for j,i in zip(*np.where(m)):
        x,z=X+i*2,Z+j*2
        if x<307 or x>559:continue
        deck=span[x-307]
        if deck[0,2]-.24<z<deck[3,2]+.24:
            y=deck[0 if z<deck[1,2] else 3,1]
            if x<311 or x>555:floor[j,i]=y-.018
            else:floor[j,i]=min(floor[j,i],y-.055)
    # Three aligned seams per cross section avoid a crack on the crown.
    tris=[]
    for i in range(3):
        a,b,c,d=span[:-1,i],span[:-1,i+1],span[1:,i+1],span[1:,i]
        tris.extend([np.stack([a,b,c],axis=1),np.stack([c,d,a],axis=1)])
    return floor,np.concatenate(tris)

def site_polygons(openings=None):
    areas=[]
    for s in load('walk')['sites']:
        if s.get('existing'): continue
        for ring in s['terrain']:
            areas.append(Polygon([(x,z) for x,y,z in [world(s,[*pt,0]) for pt in ring]]).buffer(0))
    # Some cuts stop at the end of an inclined flight instead of the
    # beginning of the buried strip. Remove just that overlapping strip.
    # Otherwise the last step at the lakeside tower grows a 36 cm lip.
    cut=union_all(areas);extensions=[]
    for s in load('walk')['sites']:
        if s.get('existing'):continue
        for x,y,z,u,v,w,width in s['ramps']:
            start,end=np.array(world(s,[x,y,z])),np.array(world(s,[u,v,w]))
            if start[1]>end[1]:start,end=end,start
            a,b=start[[0,2]],end[[0,2]]
            length=np.linalg.norm(b-a)
            if length<.25 or end[1]-start[1]<.28:continue
            if cut.distance(Point(*a))>.035:continue
            axis=(b-a)/length
            normal=np.array([-axis[1],axis[0]])*width*s['placement']['scale']*.5
            low=sample(*a,grid=field('under'))-start[1]
            # Avoid punching out terrain under higher floors.
            if low<=.14 or low>1.25:continue
            for extent in np.arange(.32,length+.32,.16):
                point=a+axis*min(extent,length)
                ramp=start[1]+(end[1]-start[1])*min(extent/length,1)
                if sample(*point,grid=field('under'))<ramp-.105:break
            patch=Polygon([a-axis*.02-normal,a-axis*.02+normal,point+normal,point-normal])
            if patch.difference(cut).area>.05:
                extensions.append(patch)
                if openings is not None:openings.append((patch, start[1]-.024))
    return union_all([cut,*extensions])

def cut_field(grid,area):
    # Keep exactly the polygonal boundaries (including courtyards), not a
    # rectangle around a high-detail building. Terrain never fills stair holes.
    omit=np.zeros((H//2,W//2),dtype=np.uint8)
    # The authored arena slab already spans [83,201] x [448,578].
    omit[(448-Z)//2:(578-Z)//2,(84-X)//2:(200-X)//2]=1
    pieces=[]
    for poly in get_parts(area):
        x0,z0,x1,z1=poly.bounds
        for x in range(math.floor(x0/2)*2,math.ceil(x1/2)*2,2):
            for z in range(math.floor(z0/2)*2,math.ceil(z1/2)*2,2):
                xz=box(x,z,x+2,z+2)
                if not poly.intersects(xz):continue
                j,i=(z-Z)//2,(x-X)//2
                if omit[j,i]:continue
                omit[j,i]=1
                if area.contains(xz):continue
                shape=xz.difference(area)
                for t in get_parts(constrained_delaunay_triangles(shape)):
                    u=np.asarray(t.exterior.coords)[:3]
                    pieces.append(u)
    vx,vz=np.stack(pieces).transpose(2,0,1)
    vy=sample(vx,vz,grid)
    return omit,np.stack([vx,vy,vz],axis=-1)

def outline_faces():
    # Each obstacle is one actual vertical triangle, not a rectangle spanning
    # the whole projected edge. Preserve sloped lintels, curved walls and gaps.
    from stock_contact import project_static
    catalogs=[]
    for group in ('stock','commuter','coach-parked','street-parked'):
        stock = Path('content/vehicles') / (group+'.json')
        if stock.is_file():
            catalogs.append((json.loads(stock.read_bytes()),None))
    w=project_static(catalogs,floats('obstacles',13),load('kinds'))
    x,y,dx,dy,l,h,r,_,kind,a,b,c,d=w.T
    keep=~replaced(x+dx*.5,-y-dy*.5)
    # Ground slab faces at the apron boundary were superseded by the GLB.
    keep&=~(inside(x+dx*.5,-y-dy*.5,1.5)&(kind==0))
    bottom=np.stack([x,y,a],1)
    high=np.where(((b-a)>.0001)[:,None],np.stack([x,y,b],1),np.stack([x+dx,y+dy,b+d],1))
    end=np.stack([x+dx,y+dy,a+c],1)
    from huijing_span import filter_contacts
    p,kinds=filter_contacts(orient(np.stack([bottom,high,end],1)[keep]),kind[keep].astype(int))
    return adjust(p),kinds

def prisms(data):
    x,y,a,u,v,b,r=data.T
    s=np.hypot(u-x,v-y)
    tx=(u-x)/s;ty=(v-y)/s
    dr=np.minimum(r,.055)
    corners=[(x-tx*dr-ty*r,y-ty*dr+tx*r),(u+tx*dr-ty*r,v+ty*dr+tx*r),
             (u+tx*dr+ty*r,v+ty*dr-tx*r),(x-tx*dr+ty*r,y-ty*dr-tx*r)]
    pts=np.stack([np.stack([x,y,z],axis=1) for z in [a,b] for x,y in corners],axis=1)
    faces=[[4,6,5],[4,7,6],[0,1,2],[0,2,3]]
    for i in range(4):
        j=(i+1)%4
        faces.extend([[i,i+4,j],[j,i+4,j+4]])
    return orient(pts[:,faces].reshape(-1,3,3))

def glb_extras():
    out=[]
    # Contact for the exterior backs newly accessible from the campus roads.
    # Original trusses and level 2 contacts inside the authored area are kept.
    for name,p in exterior_glb():
        x,y,z=p.mean(1).T
        m=((x<115.7)&(z>501.49))|(x<83.3)|((x>200.37)&(z>502))|(z>565.05)
        m&=p[:,:,1].min(1)<6.6
        m&=p[:,:,1].max(1)>.102
        out.append(p[m])
    return np.concatenate(out)

def project(pts):
    return np.stack([pts[...,0],pts[...,2]],axis=-1)

def contact_pages(kind,faces):
    centres=project(faces.mean(axis=1))
    codes=(centres[:,0]//TILE+128).astype('i4')*256+(centres[:,1]//TILE+128).astype('i4')
    ids,counts=np.unique(codes,return_counts=True)
    for code,ix in zip(ids,np.split(np.argsort(codes,kind='stable'),np.cumsum(counts[:-1]))):
        i,j=map(int,(code//256-128,code%256-128))
        org=[i*TILE,0,j*TILE]
        p=np.rint((faces[ix]-org)*100)
        if abs(p).max()>32766:raise ValueError('Face outside contact page')
        n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        p=p[(n*n).sum(1)>.001]
        if not len(p):continue
        if kind in ('floor','land','deck','footing'):
            wrong=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,1]<0
            p[wrong]=p[wrong,::-1]
        lo=np.floor(p.min(axis=(0,1))*.01+org).astype(int)
        hi=np.ceil(p.max(axis=(0,1))*.01+org).astype(int)
        yield ([i,j,kind,len(p),int(lo[0]),int(lo[2]),int(hi[0]),int(hi[2])],
               p.astype('<i2').view('u1').reshape(-1,18).T.tobytes())

def compile_surface(support):
    grid,span=lower_span(support)
    openings=[]
    terrain=site_polygons(openings)
    omit,edge_faces=cut_field(grid,terrain)
    barriers,kinds=outline_faces()
    from fixtures import retained_walls
    inside_mesh=prisms(retained_walls(floats('walls',7)))
    from site_floors import surveyed_floors, surveyed_edges
    floors=surveyed_floors()
    from street_ground import contact as fit_street
    # These outdoors walking surfaces are part of the terrain. Treating
    # them as imported interior floors would turn off soil near the street.
    kerbs,barriers,kinds=fit_street(barriers,kinds)
    edge_faces=np.concatenate((edge_faces,kerbs))
    extra=glb_extras()
    wet=np.fromfile(SURVEY/'water.u8','u1').reshape(grid.shape)
    from banks import grade
    grid=grade(grid,wet,omit)
    # Use the archived support precision for the tree pass, as does the
    # incremental bank tool. Float32 interpolation flips half-centimetre ties.
    grid=np.rint(grid*100).astype('f8')*.01
    woods=forest(grid,wet,omit)
    print('Terrain',grid.shape,omit.sum(),'cut, site triangles',len(floors),len(inside_mesh),'trees',len(woods),flush=True)

    pages=[];blob=bytearray()
    def page(kind,faces):
        for row,data in contact_pages(kind,faces):
            pages.append(row)
            blob.extend(data)
        print(kind,len(faces),'encoded bytes',len(blob),flush=True)
    def shuffled(arr,cols):
        blob.extend(np.ascontiguousarray(arr).view('u1').reshape(-1,cols).T.tobytes())
    # The difference grid is row-major, reset at the west edge of every row.
    h=np.rint(grid*100).astype('<i2')
    h[:,1:]-=h[:,:-1]
    shuffled(h,2)
    blob.extend(np.packbits(wet.ravel(),bitorder='little').tobytes())
    blob.extend(np.packbits(omit.ravel(),bitorder='little').tobytes())
    # Signed decimetres for tree XY (also drives visual instances).
    tree=np.rint(woods*[10,100,10,100,100,1]).astype('<i2')
    shuffled(tree,12)
    page('land',edge_faces)
    page('floor',floors)
    from huijing_span import build as huijing
    carriageway,girders=huijing().contacts()
    page('deck',np.concatenate((span,carriageway)))
    page('wall-viaduct',girders)
    page('building',inside_mesh)
    page('shell',extra)
    page('parapet',rails())
    for i,layer in enumerate(load('kinds')):
        page('wall-'+layer,barriers[kinds==i])
    from foundations import foundation_faces
    foundations,edits=foundation_faces(openings)
    for kind,faces in foundations.items():page(kind,faces)
    stone=surveyed_edges()
    page('wall-site',stone)
    # Include the same vertical source triangles in future road/aisle builds.
    barriers=np.concatenate((barriers,stone))
    header=dict(schema=1,x=X,z=Z,width=W,height=H,step=STEP,tile=TILE,trees=len(woods),pages=pages,joins=edits)
    arrays=dict(barriers=barriers,inside=inside_mesh,extras=extra,floors=floors,span=span,
                trees=tree.astype('f4')/[10,100,10,100,100,1],wet=wet,grid=grid,omit=omit)
    return header,zipped(binary(header,bytes(blob))),arrays

def main():
    from road_support import restored
    header,payload,arrays=compile_surface(restored(field('under')))
    contact=store(DEST/'surface.bin.gz',payload)
    print(contact)
    info=dict(contact=contact,triangles=sum(p[3] for p in header['pages']),trees=header['trees'])
    (SURVEY/'surface-info.json').write_bytes(compact(info))
    np.savez(SURVEY/'contact.npz',**arrays)

if __name__=='__main__':main()
