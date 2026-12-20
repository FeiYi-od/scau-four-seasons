# SPDX-License-Identifier: MIT
"""Restore authored metric floor finishes on exact Blender object/face identities.
Solid colour is only a secondary discriminator *within* a confirmed source object.
"""
from assembly import *
from scipy.ndimage import distance_transform_edt
from PIL import Image

SWATCH={
 'plaza':'682fd87de7beacf562d72f669a86635cdc04bf654a9d55457a208f0f1c182a2b',
 'floor':'21ac47e679335faa69a4534540af36d1068ce56ab35db2a135985505a5f13134',
 'granite':'feabd21d2b8f319b304090410312f1cf43e309d1211177de1dc8107dc7300342'}
# Densities and orientations from V11/finishes.py. A keyed source shader is
# used on the other two assemblies as a shared material, not photo evidence.
def finish(a):
    idx=np.flatnonzero((a.src>=0)&(a.material==0)&~a.omit)
    tri=a.local(a.stage[idx])
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    valid=np.abs(n[:,2])>.92*np.linalg.norm(n,axis=1)
    idx=idx[valid]
    k=a.src[idx];p=tri[valid];rgb=a.ink[idx,:3];h=p[:,:,2].mean(1)
    level=np.ptp(p[:,:,2],axis=1)<.009
    base=p.mean(1)
    marks=np.zeros(len(idx),dtype='u1')
    def colour(code):return (rgb==[int(code[j:j+2],16)for j in (0,2,4)]).all(1)
    def tint(q,s):marks[q]=s
    def near(z):return abs(h-z)<.014
    if a.site=='xy':
        # The two curved eaves use a mortar bed 3.6–4.2 mm behind the
        # faces. Keep that authored order when the depth buffer quantises it.
        # Bind to the actual substrate objects, never to every dark trim.
        bed=np.flatnonzero(np.isin(a.src,[42,116])&np.all(a.ink==[117,113,106,0],axis=1)&~a.omit)
        check(len(bed)==2232,'Changed curved eave substrate')
        a.colour(bed,96)
        # The shop surround and stair return share two surveyed planes.
        # The source is orthogonal in the stair frame, not in map axes.
        from xiyuan import stair_frame
        edge=np.flatnonzero(np.isin(a.src,[46,47,142])&(a.material==0)&~a.omit)
        rim=stair_frame(a.local(a.stage[edge]))
        belt=np.any((np.abs(rim[:,:,:2]-[70.435,23.764])<.002).all(1),axis=1)
        a.colour(edge[belt],97)
        # Ground slab, central aisle and gallery remain three different paints.
        tint((k==0)&near(-4.70)&level&colour('d5c6ac'),83)
        tint((k==65)&near(.063)&level&(colour('cebfa4')|colour('af7f6d')),83)
        tint((k==114)&near(5.035)&level&colour('e3ded2'),83)
        tint((k==114)&near(5.035)&level&colour('a0aba9'),84)
        lower=np.isin(k,[104,105,107])&near(-5)&colour('efe4d0')
        tint(lower,80)
        paths=np.isin(k,[104,105,107,109,110])&(h>-1.1)&(h<.4)&(colour('efe4d0')|colour('dea7a4')|colour('ffc354'))
        tint(paths,81)
        tint(paths&(base[:,1]>24.)&(k!=110),82)
        treads=np.isin(k,[9,17,39,49,50,95,100,145])&level&(abs(n[valid,2])>.01)
        tint(treads&(colour('e1edf2')|colour('efece5')|colour('a29c93')),84)
    else:
        # Never cover inlay, doors, boards, trees, second-storey soffits or
        # dining furniture. A floor must agree with an installed walkable level.
        structural=np.asarray([o['name'].endswith('_结构')and '_RF_'not in o['name'] for o in a.objects])[a.owner[idx]]
        heights=np.unique([r[0] for r in a.layout['floors']])
        z=heights.searchsorted(h)
        nearFloor=np.minimum(abs(h-heights[np.maximum(z-1,0)]),abs(h-heights[np.minimum(z,len(heights)-1)]))<.033
        tint(structural&nearFloor&level&colour('d5cfc0'),85 if a.site=='js'else 86)
        if a.site=='hs':
            # Balcony inlay is already 8 mm in front of the dark door.
            # Do not pull the reveal through the pale face at long range.
            source=np.asarray(['阳台门与洗手台'in o['name'] or o['name'].endswith(('立面','陈设'))for o in a.objects]+[False])
            edge=np.flatnonzero(source[a.owner]&(a.material==0)&~a.omit)
            ink=a.ink[edge,:3]
            light=(ink==[208,213,205]).all(1)|(ink==[255,231,192]).all(1)
            # Only the narrow return planes of the recessed masonry band
            # need a tie-break. The white perimeter lintels keep their relief.
            candidates=(ink==[245,244,237]).all(1)
            v=a.local(a.stage[edge[candidates]])[:,:,1]
            light[candidates]|=(np.ptp(v,axis=1)<.0028)&(np.min(abs(v.mean(1)[:,None]-[-10.915,-.085,16.085,26.915]),axis=1)<.002)
            a.colour(edge[light],98)
            a.colour(edge[(ink==[55,53,50]).all(1)],99)
            tint((k==127)&level&colour('cac5bc')&(h<.25),87)
    check(marks.any(),'Missing floor source '+a.site)
    for style in np.unique(marks[marks>0]):a.colour(idx[marks==style],style)
    a.stats['finishObjects']=len(np.unique(a.owner[idx[marks>0]]))

