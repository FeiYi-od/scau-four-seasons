# SPDX-License-Identifier: MIT
"""Independent regression for South District Huarui Pavilion (华瑞亭, OSM way/693383712)."""
from argparse import ArgumentParser
from collections import Counter
from math import cos, sin
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from south import huarui as model
from south.test_model import Inspector


def to_local(p):
    """Transform world point (relative to PAD_Z) back into Huarui local frame."""
    dx = p[0] - model.ANCHOR[0]
    dy = p[1] - model.ANCHOR[1]
    c, s = cos(model.YAW), sin(model.YAW)
    return dx * c + dy * s, -dx * s + dy * c, p[2]


def checked():
    m = Inspector()
    m.district = 'south'
    model.build(m)
    assert len(m.sites) == 1
    assert not m.duplicates, m.duplicates

    site = m.sites[model.SITE]
    status = json.loads((HERE / 'huarui.json').read_text(encoding='utf-8'))['sites'][0]
    assert site['name'] == status['name']
    assert site['xy'] == tuple(status['xy'])
    assert status['ids'] == [site['pad']] == [model.ID]
    assert status['replaceIds'] == [model.ID]

    tris = sum(sum(len(fc) - 2 for fc in p['faces']) for p in site['parts'])
    assert tris == status['triangles'], (tris, status['triangles'])

    solids = m.solids[model.SITE]
    counts = Counter(g for g, _ in solids)

    # Structural & ornamental element counts verified against scau.edu.cn photo
    assert counts['柱础 · 白麻石鼓墩'] == 8, counts['柱础 · 白麻石鼓墩']
    assert counts['亭柱 · 仿红砂岩圆柱'] == 8, counts['亭柱 · 仿红砂岩圆柱']
    assert counts['美人靠 · 坐凳石板'] == 6, counts['美人靠 · 坐凳石板']
    assert counts['美人靠 · 石凳腿'] == 12, counts['美人靠 · 石凳腿']
    assert counts['美人靠 · 弯背栏条'] == 54, counts['美人靠 · 弯背栏条']
    assert counts['北入口 · 石阶踏步'] == 5, counts['北入口 · 石阶踏步']
    assert counts['南入口 · 石阶踏步'] == 7, counts['南入口 · 石阶踏步']
    assert counts['下檐 · 曲面琉璃筒瓦'] == 104, counts['下檐 · 曲面琉璃筒瓦']
    assert counts['下檐 · 绿釉瓦当'] == 104, counts['下檐 · 绿釉瓦当']
    assert counts['下檐 · 绿釉滴水'] == 96, counts['下檐 · 绿釉滴水']
    assert counts['下檐 · 绿釉垂脊与翘角'] == 8, counts['下檐 · 绿釉垂脊与翘角']
    assert counts['鼓座 · 花窗圆环'] == 24, counts['鼓座 · 花窗圆环']
    assert counts['上檐 · 放射琉璃筒瓦'] == 48, counts['上檐 · 放射琉璃筒瓦']
    assert counts['上檐 · 绿釉瓦当'] == 48, counts['上檐 · 绿釉瓦当']
    assert counts['上檐 · 绿釉滴水'] == 48, counts['上檐 · 绿釉滴水']
    assert counts['上檐 · 绿釉葫芦宝顶'] == 1, counts['上檐 · 绿釉葫芦宝顶']
    for ch in ('華', '瑞', '亭'):
        assert counts['匾额 · 金字' + ch] == 1, ch
    for ch in ('奮', '進', '華', '農'):
        assert counts['景石 · 金字' + ch] == 1, ch

    # Verify right-to-left plaque order (華 on +X west/right, 瑞 centered, 亭 on -X east/left)
    plaque_x = {}
    for g, pts in solids:
        if g.startswith('匾额 · 金字'):
            xs = [to_local(p)[0] for p in pts]
            plaque_x[g[-1]] = sum(xs) / len(xs)
    assert plaque_x['亭'] < plaque_x['瑞'] < plaque_x['華'], plaque_x

    # Verify vertical top-to-bottom boulder calligraphy order (奮 -> 進 -> 華 -> 農)
    boulder_z = {}
    for g, pts in solids:
        if g.startswith('景石 · 金字'):
            zs = [p[2] for p in pts]
            boulder_z[g[-1]] = sum(zs) / len(zs)
    assert boulder_z['奮'] > boulder_z['進'] > boulder_z['華'] > boulder_z['農'] > 0.65, boulder_z

    # Verify every lower & upper Dishui drip-tile hangs downward (tip strictly lower than top edge)
    for g, pts in solids:
        if g in ('下檐 · 绿釉滴水', '上檐 · 绿釉滴水'):
            # Verts (0,1) and (3,4) form the top horizontal lip; verts (2,5) form the lower hanging tip
            top_z = (pts[0][2] + pts[1][2] + pts[3][2] + pts[4][2]) * 0.25
            tip_z = (pts[2][2] + pts[5][2]) * 0.5
            assert tip_z < top_z - 0.04, (g, top_z, tip_z)

    # Verify clear N-S walkthrough passage (width >= 1.70 m, headroom >= 2.30 m above deck)
    for g, pts in solids:
        lpts = [to_local(p) for p in pts]
        xs = [p[0] for p in lpts]
        ys = [p[1] for p in lpts]
        zs = [p[2] for p in lpts]
        if max(zs) > model.DECK_Z + 0.05 and min(zs) < model.DECK_Z + 2.30:
            if min(ys) < 3.60 and max(ys) > -3.60:
                assert max(xs) < -0.85 or min(xs) > 0.85, (g, min(xs), max(xs), min(zs), max(zs))

    print('huarui', len(solids), 'closed solids', m.report())
    return m, status


