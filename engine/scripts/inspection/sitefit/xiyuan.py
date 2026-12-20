# SPDX-License-Identifier: MIT
"""Tie V11 to the through-road and restore the lakeside terrace datum."""
from assembly import *
from collections import Counter
from lane_fit import bank

def ease(t):
    u=np.clip(t,0,1)
    return (3.-2.*u)*u*u

def forecourt(a):
    # The survey grid is signed in centimetres. Rounding 58 adjacent ramp strips
    # against one 33.7 m slab left sub-centimetre holes, almost 5 m above a footing.
    # Split its shared edge at the neighbours' actual corners, in survey precision.
    e=a.e;world=e.solid.p
    p=a.local(world)
    ties=np.array([x for x in a.layout['ramps'] if x[-1]<1])
    check(len(ties)==58,'Re-survey forecourt grade')
    u,h=ties[0,[0,2]]
    eligible=np.array([r[2]=='floor'for r in e.physics])[e.ci]
    on=(abs(p[:,:,0]-u)<.009)&(abs(p[:,:,2]-h)<.007)&eligible[:,None]
    ids=np.flatnonzero((on.sum(1)==2)&(np.ptp(p[:,:,1],axis=1)>2.))
    check(len(ids)==1,'Unresolved forecourt fan')
    i=ids[0];r=e.ci[i];page,faces,*_=e.physics[r]
    localFace=int(i-np.flatnonzero(e.ci==r)[0])
    pivot=int(np.argmin(on[i]))
    a0,a1=(pivot+1)%3,(pivot+2)%3
    v,w=p[i,[a0,a1],1]
    q=np.rint(world[on]*100).astype(int)
    q=np.unique(q,axis=0)
    t=(a.local(q*.01)[:,1]-v)/(w-v)
    k=np.argsort(t[(t>=-1.e-4)&(t<=1.0001)])
    q=q[(t>=-1.e-4)&(t<=1.0001)][k]
    original=np.rint(world[i]*100).astype(int)
    check(len(q)>len(ties) and np.array_equal(q[[0,-1]],original[[a0,a1]]),'Unmatched border')
    cells=np.array([[original[pivot],l,r]for l,r in zip(q[:-1],q[1:])])
    g=sh.polygons(cells[:,:,[0,2]]*.01)
    check(sh.is_valid(g).all() and sh.union_all(g).geom_type=='Polygon','Fold in forecourt fan')
    a.contact[page]=dict(page=page,faces=faces,divide=[[localFace,original.ravel().tolist(),cells.ravel().tolist()]])
    a.stats['forecourtSegments']=len(cells)

# These stations follow streetAccess in plan.js (5 x .343 m treads). The
# isolated study's side pavement is at .781. The actual campus lane is lower.
AXIS=np.array([[.700815,.713343],[.713343,-.700815]])
def stair_frame(q):
    uv=np.array(q,dtype=float)
    uv[...,:2]=uv[...,:2]@AXIS
    return uv

