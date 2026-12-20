# SPDX-License-Identifier: MIT
"""Fit the old south bank to the two extended basement stair passages."""
import gzip
import numpy as np

from retire import site, span, unpack, load, geometry
from contact import read_pages

# The old basement's retaining lip was at -10.285 m. The new bays
# finish at -13.292 m. Keep a setback beneath each flight and blend
# monotonically into the survey on both ends and the outer lawn.
def bank(xyz):
    x,y,h = np.moveaxis(site(xyz),-1,0)
    grade = -3.84 + .32*np.maximum(0,-13.8-y) + .27*np.maximum(0,x-79) + .19*np.maximum(0,37-x)
    zone = (y < -9.75)&(y > -17.0)&(x > 29)&(x < 90)&(h < -.9)
    # Keep the outer tree line on its measured grade, including ids
    # 480 and 4604 on the two high cells beside the eastern exit.
    return np.where(zone, (np.minimum(h,grade)-h)*np.clip((y+17.)/1.8,0,1), 0.)


def grid(atlas):
    h,b = unpack(gzip.decompress(load(atlas['contact'])))
    nx,nz = (h[k]//h['step']+1 for k in ('width','height'))
    u = np.frombuffer(b,'u1',2*nx*nz).reshape(2,nz,nx)
    heights = (u[0]+u[1].astype('u2')*256).cumsum(1).astype('i2')
    i,j = np.meshgrid(np.arange(nx),np.arange(nz))
    x,z = h['x']+i*h['step'],h['z']+j*h['step']
    fit = (x>-1080)&(x<-1013)&(z>-369)&(z<-355)
    before = heights[fit]
    xyz = np.c_[x[fit],.01*before,z[fit]]
    after = before+np.rint(bank(xyz)*100).astype('i2')
    edits = [[int(i),int(a),int(b)] for i,a,b in zip(np.flatnonzero(fit),before,after) if a!=b]
    return edits


def panels(atlas,cut,plan):
    # A clipped terrain cell has explicit triangles instead of a height
    # field. Reproduce its full support, including the outer retaining lip.
    for key,k,p in read_pages(atlas['contact']):
        if k not in ('land','retaining'):continue
        dy = bank(p)
        mask = (dy<-.005).any(1)
        if not mask.any():continue
        cut.append(dict(id=key,faces=len(p),drop=span(mask)))
        p[:,:,1] += dy
        plan['hs17-floor' if k=='land' else 'hs17-wall'].extend(p[mask])


def landscape(atlas,render):
    # Only edit the survey's turf and two lip materials. Positions are
    # absolute corners after unpacking. Never renumber a neighbouring face.
    lookup = {(r['page'],r['chunk']):r for r in render}
    head, body = unpack(geometry(atlas))
    pos = 0
    for level,_,_,_,x,_,z,X,_,Z,size,page in head['pages']:
        raw = body[pos:pos+size]
        pos += size
        if X < -1080 or x > -1013 or Z < -369 or z > -355:continue
        parts,mesh = unpack(gzip.decompress(raw))
        at = first = 0
        for chunk,(n,u,v,w,unit,texture) in enumerate(parts):
            offset = at
            at += (22 if texture<2 else 27)*n
            base = first
            first += n
            if texture:continue
            ink = np.frombuffer(mesh,'u1',4*n,offset+18*n).reshape(4,n).T
            turf = (ink==[153,183,97,4]).all(1)
            lip = (ink==[149,144,129,0]).all(1)|(ink==[174,170,153,0]).all(1)
            if not (turf|lip).any():continue
            q = np.frombuffer(mesh,'u1',18*n,offset).reshape(18,n).T.copy().view('<i2').reshape(-1,3,3)
            q[:,1:] += q[:,:1]
            xyz = q.astype(float)*unit+[u,v,w]
            delta = np.rint(bank(xyz)/unit).astype('i4')
            changed = (delta<0)&(turf|lip)[:,None]
            if not changed.any():continue
            row = lookup.get((page,chunk))
            if row is None:
                row = dict(page=page,chunk=chunk,fragment=base,faces=n,drop=[],lower=[])
                render.append(row)
            for i,count in row['drop']:
                assert not changed[i:i+count].any()
            for idx in np.flatnonzero(changed):
                src = int(q[:,:,1].flat[idx])
                dst = src+int(delta.flat[idx])
                assert -32768<=dst<=src
                row['lower'].append([int(idx),src,dst])
    return sum(len(r['lower']) for r in render)
