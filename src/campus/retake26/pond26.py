# SPDX-License-Identifier: GPL-3.0-only
"""Bend the same J12/J13 petiole from its water contact in Wushan_26a.
Use the existing quadrature wave field and the native summer GN modifier.
"""
import bpy
import numpy as np
from math import cos,sin
D=bpy.data
TAG='宁荫 · 近水弯柄26'

def _array(items,key):
    a=np.empty((len(items),3),'f')
    items.foreach_get(key,a.ravel())
    return a

def apply():
    o=D.objects['荷叶·True·06.011']
    lake=D.objects['湖上风 · ningyin · 夏荷']
    if o.get(TAG) and lake.get(TAG):
        return dict(applied=False,reason='already applied')
    assert not o.get(TAG) and not lake.get(TAG)
    assert 'bend26' in o.data.name and lake.modifiers.get('夏 · 荷梗扰动')
    source=o.data
    p=_array(source.vertices,'co')
    rings=p[:312].reshape(26,12,3)
    centers=rings.mean(axis=1).astype('d')
    axis=centers[14]
    assert abs(axis[2])<.001 and centers[13,2]<0<centers[15,2]
    c,s=cos(o.rotation_euler.z),sin(o.rotation_euler.z)
    world=np.array([[c,-s,0],[s,c,0],[0,0,1]])*np.array(o.scale)
    neutral=world@axis+np.array(o.location)
    def local(v):return np.linalg.solve(world,np.array(v))
    # A continuous, gently turning arch. Guide points are offsets in metres in
    # neutral wind. Keep the insertion and surface ring centred at the old contact.
    a=local((.118,-.042,.186))
    b=local((.211,-.229,.285))
    d=local((.248,-.222,.463))
    u=np.arange(12,dtype='d')[:,None]/11.
    curve=axis+3*(1-u)**2*u*a+3*(1-u)*u**2*b+u**3*d
    dest=centers.copy()
    dest[15:]=curve[1:]
    # Mirror first-ring XY offset under water for C1 continuity through the
    # subdivision stencil. Blend the underwater bow out above the rhizome.
    for j in range(1,8):
        v=(j-1)/7.
        w=(1-v)**2*(1+2*v)
        dest[14-j,:2]+=w*(axis[:2]-(curve[1,:2]-axis[:2])*j**.76-centers[14-j,:2])
    rings += (dest-centers)[:,None,:]
    p[312:] += dest[-1]-centers[-1]
    assert np.max(abs(rings[14].mean(axis=0)-axis))<1e-7
    # Existing XY channels are complex coefficients for cos/sin(17.91 t).
    # Add a weak out-going train with smooth finite support, plus the crossing
    # lake ripple. Near-water patch has roughly 16 mm sample spacing.
    w=lake.data
    assert '荷梗水位' in w.attributes
    xyz=_array(w.vertices,'co')
    xy=xyz[:,:2]-neutral[:2]
    r=np.linalg.norm(xy,axis=1)
    ids=np.flatnonzero(r<.49)
    assert len(ids)>150 and r.min()<.04
    x,y=xy[ids].T
    radius=r[ids]
    theta=np.arctan2(y,x)
    field=w.attributes['荷梗水位'].data
    wave=_array(field,'vector')
    taper=np.maximum(0,1-(radius/.49)**2)**3
    amplitude=.00234*taper*(.77+.23*np.cos(theta+2.3))
    phase=32.7*radius+.26*np.sin(2*theta)*np.minimum(1,radius/.07)+1.32
    crossing=.00091*taper*np.exp(1j*(27*x-18.3*y+.62))
    height=amplitude*np.exp(1j*phase)+crossing
    wave[ids,0]+=height.real
    wave[ids,1]+=height.imag
    assert np.isfinite(wave[ids]).all()
    m=source.copy()
    m.name='荷叶·True·06 · 近水弧26'
    m.vertices.foreach_set('co',p.ravel())
    m.update()
    # Only 夏 · 荷梗扰动 consumes this attribute; do not duplicate the lake,
    # its shape keys, or the other seasons' wind and bird animation.
    field.foreach_set('vector',wave.ravel())
    w.update()
    source.use_fake_user=True
    o.data=m
    o[TAG]=source.name
    lake[TAG]=True
    return dict(applied=True,stem=o.name,water_points=len(ids),contact_xyz=neutral.tolist(),
                peak_added_mm=round(float(np.max(abs(height)))*1000,4),radius_m=.49,
                changed_ring14_m=float(np.max(abs(rings[14].mean(axis=0)-axis))))