def threshold(a):
    stair=np.flatnonzero(a.src==50)
    p=stair_frame(a.local(a.stage[stair]))
    x,v,z=p.transpose(2,0,1)
    k=(x.min(1)>70.70)&(x.max(1)<72.49)&(v.min(1)>25.53)&(v.max(1)<31.62)&(z.max(1)<.98)
    p=p[k];stair=stair[k]
    check(len(p)>90,'Missing five-step return')
    # Contour from the inserted parcel, determine step height from the kerb
    # across the width of the flight. Stretch only the back of the last slab.
    edge=73.714
    heights=[]
    for side in np.linspace(25.673,31.473,13):
        x,y,z=a.world(stair_frame([edge+.09,side,0.]))
        for form,h,source,i in a.e.hits(x,z,y+ .35,.18):
            if form=='contact' and source.startswith('surface.land.'):heights.append(h-y)
    check(len(heights)>6 and np.ptp(heights)<.08,'Road datum changed')
    datum=round(float(np.median(heights)),3)
    q=p.copy();u,v,h=q.transpose(2,0,1)
    h[:]=np.where(h>=0,np.minimum(h,.781)*(datum/.781)+np.maximum(h-.781,0),h)
    # Preserve the nosings and clear landing for the palms. The cheek stone
    # ends where it originally met the last tread, not across the through lane.
    back=(u>72.455)&(p[:,:,2]<.8)&(p[:,:,2]>.74)&(v>25.66)&(v<31.49)
    # Only extend vertices on the top slab, not an edge on the side fillet.
    back&=(p[:,:,2].min(1)[:,None]>.736)&(p[:,:,2].max(1)[:,None]<.804)
    check(back.any(),'Missing landing cap')
    u[back]=edge+.012
    h[back]+=np.interp(v[back],np.linspace(25.673,31.473,len(heights)),heights)-datum
    a.apply(stair,a.world(stair_frame(q)))
    # The road intersection was clipped by an AABB, leaving the detached
    # corner of the old raised sidewalk over asphalt. Discard only that return.
    old=np.flatnonzero(a.src==109)
    deck=stair_frame(a.local(a.stage[old]))
    island=(deck[:,:,0].min(1)>73.69)&(deck[:,:,1].min(1)>31.55)&(deck[:,:,2].max(1)>.045)
    check(island.any(),'Unresolved old pavement')
    a.omit[old[island]]=True
    # Trunk origins remain tied to the planter base. All contact rows are
    # signed separately; no teleport, movement speed or vehicle rule.
    def add(x,y,u,v,z,h):
        l,r,b,c=[stair_frame(p)for p in [[x,y,z],[x,v,z],[u,y,h],[u,v,h]]]
        for tri in [[l,b,r],[b,c,r]]:a.plate(tri,'stairs')
    add(70.73,25.67,72.22,31.48,.006,datum)
    add(72.22,25.67,edge+.025,31.48,datum,datum)
    # Two voxel-derived outlines run ACROSS the stair. Reconcile these
    # against the authored five risers rather than suppressing wall collisions.
    # Keep every cheek, trunk and side-return collider intact.
    walls=np.asarray(a.layout['walls'])
    e=a.e;local=a.local(e.solid.p);removed=[]
    for row in walls:
        l,r=row[:2],row[2:4]
        run=np.linalg.norm(l-r)
        if not 5.35<run<6.05 or not np.allclose(row[4:],[-.067,1.823,.023]):continue
        station=np.array([l,r])@AXIS
        if not (np.min(station[:,0])>70.7 and np.max(station[:,0])<72.66 and
            np.min(station[:,1])>25.5 and np.max(station[:,1])<31.61):continue
        radius=row[6];direction=(r-l)/run;normal=np.array([-direction[1],direction[0]])
        points=local[:,:,:2]-(l+r)/2
        hit=(abs(abs(points@direction)-(run*.5+radius))<.01).all(1)
        hit&=(abs(abs(points@normal)-radius)<.009).all(1)
        hit&=(np.minimum(abs(local[:,:,2]-row[4]),abs(local[:,:,2]-row[5]))<.008).all(1)
        ids=np.flatnonzero(hit)
        check(len(ids)==12,('Changed stair contour',row,len(ids)))
        removed.extend(ids.tolist())
    check(len(removed)==24,'Different source stair guards')
    for j in np.unique(e.ci[removed]):
        page,faces,kind,_=e.physics[j]
        check(kind=='building' and not a.l.contacted.get(page),'Conflicting stair contacts '+page)
        rows=np.flatnonzero(e.ci==j)
        omit=spans(np.flatnonzero(np.isin(rows,removed)))
        a.contact[page]=dict(page=page,faces=faces,omit=omit)
    a.stats['stairMasks']=len(removed)
    a.stats.update(sidewalk=datum,returnFaces=len(stair),oldCorner=int(island.sum()))

