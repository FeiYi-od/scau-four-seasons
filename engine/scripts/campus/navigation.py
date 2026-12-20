# SPDX-License-Identifier: MIT
"""Road preference and pedestrian clearance for the campus controller.

Grid codes are a conservative routing aid, never a replacement physics floor.
Keep named ways, their original IDs and the two levels of the bridge separate.
"""
from common import *
from crossings import spans,rails
from PIL import Image,ImageDraw
import scipy.ndimage as nd
from collections import Counter

# 0.5 m intermediate samples. 1 m output nodes at integer metre positions.
SCALE=2
N=(W*SCALE+1,H*SCALE+1)
def plane():
    img=Image.new('L',N)
    return img,ImageDraw.Draw(img)
def point(x,z):
    return (round((x-X)*SCALE),round((z-Z)*SCALE))
def steps(seq,north=True):
    return [point(x,-y if north else y) for x,y in seq]
def roadpoints(a):
    return [[round(x,2),round(-y,2)] for x,y in a]
def draw_outline(pen,geometry,pad=0,north=True):
    for r in geometry:
        path=steps(r['xy'],north)
        pen.polygon(path,1)
        if pad:pen.line(path,1,2*round(pad*SCALE)+1,joint='curve')
        for hole in r.get('holes',[]):pen.polygon(steps(hole,north),0)
def sample_mask(img):return np.asarray(img)[::SCALE,::SCALE]>0
def building_areas(pen,plots,clear):
    for plot in plots:
        if plot['key']=='1492101744':continue
        for ring in plot['shape']:
            pen.polygon(steps(ring[0],False),1)
            for hole in ring[1:]:pen.polygon(steps(hole,False),0)
    for site in load('walk')['sites']:
        if site.get('existing'):continue
        for ring in site['mask']+site['terrain']:
            pen.polygon([point(x,z) for x,y,z in (world(site,[*pt,0]) for pt in ring)],1)
    for row in clear:
        x,z,w,h=row
        pen.rectangle([point(x,z),point(x+w,z+h)],0)
def fence_layer(pen,v,grid,mask=False):
    # Vertical triangles retain their own height limits. A railway bridge
    # railing below the upper deck must not block the route across the bridge.
    mid=np.mean(v,axis=1)
    x,y,z=mid.T
    g=sample(x,z,grid)
    hi=v[:,:,1].max(1);lo=v[:,:,1].min(1)
    keep=(hi>g+.21)&(lo<g+1.80)&(hi-lo>.065)
    if mask:keep&=~inside(x,z)
    q=v[keep][:,:,[0,2]]
    q=np.rint((q-[X,Z])*SCALE).astype(np.int32)
    for p in q.reshape(-1,6).tolist():pen.polygon(p,1)
    return int(keep.sum())
def thin_rails(pen,faces,grid):
    # Individual triangles of a round horizontal rail may be just 8 mm
    # high. Its 70 m centreline can cross many terrain heights. Sample the
    # actual span rather than classifying the whole run at its centroid.
    p=faces[np.ptp(faces[:,:,1],axis=1)<=.065]
    d=np.roll(p,-1,axis=1)-p
    lengths=np.hypot(d[:,:,0],d[:,:,2])
    i=np.arange(len(p));k=lengths.argmax(1)
    width=np.abs(d[:,0,0]*d[:,1,2]-d[:,0,2]*d[:,1,0])
    span=lengths[i,k]
    keep=(span>.6)&(width<span*.10)
    count=0
    for a,b,l in zip(p[i,k][keep],d[i,k][keep],span[keep]):
        x,y,z=(a[:,None]+b[:,None]*np.linspace(0,1,math.ceil(l*SCALE*2)+1))
        height=y-sample(x,z,grid)
        mask=(height>.235)&(height<1.78)
        if not mask.any():continue
        pen.point([point(u,v) for u,v in zip(x[mask],z[mask])],1)
        count+=1
    return count