def context_check(context_path, m):
    """Verify terrain grounding & road/footpath clearance against extracted R78 local patch."""
    data = json.loads(Path(context_path).read_text(encoding='utf-8'))
    terrain_tris = []
    road_pts = {}
    for item in data:
        if '地貌' in item['name']:
            v = item['verts']
            for fc in item['faces']:
                for j in range(1, len(fc) - 1):
                    terrain_tris.append((v[fc[0]], v[fc[j]], v[fc[j + 1]]))
        elif any(k in item['name'] for k in ('鄱阳路', '人行道', '立缘')):
            road_pts[item['name']] = item['verts']

    def terrain_z(wx, wy):
        zs = []
        for a, b, c in terrain_tris:
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12:
                continue
            u = ((b[1] - c[1]) * (wx - c[0]) + (c[0] - b[0]) * (wy - c[1])) / d
            v = ((c[1] - a[1]) * (wx - c[0]) + (a[0] - c[0]) * (wy - c[1])) / d
            w = 1.0 - u - v
            if u >= -1e-6 and v >= -1e-6 and w >= -1e-6:
                zs.append(u * a[2] + v * b[2] + w * c[2])
        return max(zs)

    # 1. Plinth base buried below terrain, deck proud above terrain
    solids = m.solids[model.SITE]
    plinth = [pts for g, pts in solids if g == '台基 · 埋地基座'][0]
    for p in plinth[:8]:
        gz = terrain_z(p[0], p[1]) - model.PAD_Z
        assert p[2] < gz - 0.30, ('plinth exposed base', p, gz)
    for p in plinth[8:]:
        gz = terrain_z(p[0], p[1]) - model.PAD_Z
        assert p[2] > gz + 0.55, ('plinth buried top', p, gz)

    # 2. Bottom boulder glyph cleanly proud above local lawn slope
    for g, pts in solids:
        if g == '景石 · 金字農':
            cx = sum(p[0] for p in pts) / len(pts)
            cy = sum(p[1] for p in pts) / len(pts)
            min_z = min(p[2] for p in pts)
            gz = terrain_z(cx, cy) - model.PAD_Z
            assert min_z > gz + 0.35, ('boulder bottom glyph too close to ground', min_z, gz)

    # 3. Minimum 2D clearance from all low-level pavilion/boulder geometry to roads & footpath
    # Deduplicate low XY points on 1 cm grid and pre-filter road vertices within 25 m for fast stdlib execution
    low_xy = list({(round(p[0], 2), round(p[1], 2)) for _, pts in solids for p in pts if p[2] < 3.0})
    cx, cy = model.ANCHOR
    for rname, rverts in road_pts.items():
        near = list({(round(bx, 2), round(by, 2)) for bx, by, _ in rverts
                     if abs(bx - cx) < 25.0 and abs(by - cy) < 25.0})
        if not near:
            continue
        min_d = min((ax - bx) ** 2 + (ay - by) ** 2 for ax, ay in low_xy for bx, by in near) ** 0.5
        print('clearance', rname, round(min_d, 3), 'm')
        assert min_d > 1.5, (rname, min_d)


def test_model():
    checked()


if __name__ == '__main__':
    ap = ArgumentParser(description=__doc__)
    ap.add_argument('--context', type=Path, help='review/huarui_context_meshes.json')
    args = ap.parse_args()
    inspected, _ = checked()
    if args.context:
        context_check(args.context, inspected)
