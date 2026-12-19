# SPDX-License-Identifier: MIT
"""Independent regression for South District Linfeng Pavilion (林风亭, JD-11a Arboretum West)."""
from argparse import ArgumentParser
from collections import Counter
from math import cos, hypot, sin
from pathlib import Path
import json
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from south import linfeng as model
from south.test_model import Inspector


def to_local(p):
    """Transform world point (relative to PAD_Z) back into Linfeng Pavilion local frame."""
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
    status_path = HERE / 'linfeng.json'
    status = None
    if status_path.is_file():
        status = json.loads(status_path.read_text(encoding='utf-8'))['sites'][0]
        assert site['name'] == status['name']
        assert site['xy'] == tuple(status['xy'])
        assert status['ids'] == [site['pad']] == [model.ID]
        tris = sum(sum(len(fc) - 2 for fc in p['faces']) for p in site['parts'])
        assert tris == status['triangles'], (tris, status['triangles'])

    solids = m.solids[model.SITE]
    counts = Counter(g for g, _ in solids)

    # Structural & ornamental counts verified against scau.edu.cn Arboretum photo & 2024 front photo
    assert counts['柱础 · 青白石鼓墩'] == 6, counts['柱础 · 青白石鼓墩']
    assert counts['亭柱 · 暗栗红圆柱'] == 6, counts['亭柱 · 暗栗红圆柱']
    assert counts['美人靠 · 鹅颈扶手'] == 4, counts['美人靠 · 鹅颈扶手']
    assert counts['美人靠 · 鹅颈弯背条'] == 44, counts['美人靠 · 鹅颈弯背条']
    assert counts['台阶 · 石阶立面'] == 24, counts['台阶 · 石阶立面']
    assert counts['台阶 · 花岗岩踏面'] == 48, counts['台阶 · 花岗岩踏面']
    assert counts['栏板 · 白石望柱'] == 14, counts['栏板 · 白石望柱']
    assert counts['栏板 · 荷苞柱头'] == 14, counts['栏板 · 荷苞柱头']
    assert counts['下檐 · 青灰曲面筒瓦'] == 102, counts['下檐 · 青灰曲面筒瓦']
    assert counts['下檐 · 青灰瓦当'] == 102, counts['下檐 · 青灰瓦当']
    assert counts['下檐 · 青灰滴水'] == 96, counts['下檐 · 青灰滴水']
    assert counts['下檐 · 青灰垂脊与高翘飞角'] == 6, counts['下檐 · 青灰垂脊与高翘飞角']
    assert counts['鼓座 · 青蓝彩绘角柱'] == 6, counts['鼓座 · 青蓝彩绘角柱']
    assert counts['上檐 · 青灰曲面筒瓦'] == 78, counts['上檐 · 青灰曲面筒瓦']
    assert counts['上檐 · 青灰瓦当'] == 78, counts['上檐 · 青灰瓦当']
    assert counts['上檐 · 青灰滴水'] == 72, counts['上檐 · 青灰滴水']
    assert counts['上檐 · 青灰垂脊与高翘飞角'] == 6, counts['上檐 · 青灰垂脊与高翘飞角']
    assert counts['上檐 · 青灰宝顶'] == 1, counts['上檐 · 青灰宝顶']
    assert counts['楹联 · 黑漆联板'] == 2, counts['楹联 · 黑漆联板']
    assert counts['景石 · 林风石'] == 1, counts['景石 · 林风石']

    # Verify right-to-left wooden plaque calligraphy order (colophon < 亭 < 风 < 林 along local +X)
    plaque_x = {}
    for g, pts in solids:
        if g.startswith('匾额 · 金字'):
            xs = [to_local(p)[0] for p in pts]
            plaque_x[g[-1]] = sum(xs) / len(xs)
        elif g == '匾额 · 左侧落款刻痕':
            xs = [to_local(p)[0] for p in pts]
            plaque_x['款'] = min(plaque_x.get('款', 99.0), sum(xs) / len(xs))
    assert plaque_x['款'] < plaque_x['亭'] < plaque_x['风'] < plaque_x['林'], plaque_x

    # Verify vertical top-to-bottom boulder calligraphy order (亭 < 風 < 林 in Z)
    stone_z = {}
    for g, pts in solids:
        if g.startswith('景石 · 红字') and len(g) == 8:
            zs = [p[2] for p in pts]
            stone_z[g[-1]] = sum(zs) / len(zs)
    assert stone_z['亭'] < stone_z['風'] < stone_z['林'], stone_z

    # Verify all 144 lower & upper Dishui drip-tiles hang strictly downward (-Z)
    for g, pts in solids:
        if g in ('下檐 · 青灰滴水', '上檐 · 青灰滴水'):
            top_z = (pts[0][2] + pts[1][2] + pts[3][2] + pts[4][2]) * 0.25
            tip_z = (pts[2][2] + pts[5][2]) * 0.5
            assert tip_z < top_z - 0.04, (g, top_z, tip_z)

    # Verify open South entrance & North rear through-passage (clear width >= 1.90 m, headroom >= 2.38 m)
    for g, pts in solids:
        lpts = [to_local(p) for p in pts]
        xs = [p[0] for p in lpts]
        ys = [p[1] for p in lpts]
        zs = [p[2] for p in lpts]
        if max(zs) > model.DECK_Z + 0.05 and min(zs) < model.DECK_Z + 2.38:
            if min(ys) < 3.40 and max(ys) > -3.40:
                assert max(xs) < -0.95 or min(xs) > 0.95, (g, min(xs), max(xs), min(zs), max(zs))

    print('linfeng', len(solids), 'closed solids', m.report())
    return m, status