def arena_barriers(pen):
    grounds=json.loads(Path('content/venues/grounds.json').read_bytes())
    arena=json.loads(Path('content/venues/arena.json').read_bytes())
    for r in [e for e in arena['boxes'] if e['id'] not in grounds['replaces']]+grounds['boxes']:
        x,y,z=r['center'];w,h,d=r['size']
        if y+h*.5<.34 or y-h*.5>1.85:continue
        yaw=r.get('yaw',0)
        c,s=math.cos(yaw),math.sin(yaw)
        pen.polygon([point(x+u*c+v*s,z+v*c-u*s) for u,v in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]],1)
    # Door graph, bowl and balconies are solved by the original 3D planner.
    pen.rectangle([point(116,515),point(196,568)],1)
def simplify(cost):
    # Outdoor continuity on the integer grid. Disconnected balconies,
    # tiny courtyards and isolated shoreline pixels are not street entries.
    m=(cost&63)>0
    label,n=nd.label(m)
    counts=np.bincount(label[m])
    main=counts.argmax()
    cost[label!=main]&=192
    print('Route cells',int(m.sum()),'islands',n,'largest component',counts[main])
    return label,main

def corridor_costs(cost):
    # Every edge records the cheapest passable portal on an eight-metre cell
    # border. Only used for A* estimates. Final paths always use fine cells.
    c=(cost[:-1,:-1]&63).copy()
    c[c==0]=255
    def crossing(g):
        k=g[:,::8].copy()
        k[:,0]=255
        k[:,1:]=np.maximum(k[:,1:],g[:,7:-1:8])
        return k.reshape(g.shape[0]//8,8,g.shape[1]//8).min(axis=1)
    return np.stack([crossing(c),crossing(c.T).T],axis=2).tobytes()

def compile_navigation(g,data):
    a=load('base')
    poses=json.loads((SOURCE/'plots.json').read_bytes())
    height=np.zeros((H+1,W+1),dtype='f4')
    for i in range(0,H+1,200):
        sub=height[i:i+200]
        sub[:]=sample(np.arange(X,X+W+1)[None,:],np.arange(Z+i,Z+i+len(sub))[:,None],g)
    boundary,pen=plane()
    draw_outline(pen,a['boundary'],17)
    ink,lanes=plane()
    road,highways=plane()
    stepsOnly,stairs=plane()
    centres,paved=plane()
    ways=[]
    for p in a['plazas']:lanes.polygon(steps(p['xy']),2)
    lanes.rectangle([point(84,449),point(200,516)],2)
    # The Tea Hill residential street and its marked crossing sit just
    # outside the three main campus polygons, in the context road layer.
    connectors=[r for r in a['context_roads'] if r['id'] in (400487951,902721296)]
    for r in a['roads']+connectors:
        kind=r['tags'].get('highway')
        width=r['width_m']
        highway=kind not in ('footway','steps','path','pedestrian')
        way=steps(r['xy'])
        pen.line(way,1,round((width+18)*SCALE),joint='curve')
        if r['id']==400487951:pen.line(way,1,round(86*SCALE),joint='curve')
        if highway:
            highways.line(way,1,max(3,round(width*SCALE)-1),joint='curve')
            paved.line(way,1,3)
        else:
            lanes.line(way,3,max(2,round(width*SCALE)),joint='curve')
            if kind=='steps':stairs.line(way,1,round(width*SCALE),joint='curve')
        ways.append([str(r['id'])+'.'+str(r['part']),r['name'] or '',width,kind,roadpoints(r['xy'])])
    # Keep both carriageways all the way to the physical east and west exits.
    highways.rectangle([point(83,476),point(201,490)],1)
    noBike,exclusive=plane()
    building_areas(exclusive,poses,[(82,449,120,54)])
    exclusive.rectangle([point(115,511),point(189,567)],1)
    blocked,fences=plane()
    tally={}
    for name in ['barriers','inside','extras']:
        tally[name]=fence_layer(fences,data[name],g,True)
    tally['rails']=thin_rails(fences,data['extras'],g)
    bridge,deck=plane()
    crossings=list(spans())
    for p in crossings:
        a0,b0=p['sides']
        deck.polygon([point(x,z) for x,y,z in a0+b0[::-1]],1)
    fence_layer(fences,rails(),g)
    arena_barriers(fences)
    for x,y,z,r,h,t in data['trees']:
        d=min(.32,max(.067,r*.045))
        fences.ellipse((point(x-d,z-d),point(x+d,z+d)),1)
    print('Routing barriers',tally,flush=True)
    # Signed cm heights use the same diagonal as the Rapier terrain. Mark
    # steep cells, never allow corner-cutting on the final compressed grid.
    slope=nd.maximum_filter(height,size=3)-nd.minimum_filter(height,size=3)
    cost=np.full(height.shape,36,dtype='u1')
    cost[sample_mask(ink)]=17
    cost[sample_mask(road)]=12
    cost[sample_mask(centres)]=10
    incline=np.maximum(0,slope-.16)
    cost+=np.minimum(26,np.rint(incline*9)).astype('u1')
    outside=~sample_mask(boundary)
    # Match SurfaceData.isWet's Math.round at odd metres. np.rint would
    # round a half towards the even index and disagree along shorelines.
    wet=data['wet'][((np.arange(H+1)+1)//2)[:,None],((np.arange(W+1)+1)//2)[None,:]]>0
    wet&=~sample_mask(bridge)
    # The dedicated plaza replaces two stairways on the source map. The
    # declared approach is a flat slab now, not a staircase across the stalls.
    stairs.rectangle([point(83,448),point(201,578)],0)
    flags=sample_mask(noBike)|(sample_mask(stepsOnly)&~sample_mask(road))
    # Exclude cliff edges, water and unsupported building interiors from the
    # outdoor graph. Hand-authored no-ride footprints use a separate bit.
    building=sample_mask(noBike)
    walls=np.asarray(blocked)
    near=nd.maximum_filter(walls,size=5)[::2,::2]>0
    close=nd.maximum_filter(walls,size=3)[::2,::2]>0
    cost[near]=np.minimum(62,cost[near]+17)
    cost[close|outside|wet|building|(slope>1.08)]=0
    cost[flags]|=128
    cost[near|(slope>.55)]|=64
    # Excluded cells must stay zero in the cost bits even with flags.
    labels=[[v['id'],v['name'],v['at'][0],-v['at'][1]] for v in load('regions')]
    zones={k:[roadpoints(p['xy']) for p in a[k] if p.get('xy') and p.get('type')=='Polygon'] for k in ['boundary','water','plazas','sport']}
    # Zijing is multi-level. Store its upper surface separately so
    # controller waypoints agree with the tyres, including lateral grade.
    viaduct=np.round(orient(floats('span',3)).reshape(-1,4,3).astype(float),4).tolist()
    hdr=dict(schema=1,viaduct=viaduct,crossings=crossings,x=X,z=Z,cols=W+1,rows=H+1,roads=ways,districts=labels,**zones)
    label,main=simplify(cost)
    return hdr,cost,height,label,main

def encode(hdr,cost):
    return zipped(binary(hdr,cost.tobytes()+corridor_costs(cost)))

def local_cost(before,after):
    # A long wall can span several blocks but its clearance is currently
    # evaluated at one centroid. Do not let a local elevation correction
    # unmask a distant, low-clearance end of that same wall. The slope
    # operator above reads just the 3x3 support neighbourhood of each node.
    hdr,base,h0,*_=before
    updated,cost,h1,*_=after
    if hdr!=updated:raise ValueError('The route graph changed during the bake')
    area=nd.maximum_filter(h0!=h1,size=3)
    return np.where(area,cost,base),area

def main():
    from road_support import restored
    with np.load(SURVEY/'contact.npz') as data:
        g=restored(field(),data['grid'])
        before=compile_navigation(field(),data)
        after=compile_navigation(g,data)
        cost,_=local_cost(before,after)
        hdr,_,height,*_=after
        label,main=simplify(cost)
    package=store(DEST/'navigation.bin.gz',encode(hdr,cost))
    print(package)
    (SURVEY/'nav-info.json').write_bytes(compact(dict(navigation=package)))
    np.savez(SURVEY/'nav.npz',cost=cost,height=height)
    for p in json.loads((SOURCE/'locations.json').read_bytes()):
        x,y,z=p['p']
        i,j=round(z-Z),round(x-X)
        portion=np.argwhere(label[i-45:i+46,j-45:j+46]==main)
        d=np.sqrt(((portion-45)**2).sum(1)).min() if len(portion)>0 else np.inf
        print(p['id'],cost[i,j],label[i,j],round(d,2),'m',flush=True)
if __name__=='__main__':main()
