# SPDX-License-Identifier: MIT
"""Independent regression for South District Ru Pavilion (儒亭, OSM way/693481410)."""
from argparse import ArgumentParser
from collections import Counter
from math import cos, hypot, sin
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from south import ruting as model
from south.test_model import Inspector


def to_local(p):
    """Transform world point (relative to PAD_Z) back into Ru Pavilion local frame."""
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
    status = json.loads((HERE / 'ruting.json').read_text(encoding='utf-8'))['sites'][0]
    assert site['name'] == status['name']
    assert site['xy'] == tuple(status['xy'])
    assert status['ids'] == [site['pad']] == [model.ID]
    assert status['replaceIds'] == [model.ID]

    tris = sum(sum(len(fc) - 2 for fc in p['faces']) for p in site['parts'])
    assert tris == status['triangles'], (tris, status['triangles'])

    solids = m.solids[model.SITE]
    counts = Counter(g for g, _ in solids)

    # Structural & ornamental counts verified against scau.edu.cn, hnxb closeup, and 2024 photos
    assert counts['柱础 · 白麻石圆鼓墩'] == 8, counts['柱础 · 白麻石圆鼓墩']
    assert counts['亭柱 · 暗枣红圆柱'] == 8, counts['亭柱 · 暗枣红圆柱']
    assert counts['美人靠 · 坐凳石板'] == 7, counts['美人靠 · 坐凳石板']
    assert counts['美人靠 · 石凳腿'] == 14, counts['美人靠 · 石凳腿']
    assert counts['美人靠 · 弯背栏条'] == 77, counts['美人靠 · 弯背栏条']
    assert counts['檐下 · 白底楣板'] == 8, counts['檐下 · 白底楣板']
    assert counts['雀替 · 青绿云纹花牙'] == 16, counts['雀替 · 青绿云纹花牙']
    assert counts['下檐 · 白底弧形翘角梁'] == 8, counts['下檐 · 白底弧形翘角梁']
    assert counts['下檐 · 曲面琉璃筒瓦'] == 120, counts['下檐 · 曲面琉璃筒瓦']
    assert counts['下檐 · 绿釉瓦当'] == 120, counts['下檐 · 绿釉瓦当']
    assert counts['下檐 · 绿釉滴水'] == 112, counts['下檐 · 绿釉滴水']
    assert counts['下檐 · 绿釉垂脊与翘角'] == 8, counts['下檐 · 绿釉垂脊与翘角']
    assert counts['鼓座 · 青绿花窗圆环'] == 24, counts['鼓座 · 青绿花窗圆环']
    assert counts['上檐 · 放射琉璃筒瓦'] == 48, counts['上檐 · 放射琉璃筒瓦']
    assert counts['上檐 · 绿釉瓦当'] == 48, counts['上檐 · 绿釉瓦当']
    assert counts['上檐 · 绿釉滴水'] == 48, counts['上檐 · 绿釉滴水']
    assert counts['上檐 · 绿釉宝顶'] == 1, counts['上檐 · 绿釉宝顶']
    assert counts['上檐 · 金属避雷针'] == 1, counts['上檐 · 金属避雷针']
    assert counts['匾额 · 金字儒'] == 1, counts['匾额 · 金字儒']
    assert counts['匾额 · 金字亭'] == 1, counts['匾额 · 金字亭']
    assert counts['匾额 · 落款印章'] == 2, counts['匾额 · 落款印章']

    # Verify right-to-left plaque order (seal < 亭 < 儒 along local +X)
    plaque_x = {}
    plaque_z = []
    for g, pts in solids:
        if g.startswith('匾额 · 金字'):
            xs = [to_local(p)[0] for p in pts]
            plaque_x[g[-1]] = sum(xs) / len(xs)
            plaque_z.extend(p[2] for p in pts)
        elif g == '匾额 · 落款印章':
            xs = [to_local(p)[0] for p in pts]
            plaque_x['印'] = min(plaque_x.get('印', 99.0), sum(xs) / len(xs))
    assert plaque_x['印'] < plaque_x['亭'] < plaque_x['儒'], plaque_x

    # Verify front white frieze panel sits cleanly ABOVE the '儒亭' plaque (verified in olitea_frieze.png)
    front_frieze_z = [
        min(p[2] for p in pts)
        for g, pts in solids
        if g == '檐下 · 白底楣板' and sum(to_local(p)[1] for p in pts) / len(pts) < -2.5
    ]
    assert front_frieze_z and min(front_frieze_z) > max(plaque_z) + 0.08, (front_frieze_z, max(plaque_z))

    # Verify every lower & upper Dishui drip-tile hangs strictly downward (all 160 drips)
    for g, pts in solids:
        if g in ('下檐 · 绿釉滴水', '上檐 · 绿釉滴水'):
            top_z = (pts[0][2] + pts[1][2] + pts[3][2] + pts[4][2]) * 0.25
            tip_z = (pts[2][2] + pts[5][2]) * 0.5
            assert tip_z < top_z - 0.04, (g, top_z, tip_z)

    # Verify open North entrance bay (k=0, local y < 0): clear width >= 1.80 m, headroom >= 2.65 m
    for g, pts in solids:
        lpts = [to_local(p) for p in pts]
        xs = [p[0] for p in lpts]
        ys = [p[1] for p in lpts]
        zs = [p[2] for p in lpts]
        if max(zs) > model.DECK_Z + 0.05 and min(zs) < model.DECK_Z + 2.65:
            if min(ys) < 0.0 and max(ys) > -4.60:
                assert max(xs) < -0.90 or min(xs) > 0.90, (g, min(xs), max(xs), min(zs), max(zs))

    # Verify South rear bay (k=4, local y > 2.5) IS closed by a continuous Meirenkao bench
    rear_benches = [
        pts for g, pts in solids
        if g == '美人靠 · 坐凳石板' and sum(to_local(p)[1] for p in pts) / len(pts) > 2.5
    ]
    assert len(rear_benches) == 1, len(rear_benches)

    print('ruting', len(solids), 'closed solids', m.report())
    return m, status


