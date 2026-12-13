# SPDX-License-Identifier: GPL-3.0-only
"""J07 west portico, incremental on Wushan_25f. No file I/O or render setup."""
import bpy
from math import sin, cos, pi, tau
from mathutils import Vector
from random import Random
import json

D = bpy.data
TAG = '西廊26 · '
HALL = '校史馆 ∙ '
OLD = '五号楼 · 旧窗与筒瓦 / '
REAL = '五山实景 ∙ '
NOTE = '依华农校报西廊正面与侧面照片估色。烧成、风化、木纹和窗片倾角为推定。'


def rgba(rgb):
    return tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in bytes.fromhex(rgb)) + (1.,)


def paint(key, palette, scale, grain, rough=.72, metal=0., bump=.0012, coat=0.,
          weight=.48, stops=(.35, .498, .65)):
    """Anisotropic wear in metres and a second, independent granule layer."""
    m = D.materials.new(TAG + key)
    m.use_nodes = True
    m.roughness = rough
    m.metallic = metal
    colors = [rgba(s) for s in palette.split()]
    m.diffuse_color = colors[1]
    tree = m.node_tree
    link = tree.links.new

    def node(kind, x, y, title):
        a = tree.nodes.new('ShaderNode' + kind)
        a.location = (x, y)
        a.label = title
        return a

    bs = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    out = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    bs.location = (100, 260)
    out.location = (445, 260)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Coat Weight'].default_value = coat
    bs.inputs['Coat Roughness'].default_value = max(.06, rough * .6)
    uv = node('TexCoord', -1430, 170, '局部坐标 · 米').outputs['Object']
    stretch = node('VectorMath', -1210, 320, '顺纹方向与尺度')
    stretch.operation = 'MULTIPLY'
    stretch.inputs[1].default_value = scale
    link(uv, stretch.inputs[0])

    def noise(y, co, freq, name):
        a = node('TexNoise', -970, y, name)
        link(co, a.inputs[0])
        for k, v in [('Scale', freq), ('Detail', 3.4), ('Roughness', .63)]:
            a.inputs[k].default_value = v
        return a.outputs['Fac']

    flow = noise(385, stretch.outputs[0], 1., '表面走向')
    grit = noise(-65, uv, grain, '砂眼与失光')
    mix = node('MixRGB', -700, 255, '颗粒比例')
    mix.inputs[0].default_value = weight
    link(flow, mix.inputs[1])
    link(grit, mix.inputs[2])
    ramp = node('ValToRGB', -430, 360, key + ' · 旧色 / 底色 / 露底')
    e = ramp.color_ramp.elements
    for p, t, color in zip((e[0], e.new(stops[1]), e[-1]), stops, colors):
        p.position = t
        p.color = color
    link(mix.outputs[0], ramp.inputs[0])
    link(ramp.outputs[0], bs.inputs['Base Color'])
    rr = node('MapRange', -425, 45, '风化后粗糙度')
    for i, v in enumerate((.325, .665, max(.04, rough * .69), min(.99, rough * 1.31)), 1):
        rr.inputs[i].default_value = v
    link(mix.outputs[0], rr.inputs[0])
    link(rr.outputs[0], bs.inputs['Roughness'])
    relief = node('Bump', -190, -220, '颗粒起伏')
    relief.inputs['Distance'].default_value = bump
    relief.inputs['Strength'].default_value = .38
    link(grit, relief.inputs['Height'])
    link(relief.outputs[0], bs.inputs['Normal'])
    return m


class Layer:
    def __init__(self):
        self.v, self.f, self.ids, self.mats = [], [], [], {}

    def face(self, ids, mat):
        self.f.append(tuple(ids))
        self.ids.append(self.mats.setdefault(mat, len(self.mats)))

    def poly(self, points, mat):
        j = len(self.v)
        self.v.extend(points)
        self.face(range(j, len(self.v)), mat)

    def install(self, parent, name):
        mesh = D.meshes.new(TAG + name)
        mesh.from_pydata(self.v, [], self.f)
        for m in self.mats:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', self.ids)
        mesh.update()
        o = D.objects.new(mesh.name, mesh)
        parent.users_collection[0].objects.link(o)
        o.parent = parent
        o['依据'] = NOTE
        return len(self.f)


def reface(ob, old, mat, test=None):
    """Leave original slots in place, including slots used only in earlier versions."""
    me = ob.data
    src = me.materials.find(old)
    assert src >= 0, (ob.name, old)
    new = me.materials.find(mat.name)
    if new < 0:
        new = len(me.materials)
        me.materials.append(mat)
    n = 0
    for p in me.polygons:
        if p.material_index == src and (test is None or test(p)):
            p.material_index = new
            n += 1
    assert n, (ob.name, old)
    me.update()
    return n


