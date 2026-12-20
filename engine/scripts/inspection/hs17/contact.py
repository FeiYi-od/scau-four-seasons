# SPDX-License-Identifier: MIT
"""Retire individual survey faces and refit the navigable dorm to the 17th plan."""
import gzip
import json
from pathlib import Path

import numpy as np

from retire import LEGACY, upstream, site, span, load, unpack, SCALE, world
from model import OPEN, place, shift

LEG = json.loads(upstream(LEGACY, '51f2fdff1ba45ab4251e5ea602c6e4d59ee810da9181162bdc014f8d892ed2a2'))
LEVELS = [-3.585,.015,3.815,7.315,10.815,14.315]
STAIRS = ('12w.', '12e.', '13w.', '13e.')
WALLS = [w for w in LEG['walls'] if w['id'].startswith(STAIRS+('L','east.dorm','east.northDorm','joint.78.16','base.'))
         and not w['id'].startswith('base.tower.')]


def read_pages(ref):
    h,b = unpack(gzip.decompress(load(ref)))
    at = len(b)-sum(r[3]*18 for r in h['pages']) if 'tile' in h else 0
    for tx,tz,k,n,x,z,X,Z in h['pages']:
        start = at
        at += n*18
        if X < -1109 or x > -1007 or Z < -407 or z > -362:
            continue
        q = np.frombuffer(b,dtype='u1',offset=start,count=n*18).reshape(18,n).T.copy()
        p = q.view('<i2').reshape(n,3,3)*.01+[tx*32,0,tz*32]
        yield 'surface.'+k+'.'+str(tx)+'.'+str(tz), k, p


def physical(atlas):
    counts = np.zeros(len(WALLS),int)
    cuts = []
    nf = 0
    for key,k,p in read_pages(atlas['contact']):
        q = site(p)/[SCALE,SCALE,1]
        x,y,z = q.mean(1).T
        if k=='building':
            sel = np.zeros(len(p),bool)
            for i,w in enumerate(WALLS):
                a,b = np.array(w['a']),np.array(w['b'])
                axis = b-a
                length = np.linalg.norm(axis)
                axis /= length
                xy = q[:,:,:2]-(a+b)/2
                rad = w['radius']
                m = (np.abs(abs(xy@axis)-(length/2+min(rad,.055/SCALE)))<.008)
                m &= abs(abs(xy@[-axis[1],axis[0]])-rad)<.008
                m &= np.minimum(abs(q[:,:,2]-w['bottom']),abs(q[:,:,2]-w['top']))<.006
                match = m.all(1)
                counts[i] += match.sum()
                sel |= match
        elif k=='floor':
            # Exclude the courtyard, tower, eastern ramps and landing.
            sel = (x>19)&(x<98.1)&(y<-.001)&(y>-11.1)|(x>0)&(x<78)&(y>16)&(y<27.1)
            nf += sel.sum()
        else:continue
        if sel.any():cuts.append(dict(id=key,faces=len(p),drop=span(sel)))
    assert nf==308,nf
    assert (counts>=12).all(),[(w['id'],int(c))for w,c in zip(WALLS,counts) if c!=12][-15:]
    assert sum(n for cut in cuts for a,n in cut['drop'])==nf+12*len(WALLS)
    return cuts


def axes(tag):
    old = np.arange(20)*78/19 + (20 if tag=='12' else 0)
    start = 26.54652631578948 if tag=='12' else 9.677473684210526
    sizes = np.full(19,3.536)
    sizes[[6,13 if tag=='12' else 14]] = 78/19
    return old, start + np.r_[0,np.cumsum(sizes)]


def flex(tag,xy):
    x,y = xy
    a,b = axes(tag)
    xx = np.interp(x,a,b)+min(x-a[0],0)+max(x-a[-1],0)
    if y < -5.60:y -= 2.292
    if y > 21.60:y += 1.292 if x<14*78/19-.05 and y<25.56 else 2.292
    return xx,y


def side(row):
    name = row['id']
    if name.startswith(STAIRS):return name[:2]
    return '12' if 'south' in name or name in ('east.dorm','base.clothes') else '13'


def quad(out,tag,points):
    q = place(tag,points)
    out.extend(q[[[0,1,2],[0,2,3]]])


def deck(out,tag,x,y,X,Y,z):
    quad(out,tag,[(x,y,z),(X,y,z),(X,Y,z),(x,Y,z)])


