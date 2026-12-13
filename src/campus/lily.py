# SPDX-License-Identifier: GPL-3.0-only
"""Non-destructive to animation and topology. Process each shared mesh once.
The flower, its filaments and any dew all follow the same local deformation.
"""
import bpy
import numpy as np
import zlib

TAG = 'ningyin_lotus_15'


def _read(values, name, width):
    v = np.empty((len(values), width), dtype=np.float32)
    values.foreach_get(name, v.ravel())
    return v


def _sat(x):
    return np.clip(x, 0., 1.)


def _leaves(xyz, col, veins, rng):
    x, y, z = xyz.T
    r = veins[:, 2]
    surface = r > .6
    if not surface.any():
        return
    angle = np.arctan2(y, x)
    phase, bend, edge = rng.uniform(-np.pi, np.pi, 3)
    # Use a spatial field even on the independently modelled veins and drops.
    radius = np.percentile(np.hypot(x[r > .96], y[r > .96]), 70)
    extent = _sat(np.hypot(x,y) / max(.03, radius))
    flat = np.max(z[surface]) < .065
    wave = (.047*np.sin(3*angle + phase) + .025*np.sin(7*angle + bend)
            + .010*np.sin(13*angle - 3*extent + phase))
    z += (radius * (.22 if flat else 1.) * extent**2 * wave
          * _sat((z - z[surface].min() + .05)/.05))
    # Weak chlorosis at the edge, with occasional dry, pinched sectors.
    age = rng.uniform(.12, .73)
    damage = np.maximum(0., np.cos(angle-edge))**20
    mottling = np.sin(61*x + 11*y + phase) * np.sin(27*y - 13*x)
    fade = _sat((r - .915 + .049*mottling + .12*damage)*8)
    pigment = (age * fade * (.52+.46*damage))[:,None]
    col[:,:3] += pigment * (np.array([.31,.23,.036]) - col[:,:3])
    dry = _sat((r-.96 + .017*np.sin(115*y+39*x))*31) * damage * age
    col[:,:3] += dry[:,None] * (np.array([.128,.054,.011]) - col[:,:3])


def _flowers(xyz, col, fibers, rng, bud):
    x, y, z = xyz.T
    stripe, t, seed = fibers.T
    t = _sat(t / 4.9)
    mask = seed > 0.
    if not mask.any():
        return
    angle = np.arctan2(y, x)
    phase, tilt = rng.uniform(-np.pi, np.pi, 2)
    radius = np.hypot(x,y)
    head = _sat((z - z[mask].min() + .03) / .03)
    sweep = _sat(radius / (.043 if bud else .12)) ** 1.6 * head
    z += sweep * (.0045*np.sin(4*angle+phase) + .0027*np.sin(8*angle + tilt)
                  + .0014*np.sin(17*angle - radius*44 + phase)) * (.22 if bud else 1.)
    # Each petal has a unique constant in the third component of its fiber map.
    # At the root and apex the width collapses. Taper crosswise offsets to zero.
    hue = np.sin(seed*1.817 + phase)
    across = np.minimum(1., abs(stripe)/51.)
    span = np.sin(t*np.pi)
    ripple = np.sin(15*t + .027*stripe + seed) + .36*np.sin(28*t - seed)
    fold = (.00048 if bud else .00145)*span*across**3*ripple
    # The droplets have no fiber coordinates. Interpolate the petal fold
    # underneath them so the small drops keep touching the curled surface.
    drops = np.flatnonzero((col[:,2] > .98) & ~mask)
    if len(drops):
        from mathutils.kdtree import KDTree
        tree = KDTree(int(np.count_nonzero(mask)))
        for i in np.flatnonzero(mask):
            tree.insert(xyz[i], int(i))
        tree.balance()
        for i in drops:
            displacement = total = 0.
            for _,j,d in tree.find_n(xyz[i],4):
                weight = 1./(d*d+1e-8)
                displacement += weight * fold[j]
                total += weight
            fold[i] = displacement / total
    z += fold
    # Pigment is darker along the vascular tracks, concentrated at the petal
    # tips. Avoid recolouring the brighter translucent specks of morning dew.
    band = np.sin(stripe*.54 + seed + 1.65*t) + .5*np.sin(stripe*1.12 + .5*seed)
    blush = _sat((t-.36)*1.28 + .27*across + .19*hue)
    pink = mask * _sat(.16+.13*hue + .52*blush + .12*band)
    col[:,0] *= 1 - .085*pink
    col[:,1] *= 1 - .59*pink
    col[:,2] *= 1 - .38*pink
    # Keep the edges of some mature, outer petals a little bruised.
    bruise = _sat((t-.72)*5)*_sat((across-.76)*5)*_sat((hue-.74)*4)
    col[:,:3] += .27*bruise[:,None] * (np.array([.32,.096,.029])-col[:,:3])