def courses(wall):
    # Front face y=-1.466. The nearest window backing is at -1.475.
    front = next(f for f in wall.data.polygons if abs(f.center.y + 1.466) < .0002 and f.area > 530)
    y = front.center.y - .00085
    r = Random(260711)
    u = r.uniform
    b = Layer()
    mortar = paint('填缝石灰', '524842 827161 bba58d', (11, 11, 16), 180, .87)
    bases = ['8c482e', 'a55332', 'ae5934', '995335', 'ba6a40', 'a95d3b',
             '8d5641', 'a5502e', 'af6643', '733f30', 'b77a56', '915b46']
    clay = []
    for i, base in enumerate(bases):
        def variation(k):
            return ''.join('%02x' % min(255, int(c * k)) for c in bytes.fromhex(base))
        clay.append(paint('窑砖 %02d' % (i+1), f'{variation(.68)} {base} {variation(1.26)}',
                          (17, 22, 34), 143, .84, bump=.00175))
    # Separate shallow relief with individual chipped arrises. No edit to wall topology.
    edge = 9.88
    base = 1.229
    top = 8.815
    b.poly([(-edge,y,base), (edge,y,base), (edge,y,top), (-edge,y,top)], mortar)
    n = row = 0
    z = base
    while top-z > .024:
        h = min(top-z, u(.077, .084))
        if top-z-h < .03:
            h = top-z
        x = -edge
        shift = u(-.016, .016)
        while edge-x > .018:
            w = (.111 if row % 2 else .228) + shift if x == -edge else u(.214, .244)
            if r.random() < .084:
                w *= .51
            if x+w+.043 > edge:
                w = edge-x
            a, c = x + u(.002,.005), x+w-u(.002,.005)
            lo, hi = z+u(.002,.004), z+h-u(.002,.004)
            j = len(b.v)
            p = u(.0025,.0068)
            mat = r.choices(clay, [6,12,15,9,7,14,8,12,7,2,3,5])[0]
            corners = [(a,lo,1,1), (c,lo,-1,1), (c,hi,-1,-1), (a,hi,1,-1)]
            b.v.extend((X,y+.0003,Z) for X,Z,_,_ in corners)
            for X,Z,dx,dz in corners:
                chip = u(.003,.008) if r.random() < .048 else u(.0008,.0024)
                b.v.append((X+chip*dx, y-p, Z+chip*dz+u(-.0011,.0011)))
            for k in range(4):
                t = (k+1)%4
                b.face((j+k,j+t,j+4+t,j+4+k), mat)
            b.face(range(j+4,j+8), mat)
            n += 1
            x += w
        z += h
        row += 1
    b.install(wall, '清水砖与灰缝')
    return n


def transom(ob):
    r = Random(260703)
    gl = Layer()
    # Use the original backboard inside the new panes. Dark base, brighter top row.
    backing = paint('窗后灰褐', '2d2826 4b4039 655a4a', (7,7,1.3), 61, .84)
    reface(ob, REAL+'后堂', backing, lambda f: f.center.z > 5)
    glasses = []
    for i, (shade, rough) in enumerate([
        ('303331',.121), ('25282d',.095), ('38332f',.136), ('3e403e',.142),
        ('67574a',.174), ('4e493d',.156)]):
        m = paint('明窗 %02d'%(i+1), f'191e20 {shade} {shade}', (8,9,1.5), 94,
                  rough, bump=.00019, coat=.61, weight=.19)
        bs = next(a for a in m.node_tree.nodes if a.type == 'BSDF_PRINCIPLED')
        bs.inputs['Transmission Weight'].default_value = .28
        bs.inputs['IOR'].default_value = 1.51
        glasses.append(m)
    for i in range(8):
        for j in range(5):
            x, z = (i-4)*.326, 6.004+j*.286
            y = -1.581 + r.uniform(-.003,.003)
            dx, dz = r.uniform(-.006,.006), r.uniform(-.006,.006)
            mat = glasses[r.choice((4,4,5,3,5)) if j == 4 else r.choice((0,1,1,2,3))]
            gl.poly([(x,y,z), (x+.326,y+dx,z), (x+.326,y+dx+dz,z+.286),
                     (x,y+dz,z+.286)], mat)
    return gl.install(ob,'上亮窗 · 分片旧玻璃')