def wall(out,tag,a,b,low,top,r=.045):
    # Closed perimeter rather than a single infinitely thin wall.
    start = np.array(a)
    finish = np.array(b)
    axis = (finish-start)/np.linalg.norm(finish-start)
    offset = r*np.array([-axis[1],axis[0]])
    corners = [start-offset,finish-offset,finish+offset,start+offset]
    for i,p in enumerate(corners):
        q = corners[(i+1)%4]
        quad(out,tag,[(*p,low),(*q,low),(*q,top),(*p,top)])


def rooms(rows,floor,walls):
    for r in rows:
        key,x,y,z,d = (r[k] for k in ('bay','x','y','z','d'))
        tag = key[:2]
        def segment(u,v,U,V,h,radius=.05):
            wall(walls,tag,(x+d*u,y+d*v),(x+d*U,y+d*V),z-.05,z+h,radius)
        if key not in OPEN:
            segment(-1.77,-.12,1.77,-.12,2.95,.105)
            continue
        deck(floor,tag,x-1.71,y-.27*d,x+1.71,y+8.69*d,z)
        segment(-1.77,-.12,-.45,-.12,2.95,.105)
        segment(.45,-.12,1.77,-.12,2.95,.105)
        segment(-.446,-.12,-.446,.78,2,.022)
        segment(-1.71,8.65,1.71,8.65,2.95)
        for sign in (-1,1):
            segment(sign*1.73,-.11,sign*1.73,8.65,2.95)
            # Service units, wardrobes and the three study/loft bays form
            # one continuous boundary either side of the open aisle.
            segment(sign*.55,.012,sign*.55,2.36,2.42,.032)
            segment(sign*.644,2.36,sign*.644,8.45,2.26)
            segment(sign*.55,.012,sign*1.71,.012,2.42)
            segment(sign*.59,8.45,sign*1.71,8.45,2.26)


