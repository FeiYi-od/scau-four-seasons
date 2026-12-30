# SPDX-License-Identifier: GPL-3.0-only
"""Mount the checkpoint on the current campus survey, without replacing the relief or the road network."""
from hashlib import sha256
from pathlib import Path
import json
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack import Model, ORIGIN

KEY = 'piaoxiang73'
# R74.4 B01 minus max(current street, visible mat) along the shared west
# edge and centreline was .21..24 m. Keep a 3..6 cm wearing course there.
SEAT = .18
# Shift the entire line, including both sign feet and the far end of the
# little gate. Its westernmost point then clears the old x=1393 road cell.
EAST = .75


def cuts():
    # Two connected 20-face street lights and their separate foot and head details.
    # Neither adjacent road nor the third lamp beyond the bend belongs to the site.
    render = []
    for c, f, detail, k in [(42, 2479, '13aad87d3d9a5d97', 10), (45, 2522, '1a0de39f2fa43bf2', 0)]:
        for page, chunk, fragment, n in [('7b31b99dc4c3da37', c, f, 20),
                                          (detail, k, 92 if k else 0, 14),
                                          (detail, k+1, 106 if k else 14, 14)]:
            render.append(dict(page=page, chunk=chunk, fragment=fragment, faces=n, drop=[[0, n]], lower=[]))
    physical = [dict(id=f'surface.wall-urban_near.43.{z}', faces=n, drop=[[0, 8]]) for z, n in [(10, 16), (11, 8)]]
    # Retain species, height, index and wash. The last five targets are the
    # soil centres of the source B05 tree pits, not points on the raised rim.
    trees = [
        [15694, 139880, -1996, 33440, 140800, -2012, 33100],
        [7880, 139880, -1983, 34310, 139017, -1911, 35627],
        [3819, 139890, -1953, 35180, 139021, -1879, 36277],
        [7881, 139890, -1911, 36050, 139022, -1848, 36927],
        [15695, 139900, -1870, 36920, 139015, -1826, 37577],
        [11389, 139900, -1841, 37790, 138880, -1808, 38116],
    ]
    return dict(render=render, physical=physical, trees=trees)


def lift(points, pivot, degrees):
    theta = np.radians(degrees)
    dx, dy = (points[:, :2]-pivot).T
    c, s = np.cos(theta), np.sin(theta)
    points[:, :2] = pivot+np.column_stack([dx*c-dy*s, dy*c+dx*s])
    return points


def pose(name, p, m):
    if name.startswith(('NG_C05', 'NG_C06', 'NG_C07', 'NG_C08', 'NG_C09')):
        p[:, :, 0] += EAST
    if name.startswith('NG_D04_WhiteLeanBoard'):
        # Turn the complete board, supports, cone and ballast towards the
        # incoming street, clear of the two northern tent posts and D03.
        x, z = p[:, :, 0].copy(), p[:, :, 2].copy()
        p[:, :, 0] = 1388.24 + (z-337.90)
        p[:, :, 2] = 340.04 - (x-1388.25)
        p[:, :, 1] += .006
    if name.startswith('NG_C04'):
        # Raise the linked rails about the original spindle. Leave cabinet,
        # bolts and base in place, including the short fixed hub.
        movable = (p[:, :, 0].max(1) > 1397.967) & (p[:, :, 0].min(1) > 1397.85)
        p[movable] = lift(p[movable].reshape(-1, 3), [1397.88, -18.27834], 84).reshape(-1, 3, 3)
    if name.startswith('NG_D07_Boom'):
        # The small gate is limited by the canopy above. The lane to its east stays open.
        lift(p.reshape(-1, 3), [1391.003, -18.426], 54)
    if name.startswith('NG_D06_Turnstile'):
        # Open the central aisle for the campus actor. The two inner housings
        # move as whole components. Leave the outer pair and roof posts fixed.
        x = p[:, :, 0]
        x[(x > 1388.9) & (x < 1389.3)] -= .18
        x[(x > 1389.6) & (x < 1390)] += .18
    if name.startswith('NG_D06_Acrylic'):
        x = p[:, :, 0]
        x[:] = np.interp(x, [1388.51, 1389, 1389.19, 1389.41, 1389.45, 1389.68, 1389.87, 1390.36],
                         [1388.51, 1388.82, 1388.99, 1389.02, 1389.85, 1389.88, 1390.05, 1390.36])
    p[:, :, 1] -= SEAT
    if '混凝土过街坡口' in name:
        # A 62 mm verge high spot at (1388.34,352.80) cuts through the
        # original ramp. Feather only its west return, preserving all four edges.
        x, z = p[:, :, 0], p[:, :, 2]
        along = np.interp(z, [351.79, 352.56, 352.88, 353.45, 354.45], [0, .086, .099, .062, 0])
        p[:, :, 1] += along*np.interp(x, [1388.25, 1388.86, 1389.55], [1, .46, 0])
    if name.startswith('NG_E06') and '立柱' in name:
        # The return has no slab underneath. Extend only the bases of the
        # exposed posts to pass through the existing verge into the soil.
        base = (p[:, :, 0] > 1414) & (p[:, :, 1] < -18.6)
        p[:, :, 1][base] -= .8
    if name.startswith('NG_B02'):
        # Thin stencils sit on the original ramp rather than its 2 m chord.
        p[:, :, 1] += .006


