# SPDX-License-Identifier: MIT
"""Restore wheel cavities and windscreen clearance on the verified coach mesh."""
import numpy as np


def _frame(tangent,normal):
    t=tangent/np.linalg.norm(tangent)
    u=np.cross(t,normal)
    u/=np.linalg.norm(u)
    return np.stack([t,u,np.cross(t,u)],1)


def _bend(p,n,old,new):
    # Rotate the original pipe cross sections and corner normals together.
    src,dst=np.asarray(old),np.asarray(new)
    edge=np.linalg.norm(p[...,None,:]-src,axis=-1).argmin(axis=2)
    for i in range(len(src)):
        sel=edge==i
        left,right=max(i-1,0),min(i+1,len(src)-1)
        a=_frame(src[right]-src[left],(0,0,1))
        b=_frame(dst[right]-dst[left],(0,0,1))
        p[sel]=(p[sel]-src[i])@a@b.T+dst[i]
        n[sel]=n[sel]@a@b.T


def park_wipers(p,n,piece):
    # The photographic model has both wipers raised mid-sweep. Their two
    # black stalks cross the driver's view and float off the glass that way.
    for side,blade,arm in [(1,49,50),(-1,84,85)]:
        def adjust(part,old,new):
            sel=piece==part
            q,m=p[sel].copy(),n[sel].copy()
            _bend(q,m,np.array(old)*[side,1,1],np.array(new)*[side,1,1])
            p[sel],n[sel]=q,m
        adjust(blade,[[.674,2.401,-4.075],[.682,2.239,-4.157],[.739,1.855,-4.289],[.765,1.306,-4.364]],
                     [[.076,1.505,-4.355],[.241,1.487,-4.361],[.521,1.457,-4.366],[.931,1.411,-4.372]])
        adjust(arm,[[.712,1.331,-4.359],[.132,1.856,-4.3]],
                   [[.765,1.306,-4.364],[.521,1.457,-4.376]])


RADIUS=.548
INNER=.731
OUTER=1.176


def _planes(side,z):
    # A half cylinder, open at the bottom. Normals point into the cutout.
    yield np.array([side,0.,0.]),-INNER
    for angle in np.linspace(0,np.pi,25):
        y,k=np.sin(angle),np.cos(angle)
        yield np.array([0.,-y,-k]),RADIUS+.528*y+z*k


def _difference(poly,planes):
    """Partition one convex polygon, preserving the interpolated corner data."""
    for normal,bias in planes:
        sides=poly[:,:3]@normal+bias
        if sides.min()>=-1e-9:continue
        if sides.max()<=1e-9:
            yield poly
            return
        inside,outside=[],[]
        for i,d in enumerate(sides):
            e=sides[i-1]
            if min(d,e)<-1e-9 and max(d,e)>1e-9:
                cut=poly[i-1]+(poly[i]-poly[i-1])*(e/(e-d))
                inside.append(cut);outside.append(cut)
            if d>=-1e-9:inside.append(poly[i])
            if d<=1e-9:outside.append(poly[i])
        if len(outside)>2:yield np.asarray(outside)
        if len(inside)<3:return
        poly=np.asarray(inside)


def wheelhouses(p,n,ink,piece):
    # A closed shell under the painted wheel surrounds hid half a wheel
    # during steering, and let its top poke through the occupied cabin.
    # Clip only stationary geometry. The original four rims stay intact.
    lo,hi=p.min(1),p.max(1)
    touched=(lo[:,1]<1.08)&~np.isin(piece,[18,19,53,54])
    groups=[]
    for z in [-2.328,2.328]:
        for side in [-1,1]:
            hit=touched&(lo[:,2]<z+RADIUS)&(hi[:,2]>z-RADIUS)
            hit&=(hi[:,0]>INNER) if side>0 else (lo[:,0]<-INNER)
            groups.append((hit,list(_planes(side,z))))
    affected=np.logical_or.reduce([hit for hit,_ in groups])
    if not affected.any():return p,n,ink
    pieces,indices=[],[]
    for k in np.flatnonzero(affected):
        polys=[np.column_stack((p[k],n[k]))]
        for hit,planes in groups:
            if hit[k]:polys=[part for poly in polys for part in _difference(poly,planes)]
        for poly in polys:
            for j in range(1,len(poly)-1):
                pieces.append(poly[[0,j,j+1]])
                indices.append(ink[k])
    patch=np.array(pieces)
    v=patch[:,:,:3]
    length=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
    take=length>1e-10
    normals=patch[take,:,3:]
    normals/=np.linalg.norm(normals,axis=2,keepdims=True)
    return (np.concatenate((p[~affected],v[take])),
            np.concatenate((n[~affected],normals)),np.concatenate((ink[~affected],np.array(indices)[take])))


def liners():
    # Sidewalls and curved splash guards. The back plate occludes the
    # original open underside, not the visible wheel face.
    faces=[]
    for z in [-2.328,2.328]:
        for sign in [-1,1]:
            outer=OUTER*sign
            inner=INNER*sign
            path=[[.345,z+RADIUS]]
            for t in np.linspace(0,np.pi,25):
                path.append([.528+RADIUS*np.sin(t),z+RADIUS*np.cos(t)])
            path.append([.345,z-RADIUS])
            pivot=[inner,.502,z]
            for a,b in zip(path,path[1:]+path[:1]):
                faces.append([pivot,[inner,*a],[inner,*b]])
            for a,b in zip(path,path[1:]):
                faces.extend([[[inner,*a],[outer,*a],[inner,*b]],[[inner,*b],[outer,*a],[outer,*b]]])
    p=np.asarray(faces)
    n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
    n/=np.linalg.norm(n,axis=1,keepdims=True)
    return p,np.repeat(n[:,None,:],3,1),np.full(len(p),27)