def structure(atlas,raw):
    floor,walls,roof = [],[],[]
    for row in LEG['floors']:
        key = row['id']
        if not key.startswith(STAIRS+('L','base.')) or key=='base.tower':continue
        tag = side(row)
        x,y = flex(tag,row['poly'][0])
        X,Y = flex(tag,row['poly'][2])
        if key.startswith('L') and key.endswith('.north'):
            # The expanded western gallery begins 0.82 m before the
            # eastern stair reaches its own deck. Keep that shaft open.
            X = axes('13')[1][14]
        if key in ('L4.north','L5.north','L4.south','L5.south'):
            x -= .17
        deck(floor,tag,x,y,X,Y,row['z'])
    for row in LEG['ramps']:
        if not row['id'].startswith(STAIRS):continue
        tag = side(row)
        x,y = flex(tag,row['a'][:2])
        X,Y = flex(tag,row['b'][:2])
        z,Z = row['a'][2],row['b'][2]
        w = row['width']/2
        quad(floor,tag,[(x-w,y,z),(x+w,y,z),(X+w,Y,Z),(X-w,Y,Z)])
    for row in WALLS:
        key = row['id']
        if key in ('12w.0.balcony','12e.0.balcony','L0.north.n','13e.0.balcony'):continue
        if key.startswith('L') and not key.startswith('L0'):
            if '.room.' in key or key.endswith('northNorthEast'):continue
            if key.startswith(('L4','L5')) and key.endswith('.w'):continue
        tag = side(row)
        a,b = (flex(tag,row[k]) for k in ('a','b'))
        if key.endswith('north.guardWest'):b = (70.66,16)
        wall(walls,tag,a,b,row['bottom'],row['top'],row['radius'])
    # The two southern B1 openings lead outdoors. The former balcony
    # barriers closed both lanes while leaving the adjoining brick hollow.
    outer = axes('12')[1]
    for i,j in [(0,6),(7,13),(14,19)]:
        wall(walls,'12',(outer[i],-13.192),(outer[j],-13.192),-7.0,-.08,.10)
    for i in [0,6,7,13,14,19]:
        wall(walls,'12',(outer[i],-13.292),(outer[i],-11.17),-6.9,-.08,.085)
    # Centimetre quantization of the old circular threshold can leave a
    # narrow seam at y=0/16. Extend the tangent strip under its stone sill.
    for h in LEVELS:
        deck(floor,'12',71,-.12,77.53,.06,h)
        deck(floor,'13',71,15.94,77.53,16.12,h)
    rooms(json.loads((raw/'rooms.json').read_bytes()),floor,walls)
    # Full elevations share one owner with the retained tower. Carry its
    # existing contacts over byte-for-byte at the original cm lattice.
    arch = next(r for r in atlas['layers'] if r['path']=='campus/architecture.bin.gz')
    for _,kind,p in read_pages(arch):
        if kind not in ('architecture-roof-613986275','architecture-edge-613986275'):continue
        x,y,z = (site(p.mean(1))/[SCALE,SCALE,1]).T
        part = p[(x>62)&(y>0)&(y<16)&(z>15)]
        (roof if 'roof' in kind else walls).extend(part)
    # Basement posts, rather than a solid barrier across the bike aisle.
    # All twenty span lines end in one individually measured column.
    posts = 0
    bikes = 0
    for ob in json.loads((raw/'objects.json').read_bytes()):
        if ob['name']=='HS_13栋_B1_01_结构':
            from repeats import components
            with np.load(raw/(str(ob['key'])+'.npz')) as m:
                a = np.asarray(ob['matrix'])
                v = m['vertices']@a[:3,:3].T+a[:3,3]
                t = m['faces']
            for idx in components(t,len(v)):
                points = v[t[idx].ravel()]
                x,y,z = points.min(0)
                X,Y,Z = points.max(0)
                if y<29 or z>-3.59 or Z-z<3.5:continue
                wall(walls,'13',(x,(y+Y)/2),(X,(y+Y)/2),z,Z,(Y-y)/2)
                posts += 1
        if ob['name'].startswith('HS_13栋_B1_自行车'):
            # Keep the aisle between the parked front wheels and the rail
            # open. Only the actual tyre frames and their handlebars block.
            with np.load(raw/(str(ob['key'])+'.npz')) as m:
                a = np.asarray(ob['matrix'])
                v = m['vertices']@a[:3,:3].T+a[:3,3]
            lo,hi = v.min(0),v.max(0)
            assert hi[1]-lo[1]>1.5 and hi[0]-lo[0]<.7
            x = (lo[0]+hi[0])/2
            bar = v[v[:,2]>hi[2]-.12].mean(0)[1]
            wall(walls,'13',(x,lo[1]+.05),(x,hi[1]-.05),lo[2]-.02,hi[2],.12)
            wall(walls,'13',(lo[0],bar),(hi[0],bar),hi[2]-.16,hi[2],.05)
            bikes += 1
        if not ob['name'].endswith('屋面_01_结构'):continue
        tag = ob['name'][3:5]
        with np.load(raw/(str(ob['key'])+'.npz')) as m:
            p = m['vertices'][m['faces']]
        normal = np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        sel = (normal[:,2]>.001)&(p[:,:,2].min(1)>10.75)
        roof.extend(place(tag,p[sel]))
        _,b = axes(tag)
        for i,z in [(0,10.82),(3,14.32),(6,17.82)]:
            X = b[i+3] if i<6 else b[19]
            yt,yb = (0,-13.292) if tag=='12' else (29.292,16)
            for y in (yt,yb):
                wall(walls,tag,(b[i],y),(X,y),z-.04,z+1.04)
            wall(walls,tag,(b[i],yb),(b[i],yt),z-.04,z+1.04)
            if i<6:
                a,c = (-13.292,-2.01) if tag=='12' else (16,26.18)
            else:a,c = yb,yt
            wall(walls,tag,(X,a),(X,c),z-.04,z+1.04)
    assert bikes == 16 and posts == 20,(bikes,posts)
    # Fixed apron at the cut ends where the narrowed wings meet the old yard.
    west12,west13 = axes('12')[1][0],axes('13')[1][0]
    edge = 20*SCALE-shift('12')[0]
    deck(floor,'12',edge,-13.292,west12,0,-3.87)
    # Keep the jamb beneath the patio, including the deep western edge.
    wall(walls,'12',(edge,-13.25),(edge,-.06),-10.65,-3.9,.04)
    wall(walls,'12',(edge,-13.25),(west12,-13.25),-10.65,-3.9,.04)
    wall(walls,'12',(west12,-13.25),(44,-13.25),-10.65,-3.7,.04)
    wall(walls,'12',(west12,-13.25),(west12,-.05),-10.65,-3.7,.04)
    deck(floor,'13',-shift('13')[0],16,west13,29.292,-3.87)
    return {'hs17-floor':floor,'hs17-wall':walls,'hs17-roof-613986275':roof}