def skirt(ground):
    # Close just the two cross-sections of the B01 road. The author side
    # skirts remain on the east and west edges.
    segments = []
    for z in (318.73, 377.73):
        points = np.unique(ground.reshape(-1, 3), axis=0)
        row = points[np.abs(points[:, 2]-z) < .09]
        row = row[row[:, 0].argsort()]
        assert len(row) == 6, (z, row)
        for a, b in zip(row[:-1], row[1:]):
            d = [0, .45, 0]
            segments.extend([[a, b, b-d], [a, b-d, a-d]])
    return np.array(segments)


def top(p):
    n = np.cross(p[:, 1]-p[:, 0], p[:, 2]-p[:, 0])
    return (n[:, 1] > .00025) & (n[:, 1] > np.linalg.norm(n, axis=1)*.75)


def walls():
    out = []

    def panel(x, z, u, v, bottom, upper):
        a, b, c, d = [x, bottom, z], [u, bottom, v], [u, upper, v], [x, upper, z]
        out.extend([[a, b, c], [a, c, d]])

    def box(x, z, u, v, upper, bottom=-20.25):
        panel(x, z, u, z, bottom, upper)
        panel(u, z, u, v, bottom, upper)
        panel(u, v, x, v, bottom, upper)
        panel(x, v, x, z, bottom, upper)

    # Each winding strand is its own line. No rectangular proxy crosses the opening.
    for points, high in [
        ([(1370.52,303.49),(1419,303)], -17.91),
        ([(1375.25,311.38),(1389.74,312),(1391.65,319),(1392.44,318.87)], -17.13),
        ([(1401.41,324.97),(1404.26,319.85),(1420.85,318.32)], -17.5),
        ([(1391.74,319.07),(1392.11,324.42)], -17.16),
        ([(1401.67,325.21),(1404.09,320.55)], -17.16),
        ([(1387.97,323.4),(1388.006,335.84)], -15.55),
        ([(1388.023,338.73),(1388.25,381.8)], -15.55),
        ([(1393.078+EAST,337.69),(1393.142+EAST,349.42)], -18.73),
        ([(1402.3,328.65),(1402.42,349.76)], -18.57),
        ([(1404.38,330.7),(1404.4,357.67)], -18.48),
        ([(1405.71,357.71),(1405.8,373.69)], -16.63),
    ]:
        for a, b in zip(points, points[1:]):
            panel(*a, *b, -21.6, high)
    # Keep small gate arm, reader base, signs and water barriers separate.
    for x,z,u,v,high in [
        (1393.447,337.593,1396.533,338.079,-18.87),
        (1392.936,336.749,1393.906,337.391,-18.057),
        (1394.043,337.133,1394.973,337.448,-18.193),
        (1393.479,344.938,1394.188,347.752,-18.74),
        (1394.301,344.522,1394.857,345.774,-17.87),
        (1392.895,345.261,1394.301,345.52,-18.53)
    ]:
        box(x+EAST,z,u+EAST,v,high)
    # C01–04, C10, D04–07, E02–07. Leave both sides of each raised bar clear.
    for row in [
        (1395.92,339.36,1398.17,342.57,-16.1), (1397.73,338.87,1398.46,339.32,-18.07),
        (1397.52,339.39,1397.91,339.76,-18.24),
        (1400.73,339.63,1402.29,340.03,-18.7),
        (1388.27,340.64,1389.12,343.13,-17.18), (1388.248,339.52,1390.454,340.031,-18.11),
        (1390.05,341.14,1390.67,342.1,-18.68), (1389,341.12,1389.62,341.7,-18.7),
        (1389.51,342.01,1389.96,342.4,-18.03),
        (1388.31,344.93,1389.01,346.31,-18.5), (1389.85,344.93,1390.55,346.31,-18.5),
        (1390.62,346.68,1391.04,347.26,-17.52), (1390.69,371.66,1391.12,372.49,-17.38),
        (1402.55,339.09,1402.73,340.48,-18.93), (1404.04,335.78,1404.62,337.21,-17.86),
        (1411.52,344.65,1415.51,344.79,-16.99)
    ]:
        box(*row)
    for x, z in [(1390.85,326.16),(1390.7,327.17),(1390.47,340.28),(1390.87,340.55),
                 (1390.88,343.1),(1390.97,343.57),(1391,347.49),(1390.95,351.49),
                 (1404.88,346.94),(1404.89,350.03),(1404.91,352.42)]:
        box(x-.065,z-.065,x+.065,z+.065,-16.96)
    for x,z in [(1401.04,368.84),(1400.8,370.02),(1400.71,371.36),(1400.46,372.5),(1400.35,373.84)]:
        box(x-.34,z-.3,x+.34,z+.3,-17.61)
    # The lean-to is open towards the east and south. Only its wall and
    # the actual post footprints are solid, never the roof's whole rectangle.
    panel(1411.6,344.68,1411.7,361.64,-21.5,-16.49)
    for z in np.linspace(344.76,361.52,8):
        x = 1415.38+(z-344.76)*.00551
        box(x-.045,z-.045,x+.045,z+.045,-17.2,-21)
    return np.array(out)


