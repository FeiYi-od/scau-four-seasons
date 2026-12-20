# SPDX-License-Identifier: MIT
"""Local mineral finishes for the public floors, stair and street connection."""
from io import BytesIO

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

# Each square texel has a known physical width. The hall's two-by-two
# pattern covers 2 m. The court repeats four 800 x 600 mm flags each way.
PANELS = {'slab':(768,768,384), 'flags':(768,576,240), 'step':(384,384,320)}


def texture(key):
    width, height, density = PANELS[key]
    rng = np.random.default_rng(1147537340+width+height)
    v,u = (np.indices((height,width),dtype='f4')+.5)/density

    def field(sigma):
        a = rng.standard_normal(v.shape,dtype='f4')
        if sigma:
            a = gaussian_filter(a,sigma,mode='wrap')
        return (a-a.mean())/a.std()

    fine, grit, cloud = field(0), field(.89), field(8)
    if key=='slab':
        # Pale marble in the reading room, darker stone in the gallery.
        # Both retain the author's linear tint and one-metre laying grid.
        phase = np.pi*(u+2*v)+.65*field(36)+.14*field(7)+.036*grit
        vein = np.exp(-np.square(np.sin(phase)/.12))
        value = 240 + 2.1*fine + 1.6*grit + 2*cloud + 3*field(43) - 12*vein
    else:
        # Fine aggregate on the treads. Avoid large, repeating dark
        # patches across several consecutive risers.
        value = 216 + 8.1*fine + 6.7*grit + 3.5*cloud - 14*(grit< -1.4)
    if key!='step':
        a,b = (1,1) if key=='slab' else (.8,.6)
        i,j = (u/a).astype(int),(v/b).astype(int)
        value += rng.uniform(-4,4,(j.max()+1,i.max()+1))[j,i]
        edge = np.minimum(np.abs((u/a+.5)%1-.5)*a,np.abs((v/b+.5)%1-.5)*b)
        # Pixel coverage of the narrow joint plus the shallow dressed edge.
        half = .002 if key=='slab' else .0015
        value -= 66*np.clip((half-edge)*density+.5,0,1)+14*np.exp(-edge/.006)
    stream = BytesIO()
    Image.fromarray(np.clip(value,0,255).astype('u1')).save(stream,'JPEG',quality=87,optimize=True)
    return stream.getvalue()


def coordinates(key, p, n):
    """Planar top and true vertical risers, with lengths in metres."""
    x,y,z = p.T
    axis = np.argmax(np.abs(n),axis=1)
    u = np.where(axis==0,y,x)
    v = np.where(axis==2,-y,-z)
    if key=='flags':
        v -= 30.29  # first row of the original crossing, site_model.py
    if key=='step':
        # Independent strips, shifted per level without shearing the stone.
        u = u + np.where(abs(n[:,2])>.9999,z*.37,0)
    w,h,density = PANELS[key]
    return np.column_stack((u*density/w,v*density/h))


def dressed(index, mid, xyz, normals, ramp):
    """Keep the signed input's tile boxes and face order. The tiny joints
    are filtered by the GPU's mip chain instead of exposing dark holes
    between moving subpixel edges. Original riser and nosing sizes stay put.
    """
    if (index,mid) in ((13,34),(16,46)):
        top = np.isclose(xyz[:,2],.615 if index==13 else 6.12,atol=.00001)
        joint = np.rint(xyz[top,:2])
        if not np.allclose(abs(joint-xyz[top,:2]),.002,atol=.000002):
            raise ValueError('Changed interior paving')
        # Rotate each cut independently. Since the source has one vertex
        # per hard edge, the top corners can share positions and still
        # sample a different piece of stone without crossing the joint.
        cell = np.floor(xyz[top,:2]).astype(int)
        turns = np.random.default_rng(index).integers(0,8,(32,30))[cell[:,1]+22,cell[:,0]+15]
        delta = joint-cell-.5
        delta[turns>=4] = delta[turns>=4,::-1]
        delta[(turns&1)!=0,0] *= -1
        delta[(turns&2)!=0,1] *= -1
        xyz[top,:2] = joint
        uv = coordinates('slab',xyz,normals)
        uv[top] = np.where(normals[top,2:]>.9,(cell+.5+delta)*[.5,-.5],uv[top])
        return 'slab',uv
    if index==21:
        # The large foundation blocks share the material but lie north of
        # the external paving. Only close the 3 mm joints on the cut flags.
        top = (xyz[:,1]<-30)&(normals[:,2]>.9)
        u,v = xyz[top,:2].T
        a = np.rint(u/.8)*.8
        b = np.rint((v+30.29)/.6)*.6-30.29
        if np.max(np.abs(a-u))>.00151 or np.max(np.abs(b-v))>.009:
            raise ValueError('Changed flag size')
        # Refit the normals too. The original street sloped in the
        # opposite direction on the row next to the crossing.
        rise = (ramp(-39.29)-ramp(-32.69))/6.6
        pitch = np.where(normals[top,1]<-.1,(ramp(-32.69)+.021-.142)/.6,
                         np.where(v< -32.69,rise,0.))
        normals[top,1] = pitch/np.hypot(1,pitch)
        normals[top,2] = 1/np.hypot(1,pitch)
        xyz[top,0],xyz[top,1] = a,b
        xyz[top,2] = np.where(b>=-32.09,.142,ramp(b)+.021)
        return 'flags',coordinates('flags',xyz,normals)
    if index in (22,24) and mid in (42,43,54):
        return 'step',coordinates('step',xyz,normals)
