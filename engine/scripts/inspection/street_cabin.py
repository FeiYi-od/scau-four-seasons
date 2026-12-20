# SPDX-License-Identifier: MIT
"""Turn existing side sheets into working door leaves, preserving trim.

The authored side glass belongs to the same leaf as that side's handle,
mirror, door pocket, window switch, pencil trim and latch. All derive
their pivot from the same measured hinge in the vehicle metadata.
"""
from math import pi
import numpy as np

from .street_trim import angle
from .stock import require


def divide(polygon,axis,at,direction):
    """Cut in vehicle space and interpolate the original split normals."""
    yes=[];no=[]
    a=polygon[-1];da=(a[axis]-at)*direction
    for b in polygon:
        db=(b[axis]-at)*direction
        if (db>=0)!=(da>=0):
            mid=a+(b-a)*(da/(da-db))
            mid[axis]=at
            mid[3:]/=np.linalg.norm(mid[3:])
            yes.append(mid);no.append(mid)
        (yes if db>=0 else no).append(b)
        a,da=b,db
    return yes,no


def shell(trim,row,meta,pivots,doors,original):
    p,n,i,layer,block=original
    ink=np.array([x['name'] for x in row['palette']])[i]
    x,y,z=p.mean(1).T
    role=np.full(len(p),'body',object)
    role[(ink=='screen')&(z<0)]='glassFront'
    role[(ink=='glass')|((ink=='screen')&(z>0))]='glassSide'
    # Keep the original lamp edges but darken their housings. The
    # prismatic daytime bands sit above them, not on the same surface.
    i[ink=='head']=trim.ids['optic']
    i[ink=='red']=trim.ids['ruby']
    # Exterior() creates two independent sides. Select the main grid
    # pieces by size and role. Exclude the actual roof and wheel arches.
    pane=np.bincount(block)[block]>900
    shell=pane&(block!=0)&np.isin(layer,['exterior','body_sides'])
    require(len(np.unique(block[shell]))==4,'Review changed side grids')
    hinge=np.array(meta['door']['hinge'])
    tip=np.array(meta['door']['tip'])
    low=meta['steps'][0][1]
    front=hinge[2];back=tip[2]
    cut=((2,front,1),(2,back,-1),(1,low,1))
    # Remove only the original cosmetic shadow rods at the front jambs.
    # Their contour is now a real seam of the moving and stationary skins.
    line=(layer=='details')&(ink=='shadow')&(np.bincount(block)[block]<18)&(z<.67)
    role[line]='omit'
    details=(layer=='details')&~line&(z<.54)&(y<1.29)
    current=shell.copy()
    partly=np.zeros(len(p),bool)
    for axis,at,sgn in cut:
        d=(p[:,:,axis]-at)*sgn
        current&=np.max(d,axis=1)>0
        partly|=(d.min(1)<0)&(d.max(1)>0)
    pieces=current&partly
    role[pieces]='cut'
    for side,suffix in ((1,'R'),(-1,'L')):
        door='door'+suffix
        glass='glassDoor'+suffix
        for group in (door,glass):
            pivots[group]=(hinge*[side,1,1]).tolist()
            doors[group]=dict(side=side,travel=[0.,0.,0.],yaw=side*meta['door']['yaw'])
        active=(((current&~partly)|details)&(x*side>0))
        role[active]=door
        role[active&(ink=='glass')]=glass
        sections=[]
        def record(path,label):
            for j in range(1,len(path)-1):
                tri=np.stack([path[t]for t in (0,j,j+1)])
                v=tri[:,:3]
                if np.linalg.norm(np.cross(v[1]-v[0],v[2]-v[0]))>1.e-10:
                    sections.append((label,v,tri[:,3:],i[f]))
        jambs=[];frames=[];borders=[[]for _ in cut]
        for f in np.flatnonzero(pieces&(x*side>0)):
            poly=list(np.column_stack((p[f],n[f])))
            clear=ink[f]=='glass'
            for axis,at,sgn in cut:
                if not poly:break
                poly,rest=divide(poly,axis,at,sgn)
                record(rest,'glassSide' if clear else 'body')
            record(poly,glass if clear else door)
            for a,b in zip(poly,poly[1:]+poly[:1]):
                a,b=a[:3],b[:3]
                if np.linalg.norm(b-a)<1e-7:continue
                for k,(axis,at,sgn) in enumerate(cut):
                    if abs(a[axis]-at)+abs(b[axis]-at)>1.e-7:continue
                    borders[k].extend((a,b))
                    # A thick edge and its weather seal. The stationary
                    # side is recessed by 5 mm across the seam.
                    thick=np.array([side*(.031 if clear else .069),0.,0.])
                    inset=np.eye(3)[axis]*sgn*.005
                    A,B=a-thick,b-thick
                    frames.extend([[a,b,B],[a,B,A]])
                    jambs.extend([[a-inset,B-inset,b-inset],[a-inset,A-inset,B-inset]])
        trim.add(door,'graphite',frames)
        trim.add('body','leather',jambs)
        for k,points in enumerate(borders):
            if not points:continue
            path=np.unique(np.round(points,5),axis=0)
            path=path[path[:,1 if k<2 else 2].argsort()]
            path=path[np.r_[True,np.linalg.norm(np.diff(path,axis=0),axis=1)>.003]]
            path[:,0]+=side*.0015
            if len(path)>1:trim.tube(door,'ink',path,.0049,5,reference=[1.,0.,0.])
        for key in ('body','glassSide',door,glass):
            items=[s[1:] for s in sections if s[0]==key]
            if items:
                trim.parts[key].append(tuple(np.asarray(v) for v in zip(*items)))
    for key in np.unique(role):
        if key in ('omit','cut'):continue
        take=role==key
        trim.parts[key].append((p[take],n[take],i[take]))
    meta['replacedTriangles']=int(row['parts']['inside']+pieces.sum()+line.sum())
    meta['splitTriangles']=int(pieces.sum())
    meta['seamTriangles']=int(line.sum())