def add_faces(out, faces):
    for f in faces.reshape(-1, 9).round(4):
        out.append(f.tolist())


def roof_skin(p, lean_to):
    # Contact follows the crowns of the corrugations. Preserve the original
    # pitch on either side of the ridge and the longitudinal slope on E06.
    q = p.reshape(-1, 3)
    a = q[:, 0]+(351.58-q[:, 2] if not lean_to else 361.63-q[:, 2])*.00551
    b = q[:, 2]+(q[:, 0]-q[:, 0].min())*.00551
    xs = np.linspace(a.min(), a.max(), 2 if lean_to else 3)
    zs = np.linspace(b.min(), b.max(), 10 if lean_to else 2)
    grid = []
    for z in zs:
        row = []
        for x in xs:
            strip = q[(np.abs(b-z) < .14) & (np.abs(a-x) < .08)]
            row.append([x-(b.max()-z)*.00551, strip[:, 1].max(), z-(x-xs[0])*.00551])
        grid.append(row)
    tris = []
    for u, v in zip(grid, grid[1:]):
        for j in range(len(xs)-1):
            tris.extend([[u[j], v[j], v[j+1]], [u[j], v[j+1], u[j+1]]])
    return np.array(tris)


def height(p, x, z):
    a, b, c = p.transpose(1, 0, 2)
    b, c = b-a, c-a
    dx, dz = x-a[:, 0], z-a[:, 2]
    det = b[:, 0]*c[:, 2]-b[:, 2]*c[:, 0]
    u, v = (dx*c[:, 2]-dz*c[:, 0])/det, (dz*b[:, 0]-dx*b[:, 2])/det
    keep = (u >= -1e-6) & (v >= -1e-6) & (u+v <= 1.000001)
    return float(np.max((a[:, 1]+b[:, 1]*u+c[:, 1]*v)[keep]))