def _plant(mesh):
    if mesh.get(TAG) or '色素' not in mesh.attributes:
        return
    attr = mesh.attributes.get('盾叶脉序')
    leaf = attr is not None
    if not leaf:
        attr = mesh.attributes.get('纤维')
    if attr is None:
        return
    rng = np.random.default_rng(zlib.crc32(mesh.name.encode()))
    xyz = _read(mesh.vertices, 'co', 3)
    col = _read(mesh.attributes['色素'].data, 'color', 4)
    uv = _read(attr.data, 'vector', 3)
    if leaf:
        _leaves(xyz, col, uv, rng)
    else:
        _flowers(xyz, col, uv, rng, 'bud' in mesh.name)
    mesh.vertices.foreach_set('co', xyz.ravel())
    mesh.attributes['色素'].data.foreach_set('color', col.ravel())
    mesh.update()
    mesh[TAG] = True


def _shader(mat, part):
    if mat.get(TAG):
        return
    tree = mat.node_tree
    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    trans = next(n for n in tree.nodes if n.type == 'BSDF_TRANSLUCENT')
    base = bs.inputs['Base Color'].links[0].from_socket
    leaf = part == '荷叶'
    petal = part == '花被'
    x,y = bs.location
    for n in tree.nodes:
        if n.type in ('BSDF_PRINCIPLED','BSDF_TRANSLUCENT','MIX_SHADER','OUTPUT_MATERIAL'):
            n.location.x += 950

    def node(kind, dx, dy, label):
        n = tree.nodes.new('ShaderNode'+kind)
        n.location = (x+dx,y+dy)
        n.label = label
        return n

    link = tree.links.new
    random = node('ObjectInfo',0,580,'每株叶龄与色差').outputs['Random']
    tint = node('ValToRGB',224,580,'嫩叶 · 蓝绿 · 暮黄' if leaf else '花色深浅')
    ramp = tint.color_ramp
    colors = ([(0.,(.65,.79,1.11)),(.38,(.87,.93,1.23)),(.82,(1.28,1.04,.90)),(1.,(1.77,1.08,.63))]
              if leaf else [(0.,(.90,.68,.79)),(1.,(1.01,1.09,1.12))] if petal
              else [(0.,(.79,.61,.68)),(1.,(.98,.91,.89))])
    for i,(pos,color) in enumerate(colors):
        e = ramp.elements[i] if i < 2 else ramp.elements.new(pos)
        e.position = pos
        e.color = (*color,1.)
    link(random,tint.inputs[0])
    mix = node('MixRGB',528,150,'植株色素')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.
    link(base,mix.inputs[1])
    link(tint.outputs[0],mix.inputs[2])
    link(mix.outputs[0],bs.inputs['Base Color'])
    link(mix.outputs[0],trans.inputs['Color'])
    bs.inputs['IOR'].default_value = 1.407 if leaf else 1.377
    rough = node('MapRange',525,-167,'不均匀蜡质' if leaf else '组织表面散射')
    noise = next(n for n in tree.nodes if n.type=='TEX_NOISE' and 10<n.inputs['Scale'].default_value<100)
    link(noise.outputs[0],rough.inputs[0])
    for i,val in enumerate((.26,.73,.42 if leaf else .54,.75 if leaf else .79),1):
        rough.inputs[i].default_value = val
    link(rough.outputs[0],bs.inputs['Roughness'])
    link(bs.inputs['Normal'].links[0].from_socket, trans.inputs['Normal'])
    if petal:
        for n in tree.nodes:
            if n.label == '基生渐厚':
                n.inputs[3].default_value = .14
                n.inputs[4].default_value = .41
    mat[TAG] = True


def apply(native):
    # In the master file the summer pond is a seasonal sibling of native.
    groups = [c for c in bpy.data.collections if c.name.startswith('夏 · 莲塘')]
    if not groups and native:
        groups = [native]
    meshes = {o.data for g in groups for o in g.all_objects if o.type=='MESH'
              and o.data.name.startswith(('荷叶·','莲 · ','莲丛·'))}
    for m in meshes:
        _plant(m)
    for mat in {a for m in meshes for a in m.materials if a}:
        for part in ('花被','荷叶','花托'):
            if mat.name.startswith('宁荫 · '+part):
                _shader(mat, part)
    print('莲塘 · 更新原型',len(meshes),flush=True)