class Shore:
    """A constrained shoulder. Keep the original circulation, wet cells and built levels.
    Fit the open apron edge, dissipating its delta into the adjoining existing terrain.
    """
    def __init__(self,a):
        self.a=a
        e=a.e
        self.h=h=e.meta['frame']
        self.base=np.fromfile(a.base/'survey.i16','<i2')
        self.wet=np.unpackbits(np.fromfile(a.base/'water.u8','u1'),bitorder='little')[:len(self.base)]
        self.roots=np.fromfile(a.base/'forest.f32','<f4').reshape(-1,6)
        self.datum=a.world(np.zeros(3))[1]
        # The neighbouring basement appears on the same coarse WSP pages.
        # Read its original contour and sill before baking either surface.
        hs=next(site for site in load('walk')['sites']if site['id']=='hs')
        self.dorm,self.world=work_frame(hs)
        self.sill=next(y for y,ring,_ in hs['floors']if
            np.ptp(np.array(ring)[:,0])>76. and np.min(np.array(ring)[:,1])>=24.9 and y<-3.)
        self.level=self.world([0.,0.,self.sill])[1]-self.datum
        edge=hs['terrain'][0]
        check(edge[-2:]==[[78,27],[0,27]]and edge[0]==[0,16],'Resurvey the north terrace')
        self.baked=self.base.copy()
        # The south apron has one straight, clipped border. The return up
        # the fan is a measured side slope and must not project through it.
        ix=np.arange(len(self.base))
        i=ix%h['cols'];j=ix//h['cols']
        x=h['x']+i*h['cell'];z=h['z']+j*h['cell']
        l,b,r,t=e.meta['rect'];idx=np.flatnonzero((x>=l)&(x<=r)&(z>=b)&(z<=t)&(self.wet==0))
        p=np.c_[x[idx],.01*self.base[idx],z[idx]]
        y=self.profile(p)
        self.baked[idx]=np.rint(y*100).astype('<i2')
        a.grid=change(self.base,self.baked)
    def profile(self,p):
        q=self.a.local(p)
        x,v,h=q.T
        # Arc length and signed distance along the original clipped footprint.
        d=np.maximum(0,-14.-v)
        # Keep constrained grade by the stair cheek. A strip inside a removed
        # cell is also sampled by clipped land triangles on the outside.
        w=(1.-ease((d-1.20)/np.clip(6.8+3.9*abs(h+5.),7.,16.5)))
        w*=1.-ease((np.maximum(-13.-x,x-64.97)-1.)/9.25)
        w*=1.-ease((v+12.9)/6.3)
        w*=ease((h+8.1)/1.5)
        grade=h+(-5.-h)*w
        # Along the uphill edge, follow the actual course of the flight, not
        # a level shelf running underneath it. No grade imposed on the road crest.
        r=(1.-ease((np.abs(x-65.)-1.2)/9.1))*ease((v+13.)/4.)*(1.-ease((v+4.8)/6.))
        target=np.interp(v,[-14.,-12.9,-10.35,-7.4,-5.7,-2.8,1.],[-5.,-4.99,-4.81,-3.48,-3.22,-1.72,-.30])
        grade+=r*(np.minimum(target,h)-grade)
        # Follow the through lane longitudinally. Its centreline bends from
        # the south lip to the upper tie at 76,-.308. Crossfall-only easing
        # would put a steep hump in the middle of the lane.
        station=.779*(x-62.23)+.627*(v+14.)
        lateral=-.627*(x-62.23)+.779*(v+14.)
        crest=19.315
        rise=np.interp(station,[-1.5,1.,4.,15.,crest,25.5],[-5.,-4.96,-4.43,-1.56,-.865,-.43])
        ribbon=(1-ease((np.abs(lateral-.52)-2.85)/4.92))*ease((station+.5)/2.4)*(1.-ease((station-crest)/4.5))
        ribbon*=ease((v+18.5)/3.1)*(1.-ease((v+.38)/2.5))
        grade+=ribbon*(np.minimum(rise,h)-grade)
        # Preserve the open ground datum where the cut meets the road at an
        # oblique angle. The toe is constrained, not the remaining lane.
        weight=(1-ease((abs(v+14.)-.09)/1.66))*(1-ease((x-65.32)/2.1))*ease((x-53.)/5.)
        grade+=weight*(-5.-grade)
        # Datum follows the resident building, never the reverse. Leave
        # 12 cm of exposed plinth at the back and carry a small fall away
        # from the wall. Beyond the shoulder meet the untouched grade.
        u,t,_=self.dorm(p).T
        west=-u
        north=t-27.
        # Mesh and collision are differently tessellated. Constrain the
        # entire first ring of vertices to the same graded shoulder.
        # The short return falls faster, preserving the lower road below.
        rim=1.-ease((west-2.24)/4.84)
        rim*=1.-ease((north-3.14)/9.16)
        rim*=ease((t-8.82)/4.43)*(1.-ease((u-79.6)/5.8))
        # The angled road above the east end is a second fixed boundary.
        # Return to its original contour before the first kerb vertices.
        rim*=1.-ease((t+u*(2./3.)-82.32)/2.53)
        # The higher return near the landing and the lower lake access
        # have their own grades. Keep both rather than levelling the road.
        rim*=ease((x-64.88)/3.64)
        shoulder=self.level-.119-.032*np.maximum(0.,north)-.181*np.maximum(0.,west)*(1.-ease((t-13.42)/12.8))
        grade+=rim*(shoulder-grade)
        # At the other end of the same slope a thin clipped triangle runs
        # along the last tread. Continue its tangent beyond the corner so
        # its third vertex cannot form an almost vertical 1.4 metre fin.
        back=(1.-ease((np.abs(v+14.)-.34)/2.94))*ease((x-63.98)/1.02)*(1.-ease((x-67.)/2.97))
        fall=-5.+.172*np.maximum(0.,v+14.)+.041*np.maximum(0.,x-65.31)
        grade+=back*(np.minimum(grade,fall)-grade)
        level=grade+self.datum
        if not getattr(self.a,'lake',False):return level
        # Terrain cells are two metres across. Hold the entire first ring
        # against each *existing* cut before grading the carriageway.
        held=(1.-ease((abs(v+14.)-.58)/.69))*(1.-ease((x-65.43)/.87))
        held=np.maximum(held,(1.-ease((np.maximum(north,west)-2.38)/1.41))*
                        (1.-ease((u-79.)/4.)))
        return level+(bank(p,level,self.datum)-level)*(1.-held)
    def sample(self,p,g):
        h=self.h;u=(p[:,0]-h['x'])/h['cell'];v=(p[:,2]-h['z'])/h['cell']
        c=h['cols'];i=np.floor(u).astype(int).clip(0,c-2);j=np.floor(v).astype(int).clip(0,h['rows']-2)
        k=i+j*c;u=np.clip(u-i,0,1);v=np.clip(v-j,0,1)
        a=g[k];b=g[k+1];d=g[k+c];e=g[k+c+1]
        return (a+(b-a)*u+(d-a)*v+np.maximum(0,u+v-1)*(a-b-d+e))*.01
    def fitted(self,p):
        old=self.sample(p,self.base)
        data=np.c_[p[:,0],old,p[:,2]]
        new=self.sample(p,self.baked)
        # Match the exact two sides of the cut, not interpolated apron corners.
        u,v,_=self.a.local(data).T
        weight=(1.-ease((abs(v+14.)-.024)/.6))*(1.-ease(np.maximum(u-65.315,-13.01-u)/3))
        weight=np.maximum(weight,(1.-ease((np.abs(v+14.)-.29)/.92))*ease((u-63.98)/1.02)*(1.-ease((u-67.)/1.7)))
        u,t,_=self.dorm(data).T
        north=(1.-ease((abs(t-27.)-3.13)/1.52))*(1.-ease(np.maximum(-u-2.25,u-79.3)/1.7))
        west=(1.-ease((abs(u)-2.34)/1.22))*(1.-ease(np.maximum(13.24-t,t-30.)/1.7))
        weight=np.maximum(weight,np.maximum(north,west))
        return old,new+(self.profile(data)-new)*weight
    def contacts(self):
        a=self.a;e=a.e
        for j,(page,n,kind,_) in enumerate(e.physics):
            if kind not in ('land','retaining','wall-ground'):continue
            p=e.solid.p[e.ci==j].reshape(-1,3).astype(float)
            old,adjusted=self.fitted(p)
            ix=np.flatnonzero(abs(np.rint(adjusted*100)-np.rint(old*100))>=1)
            if not len(ix):continue
            q=p.copy()
            if kind=='land':
                check(np.max(abs(p[ix,1]-old[ix]))<.25,('Other contact ownership',page))
                q[ix,1]=adjusted[ix]
            elif kind=='retaining':
                # The vertical apron skirt is also a collider. Keep its
                # underside, lower its top with the new cut and leave a hair
                # of room below adjacent horizontal triangles.
                u,v,h=self.a.local(p[ix]).T
                take=ix[(h>-5.08)&(u>=-13.05)&(u<=65.8)&(v<-.5)]
                q[take,1]=np.maximum(self.datum-5.11,adjusted[take]-.035)
                du,dt,dh=self.dorm(p[ix]).T
                slots=ix[(du>-.03)&(dt>12.)&(dh>self.sill-1.86)&(du<=84.)]
                q[slots,1]=adjusted[slots]-.024
            else:
                # The low lake coping was exported as wall-ground.
                u,v,h=self.a.local(p[ix]).T
                take=ix[(u>=29)&(u<=43)&(v>-20.5)&(v<-19.)]
                q[take,1]+=adjusted[take]-old[take]
            move=change(np.rint(p*100),np.rint(q*100))
            if move:a.contact[page]=dict(page=page,faces=n,move=move)
        p=self.roots[:,:3]
        old,new=self.fitted(p)
        keep=(abs(p[:,1]-old)<.32)&(np.abs(new-old)>.005)
        a.roots=[[int(i),int(round(100*p[i,1])),int(round(100*new[i]))] for i in np.flatnonzero(keep)]
    def visuals(self):
        a=self.a;e=a.e;l=a.l
        # All exterior terrain, including road paint, is addressed in its own
        # native page grid. Only use the undisturbed part of the authored cut.
        # At low detail the adjacent building also lives in site-base.
        # Exclude all registered objects before choosing ground vertices.
        parcel=np.flatnonzero((e.kinds==l.names.index('site-base'))&(a.src<0))
        for name in ('hs','js'):
            _,lookup=source_map(l,a.trace,name)
            parcel=parcel[lookup(e.labels[parcel])<0]
        eligible=(e.kinds==l.names.index('ground'))
        eligible[parcel]=True
        ix=np.flatnonzero(eligible)
        q=a.local(a.stage[ix])
        ix=ix[(q[:,:,0].max(1)>-26)&(q[:,:,0].min(1)<157)&(q[:,:,1].max(1)>-42)&(q[:,:,1].min(1)<3)]
        # A CPU-draped tree fan can produce several visible faces from one.
        ix=ix[np.unique(e.ids[ix],return_index=True)[1]]
        p=l.faces['p'][e.ids[ix]].astype(float)
        old,new=self.fitted(p.reshape(-1,3))
        ink=a.ink[ix]
        road=np.isin(ink[:,3],[0,4,5,7,8,9])
        wall=(ink[:,:3]==[149,144,129]).all(1)&(a.src[ix]<0)
        bed=(ink[:,:3]==[156,150,133]).all(1)
        terrain=road&~bed&~wall
        diff=p[:,:,1]-old.reshape(-1,3)
        du,dt,dh=self.dorm(p).transpose(2,0,1)
        dorm=(du>-2.38)&(dt>11.)&(du<84.)
        upper=np.where(dorm,dh>self.sill-1.86,a.local(p)[:,:,2]>-5.08)
        valid=(terrain[:,None]&(abs(diff)<.65))|(wall[:,None]&upper)
        z=new.reshape(-1,3)
        after=p.copy()
        dressing=np.where(dorm, np.clip(diff,-.005,.005),np.clip(diff,-.024,.045))
        # Eliminate different vertical biases on the same ground vertex
        # on opposite sides of a streaming boundary. Keep paint above asphalt.
        turf=np.isin(ink[:,3],[4,7])|(ink==[174,170,153,0]).all(1)
        dressing[turf]=0.
        after[:,:,1]=np.where(valid&((np.abs(new-old)>.001).reshape(-1,3)),
            z+np.where(wall[:,None],-.018,dressing),p[:,:,1])
        if getattr(a,'lake',False):
            # Pull in the one shared corner of the old paved apron. It
            # projected across the embankment. Move BOTH materials in
            # source space, keeping the north walk clear of the dorm wall.
            corner=(abs(p[:,:,0]+1108.1)<.012)&(abs(p[:,:,2]+405.)<.012)
            check(corner.sum()==11 and set(ink[corner.any(1),0])=={153,174},
                  'New Huashan apron corner')
            goal=self.world(np.array([ -1.19,28.51,0. ]))
            goal[1]=self.sample(goal[None],self.baked)[0]
            after[corner]=goal
            a.stats['sharedApronCorners']=int(corner.sum())
        # Old roadside coping, treads and their balustrade are not turf.
        # Preserve their profile, bend with the shared grade. The upright
        # tube uses a single footing displacement, not a per-height warp.
        u,v,_=a.local(p.mean(1)).T
        turn=(u>28.95)&(u<42.16)&(v>-20.24)&(v<-13.84)
        coping=turn&np.isin(ink[:,3],[40,41,42])
        upright=turn&((ink==[81,91,92,0]).all(1)|(ink==[143,148,148,0]).all(1))
        after[coping,:,1]=p[coping,:,1]+(new-old).reshape(-1,3)[coping]
        if upright.any():
            pos=p[upright].reshape(-1,3).mean(0,keepdims=True)
            before,now=self.fitted(pos)
            after[upright,:,1]=p[upright,:,1]+float(now[0]-before[0])
        selected=np.flatnonzero((abs(after-p)>.00045).any(axis=(1,2)))
        a.apply(ix[selected],after[selected])
        # Rounding/corner edits are checked against the original signed page.
        a.stats['shoreFaces']=len(selected)
        a.stats['shoreDelta']=round(float(np.max(abs(after-p))),3)

def stitch(a):
    forecourt(a)
    threshold(a)
    a.fit=g=Shore(a)
    g.contacts()
    g.visuals()