def panels(t,r,s):
    # Interior door cards follow the moving skins. A separate floor and
    # stub pillars leave an open route down to the sill on either side.
    z0,z1=s['door']['hinge'][2],s['door']['tip'][2]
    sill=s['steps'][0][1]
    width=r['width']*.5
    mid=(z0+z1)*.5
    length=z1-z0
    belt=min(v[2] for v in r['sections'] if -.22<v[0]<.77)
    trim=width-.15
    y=belt-.112
    for side,suffix in ((1,'R'),(-1,'L')):
        role='door'+suffix
        def pad(key,x,h,z,dx,dy,dz,b=.005,layer=role):
            t.pad(layer,key,[x*side,h,z],[dx,dy,dz],b)
        # Card, hand hold, pull, brushed handle, thumb switch and speaker.
        pad('graphite',width-.099,(sill+belt-.035)*.5,mid,.074,belt-sill-.048,length-.045,.023)
        pad('leather',width-.13,belt-.059,mid,.038,.068,length-.049,.016)
        pad('oak',width-.142,y-.06,mid+.011,.018,.15,length-.088,.007)
        pad('metal',width-.153,y-.003,mid,.008,.011,length-.094,0)
        pad('leather',trim-.018,y-.177,mid+.118,.085,.065,length*.63,.016)
        pad('piano',trim-.032,y-.144,mid-.053,.039,.008,.164,.002)
        for d in (-.048,0,.048):pad('stripe',trim-.032,y-.139,mid-.053+d,.027,.007,.029,0)
        pad('ink',trim-.002,y-.059,mid-.174,.026,.061,.194,.009)
        pad('silver',trim-.019,y-.056,mid-.17,.022,.022,.116,.005)
        pad('rubber',width-.156,sill+.117,mid+.087,.048,.118,.582,.014)
        pad('ink',width-.164,sill+.178,mid+.087,.019,.013,.523,0)
        for dz in np.arange(8)*.017:
            pad('ink',trim-.004,sill+.12,z0+.104+dz,.012,.096,.007,0)
        # Fixed sill, foot mat bead, curved body return and rear trim.
        pad('ink',width-.133,sill-.061,mid,.177,.114,length+.067,.011,'body')
        pad('metal',width-.142,sill-.002,mid,.089,.007,length-.119,.003,'body')
        pad('graphite',width-.115,(sill+belt)*.5,z1+.51,.109,belt-sill-.045,1.012,.024,'body')
        pad('leather',width-.173,belt-.082,z1+.5,.061,.077,.952,.018,'body')
        pad('ink',width-.127,sill+.23,z0-.081,.135,.459,.136,.017,'body')
        # Clip profile for beltline chrome. Do not bridge the door cut.
        for za,zb,g in ((z0+.013,z1-.013,role),(z1+.011,min(1.12,z1+.86),'body')):
            ring=[]
            for z in np.linspace(za,zb,8):
                x,w,h,_,_=min(r['sections'],key=lambda q:abs(q[0]+z-.037))
                ring.append([side*(w*.992),h-.002,z])
            t.tube(g,'metal',ring,.008,6)
        # A discreet brushed contact strip at the lower rocker.
        pad('stripe',width-.082,r['clearance']+.052,0.,.048,.046,min(1.78,z1-z0+.55),.012,'body')

def finish(parts,row,raw,meta,pivots,doors):
    from .street_rig import geom
    from .street_trim import Trim
    from .street_cockpit import seats,wheel,dashboard
    t=Trim(parts,row)
    shell(t,row,meta,pivots,doors,geom(raw,'shell'))
    panels(t,row,meta)
    seats(t,row,meta)
    wheel(t,meta)
    dashboard(t,row,meta)
    from .street_lamps import details,windscreen
    source=geom(raw,'shell')
    details(t,row,meta,source)
    windscreen(t,row,meta,source)