def context_check(context_path, m):
    """Verify R78 island grounding, dry-land pond clearance, and report upstream R74.4 bridge status."""
    data = json.loads(Path(context_path).read_text(encoding='utf-8'))
    ground_tris = []
    water_pts = []
    bridge_pts = []
    for item in data:
        if '地貌' in item['name'] or '水岸' in item['name']:
            v = item['verts']
            for fc in item['faces']:
                for j in range(1, len(fc) - 1):
                    ground_tris.append((v[fc[0]], v[fc[j]], v[fc[j + 1]]))
        elif item['name'] == '鄱阳湖湿地':
            water_pts.extend(item['verts'])
        elif '693481411' in item['name']:
            bridge_pts.extend(item['verts'])

    def surface_z(wx, wy):
        zs = []
        for a, b, c in ground_tris:
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12:
                continue
            u = ((b[1] - c[1]) * (wx - c[0]) + (c[0] - b[0]) * (wy - c[1])) / d
            v = ((c[1] - a[1]) * (wx - c[0]) + (a[0] - c[0]) * (wy - c[1])) / d
            w = 1.0 - u - v
            if u >= -1e-6 and v >= -1e-6 and w >= -1e-6:
                zs.append(u * a[2] + v * b[2] + w * c[2])
        return max(zs)

    solids = m.solids[model.SITE]
    plinth = [pts for g, pts in solids if g == '台基 · 埋地基座'][0]
    for p in plinth[:8]:
        gz = surface_z(p[0], p[1]) - model.PAD_Z
        assert p[2] < gz - 0.55, ('plinth exposed base', p, gz)
    for p in plinth[8:]:
        gz = surface_z(p[0], p[1]) - model.PAD_Z
        assert p[2] > gz + 0.12, ('plinth buried top', p, gz)

    # Check horizontal clearance from all low-level pavilion/apron geometry to Poyang Lake water surface
    low_xy = []
    for g, pts in solids:
        if min(p[2] for p in pts) < model.DECK_Z + 0.5:
            low_xy.extend((p[0], p[1]) for p in pts)
    min_water_d = min(hypot(lx - wx, ly - wy) for lx, ly in low_xy for wx, wy, _ in water_pts)
    assert min_water_d >= 0.70, ('too close to water mesh', min_water_d)

    # Report upstream R74.4 auto-bridge status (693481411 slices across site in unedited R78 base)
    br_near = [p for p in bridge_pts if hypot(p[0] - model.ANCHOR[0], p[1] - model.ANCHOR[1]) <= 4.0]
    print(f'context_check PASS: min clearance to 鄱阳湖湿地 water = {min_water_d:.2f} m; '
          f'upstream R74.4 auto-bridge 693481411 verts inside 4 m = {len(br_near)} (before R79 rerouting)')


def main():
    ap = ArgumentParser()
    ap.add_argument('--context', type=Path, default=None)
    args = ap.parse_args()
    m, _ = checked()
    if args.context:
        context_check(args.context, m)


if __name__ == '__main__':
    main()