def portals(p,n,ink):
    # The original passenger panel was painted onto a closed vehicle shell.
    # Cut both skins, including the inner handrail and edge of the floor,
    # before adding moving leaves. The driver's seat and mirrors stay fixed.
    lo,hi=p.min(1),p.max(1)
    affected=((hi[:,0]>.791)|(lo[:,0]<-.791))&(hi[:,1]>.24)&(lo[:,1]<2.682)
    affected&=(hi[:,2]>-3.87)&(lo[:,2]<-2.92)
    if not affected.any():return p,n,ink
    planes=[(np.array([0,1,0]),-.24),(np.array([0,-1,0]),2.682),
            (np.array([0,0,1]),3.87),(np.array([0,0,-1]),-2.92)]
    pieces,indices=[],[]
    for k in np.flatnonzero(affected):
        polys=[np.column_stack((p[k],n[k]))]
        for side in (-1,1):
            cuts=[(np.array([side,0,0]),-.791),*planes]
            polys=[part for poly in polys for part in _difference(poly,cuts)]
        for poly in polys:
            for j in range(1,len(poly)-1):
                pieces.append(poly[[0,j,j+1]])
                indices.append(ink[k])
    if not pieces:return p[~affected],n[~affected],ink[~affected]
    patch=np.array(pieces)
    v=patch[:,:,:3]
    length=np.linalg.norm(np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0]),axis=1)
    take=length>1e-10
    normals=patch[take,:,3:]
    normals/=np.linalg.norm(normals,axis=2,keepdims=True)
    return (np.concatenate((p[~affected],v[take])),
            np.concatenate((n[~affected],normals)),np.concatenate((ink[~affected],np.array(indices)[take])))


def door_parts(parts):
    def quad(key,ink,p,a,b):
        p=np.asarray(p)
        q=np.array([p,p+a,p+a+b,p+b])
        norm=np.cross(a,b);norm=norm/np.linalg.norm(norm)
        parts[key].append((q[[0,1,2,0,2,3]].reshape(-1,3,3),np.tile(norm,(2,3,1)),np.array([ink,ink])))

    def block(key,ink,x,y,z,w,h,d):
        center=np.array([x,y,z])
        half=np.array([w,h,d])*.5
        for axis in range(3):
            a,b=(axis+1)%3,(axis+2)%3
            for sign in [-1,1]:
                start=center-half
                start[axis]=center[axis]+sign*half[axis]
                u=np.zeros(3);v=np.zeros(3)
                u[a]=2*half[a];v[b]=2*half[b]
                quad(key,ink,start,u if sign>0 else v,v if sign>0 else u)

    for side,letter in [(-1,'L'),(1,'R')]:
        door,glass,step='door'+letter,'glassDoor'+letter,'step'+letter
        # Recessed staircase in the sidewall, with a telescoping lower tread.
        mid=-3.395
        for z in [-3.886,-2.904]:
            block('body',25,side*.981,.546,z,.381,.412,.036)
            block('body',27,side*1.147,1.58,z,.079,2.248,.047)
        block('body',27,side*1.127,2.687,mid,.127,.057,1.008)
        block('body',25,side*.793,.51,mid,.032,.449,.96)
        block('body',25,side*.904,.707,mid,.226,.074,.96)
        block('body',25,side*1.008,.545,mid,.032,.25,.96)
        block('body',25,side*1.102,.433,mid,.218,.066,.96)
        block('body',30,side*1.192,.466,mid,.027,.004,.93)
        block('body',30,side*.998,.744,mid,.027,.004,.93)
        block('body',25,side*1.163,.39,mid,.062,.083,.937)
        # Deployed bracket and plate dimensions. Retract them into the
        # chassis envelope for the unpowered/default glTF pose below.
        block(step,14,side*1.019,.195,mid,.31,.054,.863)
        for z in [-3.69,-3.10]:
            block(step,14,side*.861,.318,z,.232,.204,.042)
            block(step,27,side*.788,.401,z,.238,.054,.066)
        block(step,30,side*1.164,.204,mid,.022,.04,.863)
        for j in range(7):
            block(step,27,side*(.901+j*.033),.224,mid,.019,.004,.831)
        for p,_,_ in parts[step]:
            p+=[-side*.239,.147,0.]
        # The lower driver's panel matches the original ivory livery. The
        # passenger side has a lower vision window and black split centre.
        x=side*1.188
        for z in [-3.847,-2.943]:
            block(door,27,x,1.56,z,.064,2.222,.052)
        for y in [.473,1.468,2.646]:
            block(door,27,x,y,mid,.064,.061,.963)
        if side<0:
            block(door,5,x,.977,mid,.052,.957,.866)
            block(door,14,side*1.219,1.274,-3.075,.024,.039,.156)
            block(door,8,side*1.219,.681,-3.712,.022,.048,.122)
        else:
            block(door,27,x,1.56,mid,.073,2.221,.033)
            quad(glass,20,[x,.501,-3.824],[0,.94,0],[0,0,.858])
        quad(glass,20,[x,1.494,-3.824],[0,1.126,0],[0,0,.858])
