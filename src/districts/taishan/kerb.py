# SPDX-License-Identifier: GPL-3.0-only
"""R74.4 only. Lower the three individual stones facing the 7/8 parking entrance.
The asphalt, painted marks, gutter, grates and existing parking apron are read-only.
"""
import json
from collections import Counter
import numpy as np
import bpy

KERB = 'R74 · 路缘构造 · 路牙、边沟与排水箅'
RAMP = 'R78 · 泰山 7、8 栋 · 缘石降坡与过沟板'
KEY = 'R78_taishan_kerb'
BLOCKS = (32712, 32713, 32714)  # concrete, in north-to-south order
GUTTER = (68942, 68943, 68944)
EDGES = (163189, 49129, 163188, 49128)  # actual asphalt boundary, south to north


def _check(ok, reason):
    if not ok:
        raise ValueError('R78 / 7、8 栋车棚路缘 / '+reason)


def _at(line, y):
    _check(line[0, 1]-.00001 <= y <= line[-1, 1]+.00001, '外插会改变坡口范围')
    return np.array((np.interp(y, line[:, 1], line[:, 0]), y,
                     np.interp(y, line[:, 1], line[:, 2])))


def _block(mesh, index, material):
    """One R74.4 beam. Reject reordered data, detached materials or extra faces."""
    start = 8*index
    q = np.array([mesh.vertices[start+j].co[:] for j in range(8)])
    _check(np.max(abs(q[:4, :2]-q[4:, :2])) < 1e-5, '缘石角点已变')
    _check(887.58 < q[:, 0].min() and q[:, 0].max() < 887.98, '路缘 X 错位')
    _check(-526.31 < q[:, 1].min() and q[:, 1].max() < -519.51, '路缘 Y 错位')
    _check(np.allclose(q[4:, 2]-q[:4, 2], .13 if material == 0 else .01, atol=.0001),
           '缘石或边沟的构造厚度已变')
    for i in range(12):
        face = mesh.polygons[12*index+i]
        _check(face.material_index == material and
               all(start <= v < start+8 for v in face.vertices), '旧网格构件或材质不匹配')
    return q


def _panels(rows, center, parent):
    """Closed tread and cheek panels. Reuse the R74 concrete on the flared ends."""
    points, faces, mats = [], [], []

    def face(vertices, material):
        faces.append(tuple(vertices))
        mats.append(material)

    def strip(line, thick, mat):
        start = len(points)
        for a, b in line:
            points.extend((a, b, a-[0., 0., thick], b-[0., 0., thick]))
        face((start, start+2, start+3, start+1), mat)
        for i in range(start, len(points)-4, 4):
            for local in ((0, 1, 5), (0, 5, 4), (2, 6, 7), (2, 7, 3),
                          (0, 4, 6, 2), (1, 3, 7, 5)):
                face(tuple(i+j for j in local), mat)
        j = len(points)-4
        face((j, j+1, j+3, j+2), mat)

    # 16 mm overlay bridges the existing shallow channel and leaves it open underneath.
    strip([(r[0], r[1]) for r in center], .016, 0)
    strip([(r[2], r[3]) for r in rows], .112, 0)
    for a, b in ((rows[0], rows[1]), (rows[-2], rows[-1])):
        strip([(r[1], r[2]) for r in (a, b)], .128, 1)
    edges = Counter(tuple(sorted((a, b))) for f in faces for a, b in zip(f, f[1:]+f[:1]))
    _check(set(edges.values()) == {2}, '面板未封闭')
    verts = np.asarray(points)-parent
    return verts.tolist(), faces, mats