def edge_field(n,rect,site):
    """Low-frequency material occlusion projected from the site's own survey,
    never directional light or time-dependent shadows. Border goes to zero."""
    x,v,w,d=rect
    xx,yy=np.meshgrid(x+(np.arange(n)+.5)*w/n,v+(np.arange(n)+.5)*d/n)
    surface=np.zeros((n,n),dtype=bool);obstacle=np.zeros_like(surface)
    def points(uv,into):
        xy=((uv-[x,v])*[n/w,n/d]).astype(int)
        take=((xy>=1)&(xy<n-1)).all(1)
        into[xy[take,1],xy[take,0]]=True
    for ring in site['terrain']:
        points(sh.get_coordinates(sh.segmentize(sh.LinearRing(ring),.06)),surface)
    # Project only the known exterior walls, plinths and tree pits at this level.
    walls=np.array(site['walls'])
    segments=sh.linestrings(walls[:,:4].reshape(-1,2,2))
    for area,mask in [
        (sh.box(-13,-14.5,65.3,5.6),(walls[:,4]<-4.6)&(walls[:,5]>-4.45)),
        (sh.box(58,-1.5,76,37.3),(walls[:,4]<.18)&(walls[:,5]>.36))]:
        sl=segments[mask&(np.linalg.norm(walls[:,:2]-walls[:,2:4],axis=1)>.3)]
        points(sh.get_coordinates(sh.segmentize(sh.intersection(sl,area),.065)),obstacle)
    ed=distance_transform_edt(~surface,sampling=(d/n,w/n))
    occ=distance_transform_edt(~obstacle,sampling=(d/n,w/n))
    f=np.maximum(.46*np.exp(-ed/ .39),np.exp(-occ/.46))
    trees=json.loads((Path('src/adapters/sitePlantings.json')).read_bytes())['trees']
    inv,_=work_frame(site)
    for row in trees:
        if row['site']!='xy':continue
        a,b,h=inv(np.array(row['p']))
        if h<-3.0:dist=np.maximum(abs(xx-a),abs(yy-b))-.98
        else:dist=np.hypot(xx-a,yy-b)-.22
        f=np.maximum(f,.84*np.exp(-np.maximum(0,dist)/.37))
    # Neutral gutter across mip levels.
    f*=np.maximum(0,np.minimum(1,np.minimum.reduce([xx-x,x+w-xx,yy-v,v+d-yy])/1.5))
    return np.rint(255*f).astype('u1')

def surface_library(folder,size):
    sites={s['id']:s for s in load('walk')['sites']}
    axes=[]
    for key in ['xy','js','hs']:
        placement=sites[key]['placement'];x,z,_=placement['translation'];q=placement['angle']
        axes.append([x,-z,np.cos(q)/placement['scale'],np.sin(q)/placement['scale']])
    rect=[-18.,-18.,98.,58.]
    # Four channels share one WebGL sampler. RGB are independent repeating
    # linear coverage signals. The alpha channel is a world-space seam chart.
    tex=np.zeros((size,size,4),dtype='u1')
    for i,(key,want) in enumerate(SWATCH.items()):
        path=folder/(key+'.jpg')
        check(sha256(path.read_bytes()).hexdigest()==want,'Unexpected swatch '+key)
        with Image.open(path)as raw:
            tex[:,:,i]=np.asarray(raw.convert('L').resize((size,size),Image.Resampling.LANCZOS))[::-1]
    tex[:,:,3]=edge_field(size,rect,sites['xy'])
    ground=world(sites['xy'],[0,0,0])[1]
    extent=np.hypot(max(-rect[0],rect[0]+rect[2]),max(-rect[1],rect[1]+rect[3]))*sites['xy']['placement']['scale']
    return dict(size=size,axes=axes,rect=rect,volume=[ground-5.8,ground+.87,extent]),tex.tobytes()
