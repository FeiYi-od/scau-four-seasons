# SPDX-License-Identifier: GPL-3.0-only
"""Refine the 197 stamens in place after flower27 and veil27."""
import bpy
import numpy as np
from flower27 import read, START, N

TAG = '宁荫 · 花药与荷梗27'
HEAD = START + 22 * N
STAMENS = HEAD + 55 * 110 + 23 * 63

def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)

def whorls(mesh):
    p = read(mesh.vertices)
    pigment = mesh.color_attributes['色素'].data
    colors = read(pigment, 'color', 4)
    original = p[:HEAD].copy()
    base = float(p[22*48:22*49, 2].mean())
    rng = np.random.default_rng(671391)
    u = lambda a, b: rng.uniform(a, b, (197, 1))
    # All lengths below are in mm. Keep the angular distribution of the old
    # whorls. Set the long axis of each pollen sac independently of the stem.
    st = p[STAMENS:].reshape(197, 13, 8, 3)
    old = st.mean(axis=2)
    angle = np.arctan2(old[:, 5, 1:2], old[:, 5, :1])
    outer = np.linspace(0, 1, len(st))[:, None]
    slender = u(.72, 1.14)
    length = 37.7 - outer*5.4 + 1.6*np.sin(5*angle) + u(-4.6, 4.5)
    radius = 16.8 + 6.4 * outer + u(-.75, .85)
    # Stagger emergence and allow adjacent groups to lean with each other.
    height = u(5.2, 9.8)
    base_r = u(6.1, 8.2)
    drift = u(-.11, .11)
    arch = u(-.6, .9)
    lean = u(-1.25, 2.2)
    swing = u(-1.85, 1.85)
    t = np.array([0, .18, .38, .59, .78, .925, .965, 1, 1.05,
                  1.10, 1.15, 1.2, 1.25])[None, :]
    s = np.clip((t-1)*4, 0, 1)
    t = np.minimum(t, 1)
    z = 9 + (length-height-9)*t + height*s
    r = base_r + (radius-base_r)*(.37*t+.63*t*t) + arch*np.sin(t*np.pi)
    r += lean*s + u(-.58, .58)*np.sin(s*np.pi)
    # The stamens form a loose sheath inside the five steepest petals.
    limit = 8.0 + .68 * (z-9)
    r = np.minimum(r, limit)
    a = angle + drift*(1-t) + (swing*s+u(-.76, .76)*np.sin(t*np.pi))/r
    center = np.stack((r*np.cos(a), r*np.sin(a), z), axis=-1)
    tangent = unit(np.gradient(center, axis=1))
    left = unit(np.cross(tangent, np.stack((np.cos(a),np.sin(a),0*a), axis=-1)))
    across = np.cross(left, tangent)
    # Finer basal thread, elongated pair of pollen sacs, pale blunt connective.
    theta = np.arange(8)[None,None,:]*np.pi/4 + u(0, np.pi)[:,:,None]
    broad = np.array([.31,.26,.205,.168,.15,.145,.178,.33,.49,.5,.32,.27,.044])
    thick = np.array([.31,.26,.205,.168,.15,.145,.158,.216,.255,.25,.205,.248,.044])
    scale = slender * (1 + u(-.16,.17)*s)
    tube = (np.cos(theta)[...,None]*(scale*broad)[...,None,None]*across[:,:,None,:]
          + np.sin(theta)[...,None]*(scale*thick)[...,None,None]*left[:,:,None,:])
    st[:] = (center[:,:,None,:]+tube)*.001 + (0,0,base)
    col = colors[STAMENS:].reshape(197,13,8,4)
    fresh = u(0,1)
    straw = np.array([.74,.50,.085]) + fresh*np.array([.041,.12,.092])
    pollen = np.array([.62,.252,.008]) + fresh*np.array([.194,.199,.028])
    col[:,:7,:,:3] = straw[:,None,None,:]
    col[:,7:11,:,:3] = pollen[:,None,None,:]
    col[:,11:,:,:3] = (.815,.675,.345)
    col[:,7:11,2::4,:3] *= .77
    col[:,:,:,:3] *= u(.77,1.03)[:,:,None,None]
    assert np.isfinite(p).all() and np.array_equal(p[:HEAD], original)
    mesh.vertices.foreach_set('co',p.ravel())
    pigment.foreach_set('color',colors.ravel())
    mesh.update()
    return dict(count=len(st), height_mm=[round(float(v),2) for v in (length.min(),length.max())])

def stalk(ob):
    # Remove the centreline bend from the texture coordinates, so narrow
    # axial ridges follow the curvature of the peduncle even as it moves.
    mesh = ob.data
    xyz = read(mesh.vertices)
    centre = xyz[:1078].reshape(49,22,3).mean(axis=1)
    uvw = xyz.copy()
    for i in range(2):
        uvw[:,i] -= np.interp(xyz[:,2], centre[:,2], centre[:,i])
    uvw[:,2] *= .20
    key = '荷梗纵纹27'
    mesh.attributes.new(name=key,type='FLOAT_VECTOR',domain='POINT').data.foreach_set('vector',uvw.ravel())
    mesh.update()
    slot = ob.material_slots[0]
    mat = slot.material
    if mat.users > 1:
        mat = mat.copy()
        slot.link = 'OBJECT'
        slot.material = mat
    tree = mat.node_tree
    link = tree.links.new
    diffuse = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    back = next(n for n in tree.nodes if n.type=='BSDF_TRANSLUCENT')
    def node(kind, x, y):
        n = tree.nodes.new('ShaderNode'+kind)
        n.location = diffuse.location.x+x, diffuse.location.y+y
        return n
    coords = node('Attribute', -1160, -1210)
    coords.attribute_name = key
    grain = node('TexNoise', -946, -1210)
    grain.inputs['Scale'].default_value = 409
    grain.inputs['Detail'].default_value = 2.1
    link(coords.outputs['Vector'], grain.inputs['Vector'])
    patina = node('ValToRGB', -712, -1150)
    ramp = patina.color_ramp
    ramp.elements[0].position = .334
    ramp.elements[0].color = (.47,.55,.41,1)
    ramp.elements[1].position = .665
    ramp.elements[1].color = (1.45,1.35,1.23,1)
    link(grain.outputs['Fac'], patina.inputs[0])
    color = node('MixRGB', -380, -1040)
    color.blend_type = 'MULTIPLY'
    color.inputs[0].default_value = .86
    link(diffuse.inputs['Base Color'].links[0].from_socket,color.inputs[1])
    link(patina.outputs[0],color.inputs[2])
    bump = node('Bump', -380, -1310)
    bump.inputs['Strength'].default_value = .48
    bump.inputs['Distance'].default_value = .00039
    link(patina.outputs[0],bump.inputs['Height'])
    link(diffuse.inputs['Normal'].links[0].from_socket,bump.inputs['Normal'])
    for n, socket in ((diffuse,'Base Color'),(back,'Color')):
        link(color.outputs[0],n.inputs[socket])
        link(bump.outputs[0],n.inputs['Normal'])
    return mat.name

def apply():
    blooms = [bpy.data.objects['莲 · 单株 · '+s] for s in ('open','bud')]
    if all(TAG in ob for ob in blooms):
        return {'skipped':True}
    assert all('叶脉厚度27' in ob.data.attributes for ob in blooms)
    result = whorls(blooms[0].data)
    result['stalks'] = [stalk(ob) for ob in blooms]
    for ob in blooms:
        ob[TAG] = True
    return result