def context_check(context_path, m):
    """Verify R78 hillside grounding, staircase grade coverage, boulder seating, and road clearance."""
    data = json.loads(Path(context_path).read_text(encoding='utf-8'))
    ground_tris = []
    drive_pts = []
    for item in data:
        if '地貌' in item['name']:
            v = item['verts']
            for fc in item['faces']:
                for j in range(1, len(fc) - 1):
                    ground_tris.append((v[fc[0]], v[fc[j]], v[fc[j + 1]]))
        elif item['name'] == '校园车行道':
            drive_pts.extend(item['verts'])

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
    # 1. Plinth foundation buried cleanly below hillside, deck cleanly above
    plinth = [pts for g, pts in solids if g == '台基 · 埋地基座'][0]
    for p in plinth[:6]:
        gz = surface_z(p[0], p[1]) - model.PAD_Z
        assert p[2] < gz - 0.60, ('plinth exposed base', p, gz)
    deck = [pts for g, pts in solids if g == '台基 · 亭心地坪'][0]
    for p in deck[6:]:
        gz = surface_z(p[0], p[1]) - model.PAD_Z
        assert p[2] > gz + 0.08, ('deck buried', p, gz)

    # 2. Boulder bottom buried cleanly below slope and bottom glyph '亭' proud above grass
    boulder = [pts for g, pts in solids if g == '景石 · 林风石'][0]
    b_bot = min(boulder, key=lambda p: p[2])
    gz_b = surface_z(b_bot[0], b_bot[1]) - model.PAD_Z
    assert b_bot[2] < gz_b - 0.25, ('boulder base exposed', b_bot[2], gz_b)
    ting = [pts for g, pts in solids if g == '景石 · 红字亭'][0]
    assert min(p[2] for p in ting) > gz_b + 0.15, ('boulder 亭 too low', min(p[2] for p in ting), gz_b)

    # 3. Horizontal clearance to both Huazijing Road & upper Arboretum road (校园车行道)
    near_drv = [(x, y) for x, y, _ in drive_pts if 88.0 <= x <= 112.0 and -476.0 <= y <= -438.0]
    all_xy = []
    low_xy = []
    for g, pts in solids:
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        # Bounding corners of each solid suffice for quick exact envelope filter; include exact verts near edges
        if max(ys) > -448.0 or min(ys) < -462.0:
            all_xy.extend((p[0], p[1]) for p in pts)
            if min(p[2] for p in pts) < model.DECK_Z + 1.0:
                low_xy.extend((p[0], p[1]) for p in pts)
    min_drv_d = min(hypot(lx - dx, ly - dy) for lx, ly in all_xy for dx, dy in near_drv)
    min_low_drv_d = min(hypot(lx - dx, ly - dy) for lx, ly in low_xy for dx, dy in near_drv)
    assert min_drv_d >= 2.20, ('too close to 校园车行道 (overall)', min_drv_d)
    assert min_low_drv_d >= 3.00, ('too close to 校园车行道 (ground level)', min_low_drv_d)

    print(f'context_check PASS: plinth & boulder grounded cleanly; '
          f'min clearance to 校园车行道 = {min_drv_d:.2f} m (ground level = {min_low_drv_d:.2f} m)')


def main():
    ap = ArgumentParser()
    ap.add_argument('--context', type=Path, default=None)
    args = ap.parse_args()
    m, _ = checked()
    if args.context:
        context_check(args.context, m)


if __name__ == '__main__':
    main()