def apply():
    """Run after installation in a copy of R74.4. Return a JSON-compatible report."""
    data = bpy.data
    curb, road = data.objects[KERB], data.objects['校园车行道']
    if KEY in curb:
        _check(data.objects.get(RAMP) is not None, '降坡已登记但面板缺失')
        return json.loads(curb[KEY])
    _check(data.objects.get(RAMP) is None, '存在未登记的同名降坡')
    old = curb.data
    _check((len(old.vertices), len(old.polygons), len(road.data.vertices)) ==
           (810176, 1215264, 466056), '非原版 R74.4 路网')
    _check(curb.get('R74') == 'kerb' and road.get('R74') == 'drive'
           and not old.shape_keys, '旧路来源不符')
    for ob in (curb, road):
        _check(np.allclose(np.asarray(ob.matrix_world), np.eye(4), atol=.000001),
               '路网不在原始米制坐标系')
    edges = np.empty((len(old.edges), 2), dtype='i')
    old.edges.foreach_get('vertices', edges.ravel())
    anycut = ((edges >= BLOCKS[0]*8) & (edges < (BLOCKS[-1]+1)*8)).any(axis=1)
    section = edges[anycut]//8
    _check(len(section) == 54 and (section[:, 0] == section[:, 1]).all(), '旧石与外部相连')
    north, middle, south = [_block(old, i, 0) for i in BLOCKS]
    channels = [_block(old, i, 1) for i in GUTTER]
    drive = np.array([road.data.vertices[i].co[:] for i in EDGES])
    _check(np.all(np.diff(drive[:, 1]) > 0.) and
           np.max(abs(drive[:, 0]-887.65)) < .025, '沥青边线不匹配')
    base = [o for o in data.objects if o.get('site') == 'ts-park-78' and
            o.get('part') == '车棚坡口']
    _check(len(base) == 1 and base[0].parent is not None, '须先安装泰山车棚')
    apron = base[0]
    parent = np.array(apron.parent.location)
    front = np.array([p.co[:] for p in apron.data.vertices])
    front = front[(front[:, 0] < -26.) & (front[:, 2] > .4) & (abs(front[:, 1]) < 2.08)]
    apron_line = np.unique(front, axis=0)+parent
    apron_line = apron_line[np.argsort(apron_line[:, 1])]
    _check(apron_line.shape == (4, 3) and
           np.allclose(apron_line[:, 1]+523.20, [-2.052, -1.62, 1.62, 2.052], atol=.0001),
           '车棚坡口已变')
    sy, y0, y1, ny = apron_line[:, 1]
    former = np.array((north, middle, south))
    # Shorten each flank on its actual side edges. No stone, slot or grate shifts outside.
    for block, stop, end in ((south, sy, 0), (north, ny, 1)):
        for j in range(0, 8, 2):
            pair = sorted((j, j+1), key=lambda i: block[i, 1])
            target = pair[1-end]
            block[target] = _at(block[pair], stop)

    # The original central stone is reused as a sloping exposed strip. Fit its ends
    # to both measured surfaces. Do not intersect the slate lining at x<edge+.168.
    for y, side in ((y0, (5, 6)), (y1, (4, 7))):
        a, b = _at(drive, y), _at(apron_line, y)
        for i, offset in zip(side, (.173, .301)):
            middle[i] = a+(b-a)*(offset/(b[0]-a[0]))
            middle[i-4] = middle[i]-[0., 0., .13]
    middle, south, north = [a.astype('f').astype(float) for a in (middle, south, north)]
    rows = [[None, south[4], south[7], apron_line[0]]]
    # Subdivide at the two asphalt breakpoints. A 2-mm lap with a 0.45-mm front
    # lip closes float32 cracks against the independent R74 drive-edge wall.
    ys = [y0, *drive[1:-1, 1], y1]
    for y in ys:
        road_edge = _at(drive, y)+[-.002, 0., .00045]
        rows.append([road_edge, _at(middle[[5, 4]], y), _at(middle[[6, 7]], y),
                     _at(apron_line, y)])
    rows.append([None, north[5], north[6], apron_line[-1]])
    center = rows[1:-1]
    grades = [abs((a[2]-b[2])/(a[0]-b[0])) for row in center for a, b in zip(row, row[1:])]
    _check(max(grades) < .072, '路面高差已变')
    clearance = []
    for y in np.linspace(y0, y1, 161):
        gutter = next((stone for stone in channels if stone[5, 1] <= y <= stone[4, 1]), None)
        if gutter is not None:
            drain = _at(gutter[[5, 4]], y)
            sill = _at(middle[[5, 4]], y)
            clearance.append(sill[2]-.016-drain[2])
    _check(min(clearance) > .01, '过沟板与排水槽冲突')
    coords, faces, mats = _panels(rows, center, parent)
    changed = np.array((north, middle, south))
    mask = np.any(abs(changed-former) > .000001, axis=2)
    _check(int(mask.sum()) == 16, '修改超出指定三块缘石')
    # All preflight checks precede the change of mesh pointer. The untouched original
    # has a fake user and can be restored without reloading another campus file.
    floor = data.meshes.new(RAMP)
    floor.from_pydata(coords, [], faces)
    floor.materials.append(apron.data.materials[0])
    floor.materials.append(old.materials[0])
    floor.polygons.foreach_set('material_index', np.array(mats, dtype='i'))
    floor.update()
    _check(not floor.validate(verbose=False), '过渡面检查失败')
    patch = data.objects.new(RAMP, floor)
    patch.parent = apron.parent
    patch['part'] = '车棚过沟板与降坡收边'
    patch['site'] = 'ts-park-78'
    patch['swatch'] = apron['swatch']
    patch['R78_source'] = 'BV18EcFzPEE3 06:02.5 · 板厚及降坡宽度按原路网拟合'
    updated = old.copy()
    updated.name = 'R78 · 路牙 · 泰山 7、8 栋降坡'
    for i, j in zip(*np.where(mask)):
        updated.vertices[int(BLOCKS[i]*8+j)].co = changed[i, j]
    updated.update()
    report = dict(original=old.name, mesh=updated.name, overlay=patch.name,
                  sourceBlocks=list(BLOCKS), untouchedChannels=list(GUTTER),
                  movedStoneVertices=int(mask.sum()), widthM=round(float(y1-y0), 5),
                  southY=float(y0), northY=float(y1), maxCrossGrade=round(float(max(grades)), 6),
                  asphaltLipM=.00045, apronLipM=0., minGutterClearanceM=round(float(min(clearance)), 6),
                  overlayTriangles=sum(len(f)-2 for f in faces))
    old.use_fake_user = True
    curb['R78_original_mesh'] = old.name
    curb.data = updated
    apron.users_collection[0].objects.link(patch)
    curb[KEY] = json.dumps(report, ensure_ascii=False)
    return report
