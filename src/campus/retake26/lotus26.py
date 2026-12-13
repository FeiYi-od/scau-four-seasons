# SPDX-License-Identifier: GPL-3.0-only
"""Local Nelumbo correction over Wushan_25f. No scene, camera or lake writes."""
from math import cos, sin, hypot
import bpy
import numpy as np

D = bpy.data
TAG = '宁荫 · 莲叶26'
STEM = 312  # aquatic._stalk, 26 rings with 12 samples each
BEND = (.190, -.191, -.089)  # world metres, neutral wind position
HERO = (-460.9505653, 219.6565500)
PADS = {'宁荫 · 嫩浮叶25 · 03': .915, '宁荫 · 嫩浮叶25 · 10': .965,
        '宁荫 · 嫩浮叶25 · 17': .974}


def _co(mesh):
    a = np.empty((len(mesh.vertices), 3), 'f')
    mesh.vertices.foreach_get('co', a.ravel())
    return a


def _local(o, vec):
    # Ignore animated delta_rotation_euler, so the wind still moves the whole plant.
    a = o.rotation_euler.z
    x, y, z = vec
    return np.array((x*cos(a)+y*sin(a), y*cos(a)-x*sin(a), z)) / tuple(o.scale)


def _shade(source, flower):
    """Direct solar visibility through one thin sheet for Cycles next-event sampling.
    No emission. Camera, reflection and indirect paths retain the two-sided leaf BSDF.
    """
    m = source.copy()
    m.name = source.name + ' · 薄片26'
    m[TAG] = source.name
    net = m.node_tree
    labels = {n.label:n for n in net.nodes if n.label}
    mix = next(n for n in net.nodes if n.type == 'MIX_SHADER')
    assert mix.inputs[2].links[0].from_node.type == 'BSDF_TRANSLUCENT'
    out = next(n for n in net.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    surface = out.inputs['Surface'].links[0].from_socket
    if flower:
        width = labels['基生渐厚']
        width.inputs[3].default_value, width.inputs[4].default_value = .165, .545
        labels['薄缘透射'].color_ramp.elements[0].color = (.875, .688, .735, 1)
        labels['光穿花被'].inputs[0].default_value = .64
        lo, hi, tint = .088, .238, (1., .728, .75, 1.)
    else:
        width = labels['脉序与透射']
        width.inputs[3].default_value, width.inputs[4].default_value = .312, .164
        lo, hi, tint = .034, .103, (.53, .79, .29, 1.)
    start = out.location.copy()
    out.location.x += 1000
    def node(t, x, y, label):
        n = net.nodes.new('ShaderNode'+t)
        n.location = (start.x+x, start.y+y)
        n.label = label
        return n
    link = net.links.new
    # Heavy veins and the thicker basal part of a petal pass less direct light.
    strength = node('MapRange', 0, -300, '直射透光率')
    strength.clamp = True
    lower, upper = sorted(width.inputs[i].default_value for i in (3,4))
    for i, v in enumerate([lower, upper, lo, hi], 1):
        strength.inputs[i].default_value = v
    link(width.outputs[0], strength.inputs[0])
    light = node('LightPath', 0, -660, '直达光')
    weight = node('Math', 285, -240, '薄层遮光')
    weight.operation = 'MULTIPLY'
    link(strength.outputs[0], weight.inputs[0])
    link(light.outputs['Is Shadow Ray'], weight.inputs[1])
    tintnode = node('BsdfTransparent', 484, -370, '薄层滤色')
    tintnode.inputs[0].default_value = tint
    result = node('MixShader', 715, 0, '薄组织的投影')
    link(weight.outputs[0], result.inputs[0])
    link(surface, result.inputs[1])
    link(tintnode.outputs[0], result.inputs[2])
    link(result.outputs[0], out.inputs['Surface'])
    return m


def _reshape(o, mode, leaf_shader):
    src = o.data
    assert src.attributes.get('盾叶脉序') and not src.shape_keys, src.name
    p = _co(src)
    initial = p[:STEM].copy()
    stem = p[:STEM].reshape(26, 12, 3)
    axis = stem.mean(axis=1)
    assert np.all(np.diff(axis[:,2]) > 0) and axis[0,2] < -.62
    origin = axis[-1]
    floating = origin[2] < .03
    sheet = p[STEM:]
    x, y, z = (sheet-origin).T
    r = np.hypot(x, y)
    radius = np.quantile(r, .982)
    rho = np.minimum(r/radius, 1.1)
    phi = np.arctan2(y, x)
    seed = int(src.name.split('·')[2].split('.')[0])
    angle = seed*2.39996
    # All free veins and dew share a continuous displacement field with the lamina.
    # Blend the steep angular waves with an off-centre shallow cup, keeping the midrib.
    ratio = 1.
    if floating:
        ratio = PADS[o.name]
        assert .008 < origin[2] < .016
        height = origin[2] + z*.81 + rho**2 * (.0013*np.sin(3*phi+angle)
                    + .0011*np.sin(5*phi-angle) + .0017)
        # Turn the low fringe up gradually instead of clipping it to a flat plane.
        sheet[:,2] = .0024 + .0018*np.logaddexp(0., (height-.0024)/.0018)
    else:
        assert origin[2] > .1
        if mode == 'bend':
            ratio = .805
        fold = .39 if mode == 'bend' else .57
        sweep = (.21+.09*sin(angle))*x + .073*y*cos(angle)
        dish = radius * (.16*rho**1.72 + rho**2 * (.061*np.sin(2*phi+angle)
                   + .023*np.cos(4*phi-angle-.49*rho)))
        sheet[:,2] = origin[2] + ratio * (fold*z+(1-fold)*(sweep+dish))
    # Irregular recurved lip. Keep the painted notches and retain the same boundaries.
    edge = np.clip((rho-.67)/.36, 0, 1)
    edge = edge*edge*(3-2*edge)
    sheet[:,2] += (.00074 if floating else .00166)*edge*np.sin(8*phi+angle+1.5*rho)
    skirt = 1. + edge*(.0051*np.sin(7*phi+angle)+.0037*np.cos(11*phi-angle))
    sheet[:,:2] = origin[:2]+(sheet[:,:2]-origin[:2])*(ratio*skirt[:,None])
    if mode == 'bend':
        # Hold all submerged rings and two *complete* dry rings above the intersection.
        # This also fixes the Catmull-Clark stencil which crosses the water line.
        start = np.flatnonzero(axis[:,2] > .005)[1]
        u = np.clip((axis[:,2]-axis[start,2])/(origin[2]-axis[start,2]),0,1)
        delta = _local(o, BEND)
        # Ease into the bend, then turn the lamina back up towards the light.
        curve = u*u*(3-2*u)
        bow = _local(o, (-.026, -.043, .003))
        translation = curve[:,None]*delta + (np.sin(np.pi*u)**2)[:,None]*bow
        stem[start+1:] += translation[start+1:, None, :]
        sheet += delta
        locked = int(start+1)*12
    else:
        locked = STEM
    assert np.array_equal(p[:locked], initial[:locked])
    assert np.isfinite(p).all()
    dst = src.copy()
    dst.name = src.name+' · '+mode+'26'
    dst[TAG] = src.name
    dst.vertices.foreach_set('co', p.ravel())
    if mode != 'bank':
        slot = next(i for i,m in enumerate(dst.materials) if m.name == '宁荫 · 荷叶')
        dst.materials[slot] = leaf_shader
    dst.update()
    err = float(np.max(np.abs(_co(dst)[:locked]-initial[:locked])))
    assert err == 0.
    return dst, locked, err


def _region(o):
    if o.type != 'MESH' or not o.data.name.startswith('荷叶·'):
        return None
    x, y = o.location.xy
    if hypot(x-HERO[0], y-HERO[1]) < .003:
        assert o.data.name.startswith('荷叶·True·06')
        return 'bend'
    if o.name in PADS:
        return 'pad'
    if hypot(x+461.1364, y-219.1163) < .003:
        return 'close'
    # Far bank reflected behind the swans. Share one correction per original prototype.
    if -464.4 < x < -456.65 and 223.10 < y < 225.05:
        n = int(o.data.name.split('·')[2].split('.')[0])
        if n%7 not in (0,3):
            return 'bank'
    return None


def apply():
    """Apply once to the already assembled Wushan_25f.blend or the pond collection."""
    pond = D.collections['夏 · 莲塘']
    targets = [(o,mode) for o in pond.objects if (mode := _region(o))]
    blooms = [o for o in pond.objects if o.name in ('莲 · 单株 · open','莲 · 单株 · bud')]
    assert len(blooms) == 2 and sum(mode=='bend' for o,mode in targets) == 1
    assert PADS.keys() <= {o.name for o,mode in targets}
    if all(o.get(TAG) for o,mode in targets) and all(o.get(TAG) for o in blooms):
        return {'applied':False,'reason':'already applied','objects':len(targets)+len(blooms)}
    assert not any(o.get(TAG) for o in blooms + [t[0] for t in targets]), 'Incomplete prior correction'
    leaf = _shade(D.materials['宁荫 · 荷叶'], False)
    petal = _shade(D.materials['宁荫 · 花被 · 微距25'], True)
    cache = {}
    stages = []
    counts = {}
    details = {}
    for o, mode in targets:
        key = (o.data, mode)
        if key not in cache:
            cache[key] = _reshape(o, mode, leaf)
        mesh, locked, err = cache[key]
        counts[mode] = counts.get(mode,0)+1
        stages.append((o,mesh))
        if mode != 'bank':
            details[o.name] = {'stem_vertices_locked':locked,'offset_m':err,
                               'prototype':o.data.name,'mesh':mesh.name}
    # Keep the original 25f meshes and material slots untouched, including the stamens.
    for o in blooms:
        i = next(i for i,m in enumerate(o.data.materials) if m.name == petal[TAG])
        mesh = o.data.copy()
        mesh.name = o.data.name+' · 薄片26'
        mesh[TAG] = o.data.name
        mesh.materials[i] = petal
        stages.append((o,mesh))
    for o,mesh in stages:
        o[TAG] = o.data.name
        if o.data.users == 1:
            o.data.use_fake_user = True
        o.data = mesh
    return {'applied':True,'leaves':counts,'flower_meshes':len(blooms),
            'leaf_prototypes':len(cache),'apex_rest_delta_m':list(BEND),
            'waterline_max_abs_delta_m':max(v[2] for v in cache.values()),
            'materials':[petal.name,leaf.name],'near':details}