def ornament(ob):
    # R25's painterly contours are made of separate five-sided wire segments.
    # The centres are capped 12-sided cylinders, after 12/13 petals and two rings.
    me = ob.data
    f = me.polygons
    gold = me.materials.find(REAL+'暖金地')
    chalk = me.materials.find(REAL+'描粉')
    gilt = me.materials.find(REAL+'旧金')
    centres = [p.index for p in f if p.material_index == gold and p.loop_total == 12
               and p.normal.y > .9]
    assert len(centres) == 32, len(centres)
    r = Random(260704)
    b = Layer()
    washes = [paint('瓣底 · '+name, colors, (9,9,12), 116, .81)
              for name, colors in [('花青','504e54 797897 a8a6ac'), ('石绿','485248 747458 a6a279'),
                                   ('黛青','344149 556776 8d9c93'), ('淡金','79532c ad8751 ceaf7f')]]
    for k in centres:
        count = 13 if f[k].center.y < -6.12 else 12
        start = k - (count*12+48)*7
        dominant = r.choice((0,0,1,2))
        for j in range(count):
            ring = []
            for t in range(12):
                p = f[start+(j*12+t)*7]
                assert p.loop_total == 5 and p.material_index == chalk
                x,y,z = p.center
                ring.append((x,y+.002,z))
            # Order from porch25.lotus is counterclockwise in XZ (outward -Y).
            b.poly(ring, washes[r.choice((dominant,dominant,dominant,0,1,2,3))])
    b.install(ob,'彩梁 · 逐瓣填彩')

    assert not me.shape_keys
    ob.shape_key_add(name='Basis')
    key = ob.shape_key_add(name='压平描粉与金线 · 26')
    n = 0
    for p in f:
        if p.material_index not in (gilt, chalk) or p.loop_total != 5:
            continue
        # The reversed cap starts each 10-vertex prism.
        j = min(p.vertices)
        if p.vertices[0] != j+4:
            continue
        a, c = p.center, f[p.index+6].center
        if (me.vertices[j].co-a).length > .0185:
            continue
        # A slow change along the stroke plus small local differences in coverage.
        for first, center in ((j,a), (j+5,c)):
            x,y,z = center
            width = .773 + .139*sin(18*x+24*z) + .099*cos(63*x-13*z) + r.uniform(-.052,.052)
            for t in range(first, first+5):
                d = me.vertices[t].co-center
                key.data[t].co = center + Vector((width*d.x,.37*d.y,width*d.z))
        n += 1
    key.value = 1.
    for name, colors in [
        ('描粉','82674a d5be93 f6e7c7'), ('旧金','60411f b78439 ddb868'),
        ('绿心','595c45 8a8864 b9ac86'), ('退色花青','494458 797894 9f9ca7'),
        ('暖金地','6c3c29 ab693f cc995d')]:
        mat = paint(name, colors, (9,9,13), 94, .74, .13 if name=='旧金' else .016,
                    .0013, stops=(.392,.515,.65))
        reface(ob, REAL + name, mat)
    return len(b.f), n


def apply():
    port = D.objects[HALL+'石阶、廊柱与飞檐彩画']
    if TAG in port:
        return json.loads(port[TAG])
    wall = D.objects[HALL+'三层主楼、双翼和连座']
    old = D.objects[HALL+'铁艺窗与门楣']
    door = D.objects[OLD+'分片玻璃、帘与西门']
    glass = D.objects[HALL+'门窗 · 斗纹铁花与明窗']
    beam = D.objects[HALL+'藻饰 · 花心、旋纹与垂花']
    glyphs = [D.objects['五号楼 · 西廊手书 · '+s] for s in '华南农学院']
    assert all(o.data.users == 1 for o in (wall, port, old, door, glass, beam, *glyphs))
    stats = {}
    # Faded oxides. Avoid upright wooden grain on the cap beams sharing this slot.
    column = paint('粉柱 · 退朱', '762927 9d4642 cc8678', (24,24,2.6), 136,
                   .75, bump=.00155, weight=.62, stops=(.35,.52,.64))
    stats['柱面'] = reface(port, OLD+'廊柱', column, lambda p: p.center.z < 7)
    vertical = paint('门扇 · 桕木旧漆', '160f10 392621 795340', (104,74,3.4), 92,
                     .486, .02, .0016, .24, .34, (.34,.517,.65))
    rail = paint('横档 · 旧漆', '181515 45322c 806349', (3.3,74,88), 115,
                 .51, .025, .0015, .24, .41, (.35,.52,.655))
    stats['木门'] = reface(door, OLD+'木门', vertical)
    reface(old, REAL+'茶褐', vertical, lambda p: abs(p.center.x)<1.4 and -2<p.center.y<-1.7)
    reface(glass, REAL+'墨漆', rail, lambda p: p.center.z < 5)
    iron = paint('钢窗 · 锈痕', '191916 373334 846048', (22,22,12), 174, .49, .43)
    reface(glass, REAL+'墨漆', iron)
    reface(glass, REAL+'门筋', iron)
    text = paint('题字 · 剥釉', '1a100c 39251b bda880', (37,37,30), 156,
                 .52, .31, .0018, .08, .56, (.37,.535,.598))
    for o in glyphs:
        o.material_slots[0].link = 'OBJECT'
        o.material_slots[0].material = text
    plaque = paint('门楣 · 石粒', '95836d c7baa6 dfcfb6', (19,19,21), 216,
                   .84, bump=.00155, weight=.76)
    reface(old, HALL+'石英', plaque,
           lambda p: -1.91 < p.center.y < -1.68 and abs(p.center.x)<1.41 and 4.4<p.center.z<5.5)
    stats['上亮窗'] = transom(glass)
    stats['花瓣'], stats['收线段数'] = ornament(beam)
    stats['窑砖'] = courses(wall)
    stats['材质'] = sum(m.name.startswith(TAG) for m in D.materials)
    port[TAG] = json.dumps(stats, ensure_ascii=False)
    return stats