def assemble(folder, out):
    source = np.load(folder/'source.npz')
    records = json.loads((folder/'sources.json').read_text())
    model = Model(folder)
    support, bounds, solids = [], [], []
    for i, (name, materials) in enumerate(records):
        k = str(i)
        p = source['p'+k][source['i'+k]]
        m = source['m'+k]
        uv = source['u'+k] if 'u'+k in source else np.zeros((len(m), 3, 2))
        if name.startswith('NG_D01_'):
            # Retain both s=14/17 posts. Remove just the three complete
            # crossbars and both mesh sheets across 603105946.0.
            z = p[:, :, 2]
            gap = (z.min(1) < 335.9) & (z.max(1) > 338.7)
            assert gap.sum() == (4 if 'ChainlinkMesh' in name else 24), name
            p, m, uv = p[~gap], m[~gap], uv[~gap]
        if name.startswith('NG_B01'):
            # Keep only the inner plaza from s=-3 through 56. Do not overlay the
            # author's standalone north road, or the occupied block beyond the bend.
            mask = (p[:, :, 2].mean(1) > 318.8) & (p[:, :, 2].mean(1) < 377.68)
            p, m, uv = p[mask], m[mask], uv[mask]
            apron = skirt(p[m == 0])
            p = np.concatenate([p, apron])
            m = np.r_[m, np.ones(len(apron), int)]
            uv = np.concatenate([uv, np.zeros((len(apron), 3, 2))])
        pose(name, p, m)
        bounds.append([p.min((0,1)), p.max((0,1))])
        for j, mat in enumerate(materials):
            idx = m == j
            if np.any(idx):
                model.add(name, mat, p[idx], uv[idx])
        if name.startswith(('NG_B01', 'NG_B04', 'NG_B05', 'NG_B06')) or '桶下水泥带' in name:
            keep = top(p)
            if '树池' in name:
                keep &= m == 0
            if name.startswith('NG_B04'):
                keep &= np.isin(m, [0, 1, 2])
            add_faces(support, p[keep])
            if name.startswith('NG_B01'):
                ground = p[keep]
        elif name.startswith(('NG_D05_Glass', 'NG_D04_TentCanopy', 'NG_C02_Guard_Booth_Shell')):
            y = p[:, :, 1].mean(1)
            add_faces(support, p[top(p) & (y > p[:,:,1].max()-(.12 if name.startswith('NG_C02') else 1.2))])
        elif name.startswith('NG_D05_Rear'):
            add_faces(support, roof_skin(p[m == 1], False))
        elif name.startswith('NG_E06') and '四米' in name:
            add_faces(support, roof_skin(p, True))
    lo, hi = np.min(bounds, (0, 1)), np.max(bounds, (0, 1))
    add_faces(solids, walls())
    road = [[1396.4, -20.02, 314.0], [1396.4, -19.98, 318.1]]
    for x,z in [(1396.4,319.3), (1396.0,324.1), (1395.45,331.2)]:
        road.append([x, round(height(ground,x,z), 3), z])
    site = dict(key=KEY,title='飘香路 · 北门管控口',p=ORIGIN, bounds=np.r_[lo[[0,2]],hi[[0,2]]].round(3).tolist(),
                entry=road[-1],target=[1395.67,-17.95,340.8],road=road,support=support,walls=solids,**cuts())
    data = model.encode()
    print(site['bounds'],road,len(support),len(solids),len(data),sha256(data).hexdigest())
    (out/'site.json').write_text(json.dumps(site, ensure_ascii=False, separators=(',', ':'), allow_nan=False)+'\n')
    (out/(KEY+'.glb.gz')).write_bytes(data)


if __name__ == '__main__':
    assemble(Path(sys.argv[1]), Path(sys.argv[2]))
