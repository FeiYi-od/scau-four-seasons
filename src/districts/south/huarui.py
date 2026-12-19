# SPDX-License-Identifier: MIT
"""Wushan South District / NQ-023 Huarui Pavilion (华瑞亭, OSM way/693383712).

Standalone editable geometry replacing the 440-vertex generic placeholder in R74.4.
Local metre frame centered on the R74.4 parcel origin (-509.0538, -313.9879),
pad Z = +1.2097 m, facing NNE (+9.6 deg east of north) perpendicular to Poyang Rd
and facing the Administrative Building & Daoxiang Grass Sea.
All heights are relative to the R74.4 parcel pad. Pure Python stdlib only.
See huarui.md for photographic references, fitted dimensions, and honest estimates.
"""
from __future__ import annotations
import json
from math import atan2, cos, dist, hypot, pi, radians, sin, tan, tau
from pathlib import Path

ID = '693383712'
SITE = 'south-huarui'
TITLE = '华瑞亭 · 重檐八角亭与奋进石'
ANCHOR = (-509.0538, -313.9879)
PAD_Z = 1.2097
# Local -Y faces NNE (+9.6 deg east of North) toward Administrative Building & Poyang Rd.
# Local +X faces WNW (right side when facing the front plaque, where the landscape boulder sits).
YAW = pi - radians(9.6)

# Swatch palette (dressed further by south/materials.py in Blender Cycles).
GRANITE = '#899095'       # Medium cool-grey granite plinth ashlar slabs
GRANITE_DARK = '#666C70'  # Recessed plinth mortar joints, water-table & risers
GRANITE_TOP = '#AEB1AE'   # Plinth coping, stair treads & deck paving tiles
WHITE_STONE = '#D9D3C7'   # Turned column bases, stair cheeks & curved Meirenkao benches
TERRA = '#A86153'         # Warm terracotta-rose washed-stone columns, beams & upper drum
TERRA_DARK = '#6E332A'    # Deep oxblood-terracotta rafters, hip beams & upper circular soffit
CREAM = '#DDD4C0'         # Recessed warm-ivory frieze panels on side entablatures
WOOD_FRET = '#4F3020'     # Deep walnut carved fretwork (挂落), brackets (雀替) & drum lattice
PLAQUE_BG = '#141517'     # Deep matte black lacquered wooden plaque
PLAQUE_RIM = '#25211D'    # Dark bronze-wood molded plaque border
GOLD = '#CFA53D'          # Brushed gold-leaf calligraphy (華瑞亭 & 奮進華農)
JADE_TILE = '#2A5E4F'     # Deep emerald-jade glazed barrel roof tiles & ridges
JADE_PAN = '#1F4B3F'      # Darker jade-green glazed pan-tile valleys & flashing
JADE_FINIAL = '#205649'   # Glossy dark-emerald glazed lotus-urn apex finial
SHADOW_DARK = '#151413'   # Recessed shadow backing inside clerestory floral windows
BOULDER = '#854220'       # Weathered red-ochre sandstone landscape monolith (景石)
SEAL_RED = '#8F3124'      # Engraved red seal chop beside boulder calligraphy

# Primary structural dimensions (metres, derived from OSM way/693383712 + scau.edu.cn photo
# and grounded against measured R78 terrain: north steps foot +0.36 m, south foot +0.05 m).
DECK_Z = 1.12             # Pavilion floor top above R74.4 pad (world Z ~ 2.33 m; +0.76 m above N lawn)
SKIRT_Z = -0.60           # Buried foundation bottom (world Z ~ 0.61 m, safely below R74.4 grade)
R_PLINTH = 3.32           # Octagon circumradius of plinth body (area 31.17 m^2 vs OSM 30.58 m^2)
R_COL = 2.78              # Octagon circumradius of the 8 column centers
COL_R_BOT = 0.134         # Column radius above stone base
COL_R_TOP = 0.126         # Column radius at capital (subtle entasis)
COL_BASE_H = 0.19         # Height of turned white-stone drum column base
COL_TOP_Z = DECK_Z + 3.60 # Top of columns at lower roof eaves support (4.72 m)
R_DRUM = 2.02             # Circumradius of octagonal upper clerestory drum
DRUM_BOT_Z = DECK_Z + 4.46
DRUM_TOP_Z = DECK_Z + 5.34
R_UP_EAVE = 2.94          # Radius of circular upper conical roof eave
UP_EAVE_Z = DECK_Z + 5.08
UP_APEX_Z = DECK_Z + 6.32
FINIAL_TOP_Z = DECK_Z + 7.04  # Total height ~8.16 m above pad (~7.80 m above N lawn)

COS8 = cos(pi / 8.0)
SIN8 = sin(pi / 8.0)
TAN8 = tan(pi / 8.0)


def _orient(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def _triangulate(poly):
    ids = list(range(len(poly)))
    while len(ids) > 3:
        for j, b in enumerate(ids):
            a, c = ids[j - 1], ids[(j + 1) % len(ids)]
            A, B, C = poly[a], poly[b], poly[c]
            if _orient(A, B, C) < 1e-8:
                continue
            if any(
                min(_orient(A, B, poly[i]), _orient(B, C, poly[i]), _orient(C, A, poly[i])) >= -1e-8
                for i in ids if i not in (a, b, c)
            ):
                continue
            yield a, b, c
            ids.pop(j)
            break
        else:
            raise ValueError('Invalid polygon outline')
    yield tuple(ids)


class Frame:
    def __init__(self, m, origin, yaw):
        self.m, self.o, self.yaw = m, origin, yaw
        self.c, self.s = cos(yaw), sin(yaw)

    def point(self, x, y, z):
        return self.o[0] + x * self.c - y * self.s, self.o[1] + x * self.s + y * self.c, z

    def child(self, x, y, turn=0.0):
        return Frame(self.m, self.point(x, y, 0.0)[:2], self.yaw + turn)

    def box(self, name, x, y, z, w, d, h, mat):
        self.m.box(name, self.point(x, y, z), (w, d, h), mat, yaw=self.yaw)

    def rect(self, name, x0, x1, y0, y1, z0, z1, mat):
        self.box(name, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5,
                 x1 - x0, y1 - y0, z1 - z0, mat)

    def bar(self, name, p, q, w, h, mat):
        self.m.beam(name, self.point(*p), self.point(*q), w, h, mat)

    def rod(self, name, p, q, r, mat, n=12):
        self.m.cylinder(name, self.point(*p), self.point(*q), r, mat, sides=n)

    def slab(self, name, polygon, bottom, top, mat):
        shape = list(polygon)
        if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(shape, shape[1:] + shape[:1])) < 0:
            shape.reverse()
        pts = [self.point(x, y, z) for z in (bottom, top) for x, y in shape]
        n = len(shape)
        tris = list(_triangulate(shape))
        faces = [(c, b, a) for a, b, c in tris] + [(n + a, n + b, n + c) for a, b, c in tris]
        faces += [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
        self.m.mesh(name, pts, faces, mat)


def huarui_frame(m):
    return Frame(m, ANCHOR, YAW)


def _oct_ring(r):
    """Regular octagon vertices with flat sides perpendicular to local ±X, ±Y and ±45 deg."""
    return [(r * cos(-3.0 * pi / 8.0 + k * pi / 4.0),
             r * sin(-3.0 * pi / 8.0 + k * pi / 4.0)) for k in range(8)]


def _turned(f, name, center_xy, profile, mat, n=24, phase=0.0):
    """Closed solid of revolution around vertical axis at center_xy.
    profile is [(r, z), ...] ordered bottom-to-top with positive r."""
    cx, cy = center_xy
    pts = []
    for r, z in profile:
        for i in range(n):
            a = phase + i * tau / n
            pts.append(f.point(cx + r * cos(a), cy + r * sin(a), z))
    faces = [tuple(reversed(range(n)))]
    for row in range(len(profile) - 1):
        b0 = row * n
        b1 = (row + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((b0 + i, b0 + j, b1 + j, b1 + i))
    top_start = (len(profile) - 1) * n
    faces.append(tuple(range(top_start, top_start + n)))
    f.m.mesh(name, pts, faces, mat)


def _swept_tube(f, name, centers, radii, mat, n=8):
    """Closed solid tube along 3D polyline with variable radius per station."""
    def unit(v):
        mag = hypot(*v)
        return (v[0] / mag, v[1] / mag, v[2] / mag)

    def cross(a, b):
        return (a[1] * b[2] - a[2] * b[1],
                a[2] * b[0] - a[0] * b[2],
                a[0] * b[1] - a[1] * b[0])

    tangents = [unit((q[0] - p[0], q[1] - p[1], q[2] - p[2]))
                for p, q in zip(centers, centers[1:])]
    pts = []
    ref = (0.0, 0.0, 1.0) if abs(tangents[0][2]) < 0.85 else (1.0, 0.0, 0.0)
    b_vec = ref
    for i, (p, rad) in enumerate(zip(centers, radii)):
        if i == 0:
            t = tangents[0]
        elif i == len(centers) - 1:
            t = tangents[-1]
        else:
            t = unit((tangents[i - 1][0] + tangents[i][0],
                      tangents[i - 1][1] + tangents[i][1],
                      tangents[i - 1][2] + tangents[i][2]))
        a_vec = unit(cross(b_vec, t))
        b_vec = cross(t, a_vec)
        for k in range(n):
            ang = k * tau / n
            u = rad * cos(ang)
            v = rad * sin(ang)
            pts.append(f.point(p[0] + a_vec[0] * u + b_vec[0] * v,
                               p[1] + a_vec[1] * u + b_vec[1] * v,
                               p[2] + a_vec[2] * u + b_vec[2] * v))
    faces = [tuple(reversed(range(n)))]
    for i in range(len(centers) - 1):
        s0 = i * n
        s1 = (i + 1) * n
        for k in range(n):
            h = (k + 1) % n
            faces.append((s0 + k, s0 + h, s1 + h, s1 + k))
    last = (len(centers) - 1) * n
    faces.append(tuple(range(last, last + n)))
    f.m.mesh(name, pts, faces, mat)


def _curved_arch_rib(f, name, stations, rx, rz, mat, segs=6):
    """Closed solid semi-cylindrical barrel tile rib riding along a 3D spine.
    stations is [(x, y, z, tx, ty, tz, nx, ny, nz), ...] or computed via helper:
    here stations is [(p, right_vec, up_vec, scale_r), ...] with right x tangent = up."""
    # Cross section: flat bottom + arched semicircular top (segs+2 verts per ring).
    ring_uv = [(-1.0, 0.0)]
    for j in range(segs + 1):
        a = pi * (1.0 - j / segs)
        ring_uv.append((cos(a), sin(a)))
    # ring_uv goes left-bottom (-1,0) -> arch over top -> right-bottom (+1,0); deduplicate endpoints
    ring_uv = [(cos(pi * (1.0 - j / segs)), sin(pi * (1.0 - j / segs))) for j in range(segs + 1)]
    # Add slightly recessed bottom edge so cross section is convex & has clean positive thickness
    ring_uv.append((0.88, -0.22))
    ring_uv.append((-0.88, -0.22))
    m = len(ring_uv)
    pts = []
    for p, rvec, uvec, sr in stations:
        for u, v in ring_uv:
            pts.append(f.point(
                p[0] + rvec[0] * (u * rx * sr) + uvec[0] * (v * rz * sr),
                p[1] + rvec[1] * (u * rx * sr) + uvec[1] * (v * rz * sr),
                p[2] + rvec[2] * (u * rx * sr) + uvec[2] * (v * rz * sr),
            ))
    # Verify orientation: ring_uv is CW in (right, up) when looking along +tangent,
    # Wait: (cos(pi),sin(pi))=(-1,0) -> (0,1) -> (1,0) -> (0.88,-0.22) -> (-0.88,-0.22) is CLOCKWISE in (right, up).
    # In right-handed (right, tangent, up): right x up = -tangent, so CW in (right, up) has outward normal +tangent!
    # Therefore start cap (normal -tangent) uses reversed, end cap (normal +tangent) uses forward!
    # Side quad from ring i to ring i+1: moving along +tangent, outward normal points outward from CW ring:
    # For edge (k -> k+1) in CW ring: (p_{k+1}-p_k) x (+tangent) points INWARD, so quad must be (s0+k, s1+k, s1+h, s0+h)!
    faces = [tuple(range(m))]
    for i in range(len(stations) - 1):
        s0 = i * m
        s1 = (i + 1) * m
        for k in range(m):
            h = (k + 1) % m
            faces.append((s0 + k, s1 + k, s1 + h, s0 + h))
    last = (len(stations) - 1) * m
    faces.append(tuple(reversed(range(last, last + m))))
    # Verify outward winding via signed volume
    o = pts[0]
    vol = 0.0
    for fc in faces:
        p0 = (pts[fc[0]][0] - o[0], pts[fc[0]][1] - o[1], pts[fc[0]][2] - o[2])
        for j in range(1, len(fc) - 1):
            p1 = (pts[fc[j]][0] - o[0], pts[fc[j]][1] - o[1], pts[fc[j]][2] - o[2])
            p2 = (pts[fc[j + 1]][0] - o[0], pts[fc[j + 1]][1] - o[1], pts[fc[j + 1]][2] - o[2])
            vol += (p0[0] * (p1[1] * p2[2] - p1[2] * p2[1])
                    + p0[1] * (p1[2] * p2[0] - p1[0] * p2[2])
                    + p0[2] * (p1[0] * p2[1] - p1[1] * p2[0]))
    if vol < 0:
        faces = [tuple(reversed(fc)) for fc in faces]
    f.m.mesh(name, pts, faces, mat)


def _shell_grid(f, name, top_grid, bot_grid, mat):
    """Closed solid shell between two matching (nr x nc) grids of 3D points.
    Convention: top_grid[r][c] has outward normal +((p[r+1,c]-p[r,c]) x (p[r,c+1]-p[r,c])) or reversed;
    we automatically orient from signed volume check."""
    nr = len(top_grid)
    nc = len(top_grid[0])
    pts_local = []
    for r in range(nr):
        for c in range(nc):
            pts_local.append(top_grid[r][c])
    for r in range(nr):
        for c in range(nc):
            pts_local.append(bot_grid[r][c])
    off = nr * nc
    faces = []
    # Top skin
    for r in range(nr - 1):
        for c in range(nc - 1):
            a = r * nc + c
            b = a + 1
            d = (r + 1) * nc + c
            e = d + 1
            faces.append((a, d, e, b))
            # Bottom skin (opposite winding)
            faces.append((off + a, off + b, off + e, off + d))
    # 4 perimeter borders
    for c in range(nc - 1):
        a, b = c, c + 1
        faces.append((a, b, off + b, off + a))
        a2, b2 = (nr - 1) * nc + c, (nr - 1) * nc + c + 1
        faces.append((a2, off + a2, off + b2, b2))
    for r in range(nr - 1):
        a, d = r * nc, (r + 1) * nc
        faces.append((a, off + a, off + d, d))
        a2, d2 = r * nc + (nc - 1), (r + 1) * nc + (nc - 1)
        faces.append((a2, d2, off + d2, off + a2))

    # Signed volume check in local space so outward normals are always positive
    o = pts_local[0]
    vol = 0.0
    for fc in faces:
        p0 = (pts_local[fc[0]][0] - o[0], pts_local[fc[0]][1] - o[1], pts_local[fc[0]][2] - o[2])
        for j in range(1, len(fc) - 1):
            p1 = (pts_local[fc[j]][0] - o[0], pts_local[fc[j]][1] - o[1], pts_local[fc[j]][2] - o[2])
            p2 = (pts_local[fc[j + 1]][0] - o[0], pts_local[fc[j + 1]][1] - o[1], pts_local[fc[j + 1]][2] - o[2])
            cx = p1[1] * p2[2] - p1[2] * p2[1]
            cy = p1[2] * p2[0] - p1[0] * p2[2]
            cz = p1[0] * p2[1] - p1[1] * p2[0]
            vol += p0[0] * cx + p0[1] * cy + p0[2] * cz
    if vol < 0:
        faces = [tuple(reversed(fc)) for fc in faces]
    pts = [f.point(*p) for p in pts_local]
    f.m.mesh(name, pts, faces, mat)


def _extrude_glyph(f, name, glyph, x0, y0, z0, size, depth, mat, tilt=0.0):
    """Extrude a triangulated 2D glyph from huarui_lettering.json into a closed 3D solid.
    Faces local -Y (outward from plaque), centered at (x0, y0, z0)."""
    pts2 = glyph['points']
    tris = glyph['faces']
    edges = glyph['edges']
    n = len(pts2)
    ct, st = cos(tilt), sin(tilt)

    def place(gx, gz, dy):
        # Local glyph X goes along +X, glyph Y goes along +Z; dy < 0 protrudes toward -Y
        lx = x0 + gx * size
        lz = z0 + gz * size * ct + dy * st
        ly = y0 + dy * ct - gz * size * st
        return f.point(lx, ly, lz)

    front = [place(u, v, -depth) for u, v in pts2]
    back = [place(u, v, 0.0) for u, v in pts2]
    pts = front + back
    # For glyph facing -Y: CCW in (X, Z) has normal -Y -> Wait:
    # (1,0,0) x (0,0,1) = (0,-1,0) = -Y! So CCW in (X, Z) already faces -Y!
    faces = [(a, b, c) for a, b, c in tris]
    faces += [(n + c, n + b, n + a) for a, b, c in tris]
    for a, b in edges:
        faces.append((a, n + a, n + b, b))
    f.m.mesh(name, pts, faces, mat)


def _build_plinth_and_stairs(f):
    """Octagonal granite plinth, ashlar stone cladding, beveled coping, deck paving,
    5-step North entrance (verified in daoxiang_2.jpg, grounded at +0.36 m) and
    7-step South entrance (extended down to +0.04 m to match measured R78 south slope)."""
    # 1. Core foundation & octagonal body (deeply grounded below R74.4 terrain)
    f.slab('台基 · 埋地基座', _oct_ring(R_PLINTH - 0.02), SKIRT_Z, DECK_Z - 0.08, GRANITE_DARK)
    # 2. Ashlar granite slab cladding panels with subtle horizontal & vertical joints on all 8 sides
    apothem = R_PLINTH * COS8
    half_side = R_PLINTH * SIN8
    courses = ((0.02, 0.51), (0.525, DECK_Z - 0.095))
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        # Skip central stair opening on north (k=0) and south (k=4), still panel flanking cheeks
        if k in (0, 4):
            for sign in (-1, 1):
                x0 = sign * 1.15
                x1 = sign * (half_side - 0.02)
                if x0 > x1:
                    x0, x1 = x1, x0
                if x1 - x0 > 0.04:
                    for z0, z1 in courses:
                        bf.rect('台基 · 块石护面', x0, x1, -apothem - 0.025, -apothem + 0.01, z0, z1, GRANITE)
        else:
            # 3 vertical ashlar columns x 2 courses per face, crisp 12 mm joints
            xs = [(-half_side + 0.02) + j * (2.0 * (half_side - 0.02)) / 3.0 for j in range(4)]
            for j in range(3):
                for z0, z1 in courses:
                    bf.rect('台基 · 块石护面', xs[j] + 0.006, xs[j + 1] - 0.006,
                            -apothem - 0.025, -apothem + 0.01, z0, z1, GRANITE)
            # Lower plinth water-table band buried safely into slope
            bf.rect('台基 · 勒脚石', -half_side + 0.015, half_side - 0.015,
                    -apothem - 0.04, -apothem + 0.01, -0.45, 0.01, GRANITE_DARK)

    # 3. Overhanging octagonal granite coping slab & inner deck paving
    f.slab('台基 · 压顶石板', _oct_ring(R_PLINTH + 0.055), DECK_Z - 0.08, DECK_Z - 0.022, GRANITE_TOP)
    f.slab('台基 · 亭心地坪基层', _oct_ring(R_PLINTH - 0.08), DECK_Z - 0.022, DECK_Z - 0.006, GRANITE_DARK)
    # Individual light-grey square paving tiles clipped cleanly inside inner octagon
    tile_sz = 0.56
    gap = 0.008
    inner_a = (R_PLINTH - 0.22) * COS8
    for ix in range(-6, 7):
        for iy in range(-6, 7):
            cx, cy = ix * tile_sz, iy * tile_sz
            x0, x1 = cx - tile_sz * 0.5 + gap, cx + tile_sz * 0.5 - gap
            y0, y1 = cy - tile_sz * 0.5 + gap, cy + tile_sz * 0.5 - gap
            corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            if all(max(abs(px), abs(py), (abs(px) + abs(py)) / 1.41421356) <= inner_a for px, py in corners):
                f.rect('台基 · 亭内方砖', x0, x1, y0, y1, DECK_Z - 0.006, DECK_Z, GRANITE_TOP)
    # Perimeter octagonal border frame around square tiles
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        bf.rect('台基 · 边缘压石', -half_side + 0.09, half_side - 0.09,
                -apothem - 0.01, -inner_a + 0.02, DECK_Z - 0.021, DECK_Z + 0.001, GRANITE_TOP)

    # 4. Granite entrance flights + sloped monolithic cheek walls (垂带石)
    # North (k=0): 5 steps (riser 0.150 m, tread 0.29 m -> foot +0.37 m matching R78 N lawn +0.36 m)
    # South (k=4): 7 steps (riser 0.154 m, tread 0.28 m -> foot +0.042 m matching R78 S lawn +0.05 m)
    clear_w = 1.82
    cheek_w = 0.23
    y_start = -apothem - 0.03
    for k, tag, steps, riser, tread in (
        (0, '北入口', 5, 0.150, 0.29),
        (4, '南入口', 7, 0.154, 0.28),
    ):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        y_end = y_start - steps * tread
        z_foot = DECK_Z - steps * riser
        # Solid masonry stair carriage buried deep under steps
        bf.rect(tag + ' · 石阶基座', -clear_w * 0.5 - cheek_w + 0.02, clear_w * 0.5 + cheek_w - 0.02,
                y_end + 0.02, y_start + 0.10, SKIRT_Z, z_foot + 0.02, GRANITE_DARK)
        for s in range(steps):
            zt = DECK_Z - s * riser
            zb = max(SKIRT_Z + 0.05, zt - riser - 0.04)
            y_back = y_start - s * tread + 0.04
            y_front = y_start - (s + 1) * tread
            # Recessed riser block + slightly projecting granite tread slab
            bf.rect(tag + ' · 踢面石', -clear_w * 0.5, clear_w * 0.5,
                    y_front + 0.015, y_back, zb, zt - 0.042, GRANITE_DARK)
            bf.rect(tag + ' · 石阶踏步', -clear_w * 0.5, clear_w * 0.5,
                    y_front, y_back, zt - 0.042, zt, GRANITE_TOP)
        # Pair of sloped monolithic granite cheek walls (垂带石)
        y_top_ch = y_start + 0.06
        y_bot_ch = y_end - 0.06
        z_top_ch = DECK_Z + 0.02
        z_bot_ch = z_foot + 0.04
        for sign in (-1, 1):
            x_in = sign * clear_w * 0.5
            x_out = sign * (clear_w * 0.5 + cheek_w)
            if x_in > x_out:
                x_in, x_out = x_out, x_in
            pts = [
                bf.point(x_in, y_top_ch, SKIRT_Z),
                bf.point(x_out, y_top_ch, SKIRT_Z),
                bf.point(x_out, y_bot_ch, SKIRT_Z),
                bf.point(x_in, y_bot_ch, SKIRT_Z),
                bf.point(x_in, y_top_ch, z_top_ch),
                bf.point(x_out, y_top_ch, z_top_ch),
                bf.point(x_out, y_bot_ch, z_bot_ch),
                bf.point(x_in, y_bot_ch, z_bot_ch),
            ]
            faces = [
                (0, 1, 2, 3),  # bottom (-Z)
                (4, 7, 6, 5),  # top (+Z)
                (0, 4, 5, 1),  # back (+Y)
                (2, 6, 7, 3),  # front (-Y)
                (0, 3, 7, 4),  # left (-X)
                (1, 5, 6, 2),  # right (+X)
            ]
            bf.m.mesh(tag + ' · 垂带石', pts, faces, WHITE_STONE)
        # Compact buried threshold curb tucked cleanly at foot of steps (no protruding lawn apron)
        bf.rect(tag + ' · 阶脚收边石', -clear_w * 0.5 - cheek_w, clear_w * 0.5 + cheek_w,
                y_end - 0.14, y_end + 0.04, SKIRT_Z, z_foot, GRANITE)


def _build_columns_and_benches(f):
    """Eight turned white-marble drum bases, 8 cylindrical terracotta columns,
    and 6 curved-back white-stone Meirenkao benches (美人靠) on non-entrance bays."""
    col_pts = _oct_ring(R_COL)
    # Turned column base profile (drum + lotus collar)
    base_prof = [
        (0.205, DECK_Z - 0.01),
        (0.205, DECK_Z + 0.045),
        (0.195, DECK_Z + 0.060),
        (0.202, DECK_Z + 0.115),
        (0.186, DECK_Z + 0.148),
        (0.162, DECK_Z + 0.168),
        (0.150, DECK_Z + COL_BASE_H),
    ]
    # Tapered terracotta column shaft + subtle capital collar
    col_prof = [
        (COL_R_BOT, DECK_Z + COL_BASE_H - 0.005),
        (COL_R_BOT * 0.99, DECK_Z + 1.40),
        (COL_R_TOP * 1.01, DECK_Z + 2.80),
        (COL_R_TOP, COL_TOP_Z - 0.04),
        (COL_R_TOP + 0.012, COL_TOP_Z - 0.02),
        (COL_R_TOP + 0.012, COL_TOP_Z + 0.05),
    ]
    for cx, cy in col_pts:
        _turned(f, '柱础 · 白麻石鼓墩', (cx, cy), base_prof, WHITE_STONE, n=24)
        _turned(f, '亭柱 · 仿红砂岩圆柱', (cx, cy), col_prof, TERRA, n=24)

    # 6 curved-back Meirenkao benches on bays k = 1, 2, 3, 5, 6, 7
    a_col = R_COL * COS8
    h_col = R_COL * SIN8
    seat_z0, seat_z1 = DECK_Z + 0.39, DECK_Z + 0.46
    for k in (1, 2, 3, 5, 6, 7):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        # 2 sturdy tapered trapezoidal stone bench legs per bay (visible in huarui_body_crop.png)
        for sx in (-0.48, 0.48):
            yb0, yb1 = -a_col - 0.14, -a_col + 0.13
            yt0, yt1 = -a_col - 0.18, -a_col + 0.17
            xb_hw, xt_hw = 0.072, 0.092
            lpts = [
                bf.point(sx - xb_hw, yb0, DECK_Z - 0.005),
                bf.point(sx + xb_hw, yb0, DECK_Z - 0.005),
                bf.point(sx + xb_hw, yb1, DECK_Z - 0.005),
                bf.point(sx - xb_hw, yb1, DECK_Z - 0.005),
                bf.point(sx - xt_hw, yt0, seat_z0 + 0.005),
                bf.point(sx + xt_hw, yt0, seat_z0 + 0.005),
                bf.point(sx + xt_hw, yt1, seat_z0 + 0.005),
                bf.point(sx - xt_hw, yt1, seat_z0 + 0.005),
            ]
            # Check orientation: (1-0)x(3-0) = (+X)x(+Y) = +Z -> flip bottom!
            lfaces = [
                (0, 3, 2, 1),  # bottom (-Z)
                (4, 5, 6, 7),  # top (+Z)
                (0, 1, 5, 4),  # front (-Y)
                (2, 3, 7, 6),  # back (+Y)
                (3, 0, 4, 7),  # left (-X)
                (1, 2, 6, 5),  # right (+X)
            ]
            bf.m.mesh('美人靠 · 石凳腿', lpts, lfaces, WHITE_STONE)
        # Continuous stone seat slab mitered cleanly to avoid overlap at corners
        y_in = -a_col + 0.19
        y_out = -a_col - 0.25
        hx_in = (-y_in) * TAN8 - 0.015
        hx_out = (-y_out) * TAN8 - 0.015
        seat_poly = [(-hx_in, y_in), (hx_in, y_in), (hx_out, y_out), (-hx_out, y_out)]
        bf.slab('美人靠 · 坐凳石板', seat_poly, seat_z0, seat_z1, WHITE_STONE)

        # Lower backrest tie-rail along outer edge of seat
        y_rail_bot = -a_col - 0.19
        hx_rb = (-y_rail_bot) * TAN8 - 0.025
        bf.rect('美人靠 · 下横枋', -hx_rb, hx_rb, y_rail_bot - 0.03, y_rail_bot + 0.03,
                seat_z1 - 0.005, seat_z1 + 0.045, WHITE_STONE)

        # 9 gracefully S-curved swan-neck (鹅颈靠背) stone backrest slats matching huarui_body_crop.png
        n_slats = 9
        x_span = hx_rb - 0.13
        for i in range(n_slats):
            sx = -x_span + (2.0 * x_span) * i / (n_slats - 1)
            slat_pts = []
            slat_r = []
            for j in range(9):
                t = j / 8.0
                # Authentic swan-neck S-profile: gentle belly inward near bottom, sweeping outward to top rail
                dy = -(0.21 * (3.0 * t * t - 2.0 * t * t * t) - 0.038 * sin(t * pi * 2.0) * (1.0 - 0.35 * t))
                zz = seat_z1 + 0.02 + t * 0.38
                slat_pts.append((sx, y_rail_bot + dy, zz))
                slat_r.append(0.026)
            _swept_tube(bf, '美人靠 · 弯背栏条', slat_pts, slat_r, WHITE_STONE, n=8)

        # Continuous mitered curved-top armrest rail at top of backrest slats
        y_top_in = y_rail_bot - 0.175
        y_top_out = y_rail_bot - 0.275
        hx_ti = (-y_top_in) * TAN8 - 0.012
        hx_to = (-y_top_out) * TAN8 - 0.012
        rail_poly = [(-hx_ti, y_top_in), (hx_ti, y_top_in), (hx_to, y_top_out), (-hx_to, y_top_out)]
        bf.slab('美人靠 · 靠背扶手', rail_poly, seat_z1 + 0.385, seat_z1 + 0.445, WHITE_STONE)


def _build_entablature_and_plaque(f):
    """Octagonal entablature beams, recessed cream frieze panels, carved openwork
    timber fretwork (挂落), stepped corner brackets (雀替), and black-gold 華瑞亭 plaque."""
    a_col = R_COL * COS8
    h_col = R_COL * SIN8
    span_x = h_col - COL_R_TOP * 0.88  # clear span between column faces (~0.955 m half-width)

    z_fret_bot = DECK_Z + 2.54  # 3.40 m
    z_beam_bot = DECK_Z + 3.04  # 3.90 m
    z_beam_mid = DECK_Z + 3.22  # 4.08 m
    z_frieze_top = DECK_Z + 3.48  # 4.34 m
    z_top_beam = DECK_Z + 3.64  # 4.50 m

    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        # Main lower & upper octagonal tie beams (额枋) in terracotta-pink
        bf.rect('檐下 · 下额枋', -h_col + 0.02, h_col - 0.02,
                -a_col - 0.105, -a_col + 0.105, z_beam_bot, z_beam_mid, TERRA)
        bf.rect('檐下 · 上额枋', -h_col + 0.02, h_col - 0.02,
                -a_col - 0.115, -a_col + 0.115, z_frieze_top, z_top_beam, TERRA)
        # Backing wall & recessed light-cream frieze panel (白底楣板) on side/rear bays
        # (Front North bay k=0 behind 華瑞亭 plaque is solid terracotta in huarui_body_crop.png)
        if k != 0:
            bf.rect('檐下 · 楣板背墙', -span_x - 0.02, span_x + 0.02,
                    -a_col - 0.065, -a_col + 0.085, z_beam_mid - 0.005, z_frieze_top + 0.005, TERRA)
            bf.rect('檐下 · 浅白楣板', -span_x + 0.16, span_x - 0.16,
                    -a_col - 0.078, -a_col - 0.060, z_beam_mid + 0.025, z_frieze_top - 0.025, CREAM)
            # Flanking vertical terracotta stiles framing the cream frieze panel
            for sign in (-1, 1):
                x0, x1 = sorted((sign * (span_x - 0.16), sign * (span_x + 0.02)))
                bf.rect('檐下 · 楣板竖梃', x0, x1, -a_col - 0.10, -a_col - 0.060,
                        z_beam_mid - 0.003, z_frieze_top + 0.003, TERRA)
        else:
            bf.rect('檐下 · 正面实心楣板', -span_x - 0.02, span_x + 0.02,
                    -a_col - 0.100, -a_col + 0.085, z_beam_mid - 0.005, z_frieze_top + 0.005, TERRA)

        # Openwork carved timber fretwork (挂落) under lower entablature (z_fret_bot..z_beam_bot)
        fy0, fy1 = -a_col - 0.032, -a_col + 0.032
        fw = span_x - 0.005
        # Outer rectangular frame of fretwork
        bf.rect('挂落 · 上下边框', -fw, fw, fy0, fy1, z_beam_bot - 0.042, z_beam_bot + 0.002, WOOD_FRET)
        bf.rect('挂落 · 上下边框', -fw, fw, fy0, fy1, z_fret_bot, z_fret_bot + 0.042, WOOD_FRET)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * (fw - 0.042), sign * fw))
            bf.rect('挂落 · 侧边框', x0, x1, fy0, fy1, z_fret_bot + 0.04, z_beam_bot - 0.04, WOOD_FRET)
        # Twin intermediate horizontal rails dividing the fretwork into 3 horizontal bands (as in photo)
        z_r1 = z_fret_bot + 0.14
        z_r2 = z_fret_bot + 0.34
        for zr in (z_r1, z_r2):
            bf.rect('挂落 · 冰纹横棂', -fw + 0.038, fw - 0.038,
                    fy0 + 0.008, fy1 - 0.008, zr - 0.015, zr + 0.015, WOOD_FRET)
        # Middle geometric interlocking vertical stiles & stepped crossbars (套方步步锦纹)
        stiles = [-0.74, -0.52, -0.32, -0.10, 0.10, 0.32, 0.52, 0.74]
        for j, sx in enumerate(stiles):
            bf.rect('挂落 · 冰纹竖棂', sx - 0.014, sx + 0.014,
                    fy0 + 0.008, fy1 - 0.008, z_fret_bot + 0.038, z_beam_bot - 0.038, WOOD_FRET)
            if j < len(stiles) - 1:
                xmid = (sx + stiles[j + 1]) * 0.5
                segw = stiles[j + 1] - sx
                # Alternate inner stepped key-bars in upper, middle, lower bands
                if j % 2 == 0:
                    bf.rect('挂落 · 冰纹横棂', sx + 0.012, stiles[j + 1] - 0.012,
                            fy0 + 0.012, fy1 - 0.012, (z_r1 + z_r2) * 0.5 - 0.013,
                            (z_r1 + z_r2) * 0.5 + 0.013, WOOD_FRET)
                    bf.rect('挂落 · 冰纹竖棂', xmid - 0.012, xmid + 0.012,
                            fy0 + 0.012, fy1 - 0.012, z_r2 + 0.01, z_beam_bot - 0.038, WOOD_FRET)
                else:
                    bf.rect('挂落 · 冰纹竖棂', xmid - 0.012, xmid + 0.012,
                            fy0 + 0.012, fy1 - 0.012, z_r1 + 0.01, z_r2 - 0.01, WOOD_FRET)
                    bf.rect('挂落 · 冰纹横棂', sx + 0.012, stiles[j + 1] - 0.012,
                            fy0 + 0.012, fy1 - 0.012, (z_fret_bot + z_r1) * 0.5,
                            (z_fret_bot + z_r1) * 0.5 + 0.024, WOOD_FRET)
                # Decorative mini square ring motif in center band
                if j in (1, 3, 5) and segw > 0.16:
                    bf.rect('挂落 · 冰纹竖棂', xmid - 0.055, xmid + 0.055,
                            fy0 + 0.012, fy1 - 0.012, z_r1 + 0.055, z_r1 + 0.078, WOOD_FRET)

        # Stepped corner brackets (雀替) descending beside each column
        for sign in (-1, 1):
            for step_i, (dx_in, dz_drop) in enumerate(((0.22, 0.07), (0.14, 0.15), (0.07, 0.22))):
                x0, x1 = sorted((sign * fw, sign * (fw - dx_in)))
                bf.rect('雀替 · 阶梯牙子', x0, x1, fy0 + 0.006, fy1 - 0.006,
                        z_fret_bot - dz_drop, z_fret_bot - (0.0 if step_i == 0 else (0.07 if step_i == 1 else 0.15)) + 0.004,
                        WOOD_FRET)

    # Front Black-and-Gold Plaque (華瑞亭) mounted centered on North bay (k=0)
    # Photo shows plaque spanning ~1.22 m wide x 0.45 m tall over the entablature,
    # reading right-to-left: 華 (right, +X in bay0 -> Wait: let's double-check local +X!)
    # WAIT A SECOND! Check bay 0 coordinate signs:
    # Looking from North (-Y) toward South (+Y):
    # Our right hand points WEST (+X in local frame!).
    # Wait: check daoxiang_2.jpg!
    # In daoxiang_2.jpg (photographer stands North looking South):
    # Right side of photo = WEST (+X in local frame!), where 奮進華農 boulder sits!
    # In plaque_crop.png: 華 is on the RIGHT side (+X), 瑞 is in the CENTER (0), 亭 is on the LEFT (-X)!
    # EXACT MATCH!!
    plaque_y = -a_col - 0.155
    plaque_z = (z_beam_bot + z_frieze_top) * 0.5 + 0.02
    pw, ph, pt = 1.24, 0.46, 0.042
    # Main lacquered signboard & molded edge rim
    f.box('匾额 · 黑漆匾板', 0.0, plaque_y + pt * 0.5, plaque_z, pw, pt, ph, PLAQUE_BG)
    rim = 0.022
    for sz in (-1, 1):
        f.box('匾额 · 匾框', 0.0, plaque_y + pt * 0.35, plaque_z + sz * (ph * 0.5 + rim * 0.4),
              pw + rim * 2.0, pt + 0.016, rim, PLAQUE_RIM)
    for sx in (-1, 1):
        f.box('匾额 · 匾框', sx * (pw * 0.5 + rim * 0.4), plaque_y + pt * 0.35, plaque_z,
              rim, pt + 0.016, ph, PLAQUE_RIM)
    # Mounting cleats linking plaque back cleanly into entablature
    for sx in (-0.42, 0.42):
        f.rect('匾额 · 背托', sx - 0.04, sx + 0.04, plaque_y + pt - 0.004, -a_col - 0.095,
               plaque_z - 0.12, plaque_z + 0.12, PLAQUE_RIM)

    # 3D extruded gilded calligraphy 華 (right +X), 瑞 (center 0), 亭 (left -X)
    glyphs = json.loads((Path(__file__).resolve().parent / 'huarui_lettering.json').read_text(encoding='utf8'))
    for ch, gx in (('華', 0.34), ('瑞', 0.0), ('亭', -0.34)):
        _extrude_glyph(f, '匾额 · 金字' + ch, glyphs[ch], gx, plaque_y - 0.001,
                       plaque_z, 0.275, 0.015, GOLD)


def _lower_surface(u, v):
    """Doubly-curved Chinese octagonal lower roof point in bay frame (u in [-1,1], v in [0,1]).
    v=0 meets the octagonal clerestory drum; v=1 is the lower eave lip.
    Exact symmetry at u=+-1 guarantees seamless miter along all 8 hips."""
    a_top = (R_DRUM - 0.02) * COS8        # 1.848 m
    a_eave = 3.72                         # mid-bay eave overhang apothem (R_mid ~ 4.03 m)
    au = abs(u)
    a_eff = a_top + (a_eave - a_top) * v + 0.30 * (au ** 2.55) * (v ** 2.15)
    y = -a_eff
    x = u * a_eff * TAN8
    # Concave roof slope (举折) + dramatic corner upward curve (翼角起翘)
    z_top = DRUM_BOT_Z + 0.14             # 5.50 m
    z_drop = 1.14 * (0.40 * v + 0.60 * (v ** 1.65))
    z_lift = 0.62 * (au ** 2.45) * (v ** 2.05)
    z = z_top - z_drop + z_lift
    return (x, y, z)


def _surface_frame(fn, u, v):
    """Compute point, right tangent (du), down-slope tangent (dv), and outward normal.
    Uses clean centered/one-sided differences without clamping v>1 so extended eave tips
    keep exact outward-up normals."""
    eps = 1e-4
    p = fn(u, v)
    u_hi = min(1.0, u + eps)
    u_lo = max(-1.0, u - eps)
    pu = fn(u_hi, v)
    mu = fn(u_lo, v)
    pv = fn(u, v + eps)
    mv = fn(u, max(0.0, v - eps))
    du = (pu[0] - mu[0], pu[1] - mu[1], pu[2] - mu[2])
    dv = (pv[0] - mv[0], pv[1] - mv[1], pv[2] - mv[2])
    # du points roughly +X, dv points roughly -Y (outward & downward)
    # Outward-up normal = dv x du: (0,-1,0) x (1,0,0) = (0,0,+1) = UP!
    nx = dv[1] * du[2] - dv[2] * du[1]
    ny = dv[2] * du[0] - dv[0] * du[2]
    nz = dv[0] * du[1] - dv[1] * du[0]
    nl = hypot(nx, ny, nz)
    nvec = (nx / nl, ny / nl, nz / nl)
    vl = hypot(*dv)
    tvec = (dv[0] / vl, dv[1] / vl, dv[2] / vl)
    # Orthogonalize rvec to tvec and nvec so cross-section isn't sheared near corners
    rx = nvec[1] * tvec[2] - nvec[2] * tvec[1]
    ry = nvec[2] * tvec[0] - nvec[0] * tvec[2]
    rz = nvec[0] * tvec[1] - nvec[1] * tvec[0]
    rl = hypot(rx, ry, rz)
    rvec = (rx / rl, ry / rl, rz / rl)
    return p, rvec, tvec, nvec


def _oriented_prism_tri(f, name, pts_local, mat):
    """Add a closed triangular prism (verts 0,1,2 back; 3,4,5 front) oriented to strictly positive volume."""
    faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    o = pts_local[0]
    vol = 0.0
    for fc in faces:
        p0 = (pts_local[fc[0]][0] - o[0], pts_local[fc[0]][1] - o[1], pts_local[fc[0]][2] - o[2])
        for j in range(1, len(fc) - 1):
            p1 = (pts_local[fc[j]][0] - o[0], pts_local[fc[j]][1] - o[1], pts_local[fc[j]][2] - o[2])
            p2 = (pts_local[fc[j + 1]][0] - o[0], pts_local[fc[j + 1]][1] - o[1], pts_local[fc[j + 1]][2] - o[2])
            vol += (p0[0] * (p1[1] * p2[2] - p1[2] * p2[1])
                    + p0[1] * (p1[2] * p2[0] - p1[0] * p2[2])
                    + p0[2] * (p1[0] * p2[1] - p1[1] * p2[0]))
    if vol < 0:
        faces = [tuple(reversed(fc)) for fc in faces]
    f.m.mesh(name, [f.point(*p) for p in pts_local], faces, mat)


def _build_lower_roof(f):
    """Octagonal upturned lower roof: interior ceiling & exposed rafters, corner hip beams,
    splayed flying rafters, roof boarding, green pan-tile shell, 104 curved 3D barrel tile ribs,
    eave Wadang caps & Dishui drip-tiles, and 8 sweeping upturned hip ridges with horn tips."""
    a_col = R_COL * COS8
    h_col = R_COL * SIN8

    # 1. Interior octagonal ring ceiling & exposed soffit rafters (visible looking up in daoxiang_2.jpg)
    # Ring ceiling recessed inside the drum footprint with octagonal coffer molding
    f.slab('下檐 · 亭内平顶吊顶', _oct_ring(R_DRUM + 0.10), DRUM_BOT_Z - 0.16, DRUM_BOT_Z - 0.04, TERRA_DARK)
    f.slab('下檐 · 亭内藻井边线', _oct_ring(R_DRUM - 0.35), DRUM_BOT_Z - 0.22, DRUM_BOT_Z - 0.15, TERRA)
    f.slab('下檐 · 亭内藻井芯板', _oct_ring(R_DRUM - 0.52), DRUM_BOT_Z - 0.17, DRUM_BOT_Z - 0.12, CREAM)

    # 2. Eight bays of lower roof structure & glazed tiles
    nu, nv = 14, 10
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)

        # Exposed interior tie purlin + radiating interior rafters (between column ring and drum)
        bf.rect('下檐 · 内檐檩', -h_col + 0.04, h_col - 0.04,
                -a_col - 0.06, -a_col + 0.08, COL_TOP_Z - 0.02, COL_TOP_Z + 0.14, TERRA_DARK)
        # Chunky exposed rectangular rafters (檐椽 / 飞椽) protruding crisply beneath every bay eave
        n_raf = 11
        for j in range(n_raf):
            u = -0.82 + 1.64 * j / (n_raf - 1)
            p_in = _lower_surface(u, 0.08)
            p_out = _lower_surface(u, 1.015)
            # Deeply sculpted rafter tails creating the bold toothed rhythm in huarui_roof_crop.png
            p0 = (p_in[0], p_in[1], p_in[2] - 0.13)
            p1 = (p_out[0], p_out[1], p_out[2] - 0.135)
            bf.bar('下檐 · 檐椽飞椽', p0, p1, 0.078, 0.115, TERRA_DARK)

        # Splayed upturned corner flying rafters (翼角翘飞椽) fanning toward each hip corner
        for sign in (-1, 1):
            for s in range(3):
                u_tip = sign * (0.88 + 0.04 * s)
                p_in = _lower_surface(sign * 0.72, 0.42 + 0.10 * s)
                p_out = _lower_surface(u_tip, 1.015)
                bf.bar('下檐 · 翼角翘椽',
                       (p_in[0], p_in[1], p_in[2] - 0.13),
                       (p_out[0], p_out[1], p_out[2] - 0.125),
                       0.070, 0.100, TERRA_DARK)

        # Sculpted curved corner hip beam (老角梁 / 仔角梁) along the right hip seam (u = +1)
        hip_pts = []
        hip_r = []
        for s in range(9):
            t = s / 8.0
            p = _lower_surface(1.0, 0.05 + 0.99 * t)
            hip_pts.append((p[0], p[1], p[2] - 0.145))
            hip_r.append(0.090 - 0.022 * t)
        _swept_tube(bf, '下檐 · 老角梁', hip_pts, hip_r, TERRA_DARK, n=8)

        # Recessed eave fascia board (连檐) tucked right under roof boarding so rafter teeth project below
        fascia_top = []
        fascia_bot = []
        for j in range(nu + 1):
            u = -0.998 + 1.996 * j / nu
            p_b = _lower_surface(u, 0.94)
            p_f = _lower_surface(u, 1.005)
            fascia_top.append([(p_b[0], p_b[1], p_b[2] - 0.025), (p_f[0], p_f[1], p_f[2] - 0.025)])
            fascia_bot.append([(p_b[0], p_b[1], p_b[2] - 0.082), (p_f[0], p_f[1], p_f[2] - 0.082)])
        _shell_grid(bf, '下檐 · 连檐封板', fascia_top, fascia_bot, TERRA_DARK)

        # Continuous watertight roof boarding (望板) + green pan-tile bed (底瓦)
        board_top, board_bot = [], []
        pan_top, pan_bot = [], []
        for iv in range(nv + 1):
            v = iv / nv
            bt_row, bb_row, pt_row, pb_row = [], [], [], []
            for iu in range(nu + 1):
                u = -1.0 + 2.0 * iu / nu
                p, _, _, nvec = _surface_frame(_lower_surface, u, v)
                bt_row.append((p[0] - nvec[0] * 0.008, p[1] - nvec[1] * 0.008, p[2] - nvec[2] * 0.008))
                bb_row.append((p[0] - nvec[0] * 0.068, p[1] - nvec[1] * 0.068, p[2] - nvec[2] * 0.068))
                pt_row.append((p[0] + nvec[0] * 0.028, p[1] + nvec[1] * 0.028, p[2] + nvec[2] * 0.028))
                pb_row.append((p[0] - nvec[0] * 0.006, p[1] - nvec[1] * 0.006, p[2] - nvec[2] * 0.006))
            board_top.append(bt_row)
            board_bot.append(bb_row)
            pan_top.append(pt_row)
            pan_bot.append(pb_row)
        _shell_grid(bf, '下檐 · 屋面望板', board_top, board_bot, TERRA_DARK)
        _shell_grid(bf, '下檐 · 绿釉底瓦面', pan_top, pan_bot, JADE_PAN)

        # 13 curved 3D green-glazed barrel tile ribs (筒瓦垄) + round Wadang caps + Dishui drip-tiles
        n_ribs = 13
        for r_idx in range(n_ribs):
            u_rib = -0.90 + 1.80 * r_idx / (n_ribs - 1)
            stations = []
            for iv in range(11):
                v = 0.015 + 1.005 * iv / 10.0
                p, rvec, tvec, nvec = _surface_frame(_lower_surface, u_rib, v)
                # Slightly elevate above pan bed so cylindrical barrel ribs read sharply
                p_lift = (p[0] + nvec[0] * 0.024, p[1] + nvec[1] * 0.024, p[2] + nvec[2] * 0.024)
                # Taper width subtly toward narrower upper drum end so ribs never crowd
                sr = 0.72 + 0.28 * v
                stations.append((p_lift, rvec, nvec, sr))
            _curved_arch_rib(bf, '下檐 · 曲面琉璃筒瓦', stations, 0.062, 0.060, JADE_TILE, segs=6)

            # Circular glazed Wadang end-cap (瓦当) seated coaxial at eave tip of every barrel tile
            p_end, rvec, tvec, nvec = _surface_frame(_lower_surface, u_rib, 1.015)
            w_back = (p_end[0] + nvec[0] * 0.032 - tvec[0] * 0.015,
                      p_end[1] + nvec[1] * 0.032 - tvec[1] * 0.015,
                      p_end[2] + nvec[2] * 0.032 - tvec[2] * 0.015)
            w_front = (p_end[0] + nvec[0] * 0.032 + tvec[0] * 0.024,
                       p_end[1] + nvec[1] * 0.032 + tvec[1] * 0.024,
                       p_end[2] + nvec[2] * 0.032 + tvec[2] * 0.024)
            bf.rod('下檐 · 绿釉瓦当', w_back, w_front, 0.058, JADE_TILE, n=10)

            # Triangular Ruyi Dishui drip-tile (如意滴水) hanging DOWNWARD between adjacent barrel ribs
            if r_idx < n_ribs - 1:
                u_mid = u_rib + 1.80 / (n_ribs - 1) * 0.5
                p_d, rv, tv, nv_d = _surface_frame(_lower_surface, u_mid, 1.012)
                w_d = 0.054
                h_d = 0.068
                t_d = 0.020
                d_local = []
                for sign_t in (-0.5, 0.5):
                    off_t = sign_t * t_d
                    for du_l, dn_l in ((-w_d, 0.012), (w_d, 0.012), (0.0, -h_d)):
                        d_local.append((
                            p_d[0] + rv[0] * du_l + nv_d[0] * dn_l + tv[0] * off_t,
                            p_d[1] + rv[1] * du_l + nv_d[1] * dn_l + tv[1] * off_t,
                            p_d[2] + rv[2] * du_l + nv_d[2] * dn_l + tv[2] * off_t,
                        ))
                _oriented_prism_tri(bf, '下檐 · 绿釉滴水', d_local, JADE_PAN)

        # Sweeping upturned hip ridge (垂脊) + dramatic curved horn finial along right hip seam (u = +1)
        ridge_pts = []
        ridge_r = []
        for s in range(13):
            t = s / 12.0
            p, _, _, nvec = _surface_frame(_lower_surface, 1.0, 0.01 + 1.01 * t)
            ridge_pts.append((p[0] + nvec[0] * 0.072, p[1] + nvec[1] * 0.072, p[2] + nvec[2] * 0.072))
            ridge_r.append(0.088 - 0.014 * t)
        # Extend gracefully upward into the recurved corner horn tip (翘角脊吻, matching photo!)
        p_tip = ridge_pts[-1]
        hx, hy = SIN8, -COS8  # unit outward direction along right hip diagonal
        for j in range(1, 6):
            tt = j / 5.0
            dr_out = 0.24 * tt - 0.14 * (tt ** 2.6)
            dz_up = 0.36 * (tt ** 1.45)
            ridge_pts.append((p_tip[0] + hx * dr_out, p_tip[1] + hy * dr_out, p_tip[2] + dz_up))
            ridge_r.append(0.070 * (1.0 - 0.72 * tt) + 0.014)
        _swept_tube(bf, '下檐 · 绿釉垂脊与翘角', ridge_pts, ridge_r, JADE_TILE, n=8)

        # Prominent stepped green-glazed horizontal coping ridge (鼓座围脊) visible below clerestory windows
        p_l = _lower_surface(-0.99, 0.0)
        p_r = _lower_surface(0.99, 0.0)
        bf.bar('下檐 · 鼓座围脊', (p_l[0], p_l[1], p_l[2] + 0.055),
               (p_r[0], p_r[1], p_r[2] + 0.055), 0.14, 0.14, JADE_PAN)
        bf.bar('下檐 · 鼓座围脊盖瓦', (p_l[0], p_l[1] - 0.015, p_l[2] + 0.145),
               (p_r[0], p_r[1] - 0.015, p_r[2] + 0.145), 0.11, 0.065, JADE_TILE)


def _build_upper_drum(f):
    """Octagonal terracotta clerestory drum (重檐鼓座) with 8 recessed openwork
    three-medallion floral-coin lattice windows (三联铜钱海棠花窗)."""
    a_d = R_DRUM * COS8
    h_d = R_DRUM * SIN8
    win_z0 = DRUM_BOT_Z + 0.34
    win_z1 = DRUM_TOP_Z - 0.18
    win_hw = 0.54

    # Inner dark core octagonal box backing all 8 openwork windows so they read deep & crisp
    f.slab('鼓座 · 窗后暗影芯体', _oct_ring(R_DRUM - 0.18), DRUM_BOT_Z - 0.05, DRUM_TOP_Z + 0.04, SHADOW_DARK)

    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        # Solid wall below window (spandrel), above window (lintel), and corner piers
        bf.rect('鼓座 · 抹灰墙裙', -h_d, h_d, -a_d - 0.02, -a_d + 0.16,
                DRUM_BOT_Z - 0.06, win_z0, TERRA)
        bf.rect('鼓座 · 抹灰上檐墙', -h_d, h_d, -a_d - 0.02, -a_d + 0.16,
                win_z1, DRUM_TOP_Z + 0.04, TERRA)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * win_hw, sign * h_d))
            bf.rect('鼓座 · 转角墙柱', x0, x1, -a_d - 0.02, -a_d + 0.16,
                    win_z0 - 0.005, win_z1 + 0.005, TERRA)
        # Subtle molded window sill & head trim
        bf.rect('鼓座 · 窗台压线', -win_hw - 0.04, win_hw + 0.04,
                -a_d - 0.045, -a_d + 0.04, win_z0 - 0.035, win_z0 + 0.005, TERRA)

        # Openwork 3-medallion floral-coin lattice (三联海棠铜钱花窗, directly visible in huarui_roof_crop.png)
        fy = -a_d + 0.045
        cell_w = (2.0 * win_hw) / 3.0
        cell_h = win_z1 - win_z0
        zc = (win_z0 + win_z1) * 0.5
        # Outer window frame
        bf.rect('鼓座 · 花窗外框', -win_hw, win_hw, fy - 0.028, fy + 0.028, win_z0, win_z0 + 0.028, WOOD_FRET)
        bf.rect('鼓座 · 花窗外框', -win_hw, win_hw, fy - 0.028, fy + 0.028, win_z1 - 0.028, win_z1, WOOD_FRET)
        for j in range(4):
            mx = -win_hw + j * cell_w
            bf.rect('鼓座 · 花窗竖框', mx - 0.015, mx + 0.015, fy - 0.028, fy + 0.028,
                    win_z0 + 0.022, win_z1 - 0.022, WOOD_FRET)
        # Inside each of the 3 cells: circular ring + diagonal floral petals + central coin square
        rad = min(cell_w, cell_h) * 0.37
        for j in range(3):
            cx = -win_hw + (j + 0.5) * cell_w
            # 12-segment 3D circular medallion ring
            ring_pts = [(cx + rad * cos(i * tau / 12.0), fy, zc + rad * sin(i * tau / 12.0)) for i in range(13)]
            _swept_tube(bf, '鼓座 · 花窗圆环', ring_pts, [0.014] * 13, WOOD_FRET, n=6)
            # 4 diagonal curved/straight spokes from corners through ring to center hub
            for sx in (-1, 1):
                for sz in (-1, 1):
                    bf.bar('鼓座 · 花窗棂条',
                           (cx + sx * 0.032, fy, zc + sz * 0.032),
                           (cx + sx * (cell_w * 0.44), fy, zc + sz * (cell_h * 0.42)),
                           0.018, 0.026, WOOD_FRET)
            # Central openwork square coin hub
            for sz in (-1, 1):
                bf.box('鼓座 · 花窗方心', cx, fy, zc + sz * 0.038, 0.095, 0.028, 0.018, WOOD_FRET)
            for sx in (-1, 1):
                bf.box('鼓座 · 花窗方心', cx + sx * 0.038, fy, zc, 0.018, 0.028, 0.095, WOOD_FRET)


def _upper_profile(t):
    """Radial profile (r, z) of the circular conical upper roof for t in [0, 1] (apex -> eave)."""
    r = 0.20 + (R_UP_EAVE - 0.20) * t
    # Graceful concave pagoda curve matching huarui_roof_crop.png
    z = UP_APEX_Z - (UP_APEX_Z - UP_EAVE_Z) * (0.36 * t + 0.64 * (t ** 1.55))
    return r, z


def _build_upper_circular_roof(f):
    """Circular conical upper roof (上檐圆攒尖绿琉璃瓦顶):
    overhanging circular dark-terracotta soffit, 48 radial curved green barrel tile ribs,
    48 circular Wadang caps + 48 Dishui drip-tiles, and glazed jade-green gourd apex finial."""
    n_seg = 48

    # 1. Circular overhanging soffit & eave fascia (dark terracotta-brown, visible in huarui_roof_crop.png)
    soffit_prof = []
    # Trace closed cross-section from inner drum junction -> outer soffit lip -> top slope -> back to apex
    # Build two separate closed shells: soffit boarding below, green pan-tile shell above!
    nr_s = 7
    s_top, s_bot = [], []
    p_top, p_bot = [], []
    # Make closed annular shells using n_seg radial slices built cleanly via _turned!
    # Wait: _turned builds a solid of revolution with flat top/bottom caps. For hollow-center or cone shells,
    # building a closed solid of revolution from r=0.05..R_UP_EAVE is SUPER clean, watertight, and zero-seam!
    # Let's build:
    # (a) Terracotta soffit & molded eave fascia cone (deep dark red-brown, matching huarui_roof_crop.png)
    soffit_rev = [
        (0.18, DRUM_TOP_Z - 0.06),
        (R_DRUM - 0.04, DRUM_TOP_Z - 0.06),
        (R_DRUM + 0.08, DRUM_TOP_Z - 0.01),
        (R_UP_EAVE - 0.10, UP_EAVE_Z - 0.095),
        (R_UP_EAVE - 0.02, UP_EAVE_Z - 0.115),
        (R_UP_EAVE + 0.03, UP_EAVE_Z - 0.095),
        (R_UP_EAVE + 0.03, UP_EAVE_Z - 0.008),
        (R_DRUM + 0.20, UP_EAVE_Z + 0.36),
        (0.18, UP_APEX_Z - 0.10),
    ]
    _turned(f, '上檐 · 圆形檐底望板', (0.0, 0.0), soffit_rev, TERRA_DARK, n=n_seg)

    # (b) Glazed green concave conical pan-tile roof shell (solid of revolution)
    pan_rev = [(0.16, UP_APEX_Z - 0.08), (R_UP_EAVE - 0.02, UP_EAVE_Z - 0.006)]
    for j in range(10, -1, -1):
        t = j / 10.0
        r, z = _upper_profile(t)
        pan_rev.append((r + 0.015, z + 0.026))
    _turned(f, '上檐 · 圆攒尖底瓦面', (0.0, 0.0), pan_rev, JADE_PAN, n=n_seg)

    # (c) 48 radial curved 3D green-glazed barrel tile ribs + 48 circular Wadang caps + 48 Dishui drip-tiles
    for i in range(n_seg):
        ang = i * tau / n_seg
        ca, sa = cos(ang), sin(ang)
        rvec = (sa, -ca, 0.0)
        stations = []
        for j in range(10):
            t = 0.04 + 0.975 * j / 9.0
            r, z = _upper_profile(t)
            r2, z2 = _upper_profile(t + 0.01)
            r1, z1 = _upper_profile(max(0.0, t - 0.01))
            dr, dz = r2 - r1, z2 - z1
            dl = hypot(dr, dz)
            nr_c, nz_c = -dz / dl, dr / dl
            uvec = (nr_c * ca, nr_c * sa, nz_c)
            p = (r * ca + uvec[0] * 0.022, r * sa + uvec[1] * 0.022, z + uvec[2] * 0.022)
            sr = 0.28 + 0.72 * t
            stations.append((p, rvec, uvec, sr))
        _curved_arch_rib(f, '上檐 · 放射琉璃筒瓦', stations, 0.060, 0.056, JADE_TILE, segs=6)

        # Circular Wadang eave end-cap (瓦当) seated flush coaxial on every radial barrel rib
        r_e, z_e = _upper_profile(1.015)
        r_p, z_p = _upper_profile(0.985)
        dr, dz = r_e - r_p, z_e - z_p
        dl = hypot(dr, dz)
        tr, tz = dr / dl, dz / dl
        nr_c, nz_c = -tz, tr
        uvec = (nr_c * ca, nr_c * sa, nz_c)
        tvec = (tr * ca, tr * sa, tz)
        w0 = (r_e * ca + uvec[0] * 0.028 - tvec[0] * 0.016,
              r_e * sa + uvec[1] * 0.028 - tvec[1] * 0.016,
              z_e + uvec[2] * 0.028 - tvec[2] * 0.016)
        w1 = (r_e * ca + uvec[0] * 0.028 + tvec[0] * 0.024,
              r_e * sa + uvec[1] * 0.028 + tvec[1] * 0.024,
              z_e + uvec[2] * 0.028 + tvec[2] * 0.024)
        f.rod('上檐 · 绿釉瓦当', w0, w1, 0.055, JADE_TILE, n=10)

        # Alternating Dishui drip-tile (如意滴水) hanging cleanly downward between ribs i and i+1
        ang_m = (i + 0.5) * tau / n_seg
        cm, sm = cos(ang_m), sin(ang_m)
        rv_m = (sm, -cm, 0.0)
        uv_m = (nr_c * cm, nr_c * sm, nz_c)
        tv_m = (tr * cm, tr * sm, tz)
        pm = (r_e * cm, r_e * sm, z_e)
        d_local = []
        for sign_t in (-0.5, 0.5):
            ot = sign_t * 0.020
            for du_l, dn_l in ((-0.052, 0.010), (0.052, 0.010), (0.0, -0.068)):
                d_local.append((
                    pm[0] + rv_m[0] * du_l + uv_m[0] * dn_l + tv_m[0] * ot,
                    pm[1] + rv_m[1] * du_l + uv_m[1] * dn_l + tv_m[1] * ot,
                    pm[2] + rv_m[2] * du_l + uv_m[2] * dn_l + tv_m[2] * ot,
                ))
        _oriented_prism_tri(f, '上檐 · 绿釉滴水', d_local, JADE_PAN)

    # (d) Tall dark-emerald glazed lotus-urn apex finial (广口宝瓶宝顶, matching huarui_roof_crop.png)
    z0 = UP_APEX_Z - 0.04
    finial_prof = [
        (0.34, z0),
        (0.34, z0 + 0.055),
        (0.26, z0 + 0.10),
        (0.18, z0 + 0.14),
        (0.135, z0 + 0.18),
        (0.155, z0 + 0.22),
        (0.112, z0 + 0.27),
        (0.120, z0 + 0.34),
        (0.155, z0 + 0.44),
        (0.192, z0 + 0.55),
        (0.198, z0 + 0.64),
        (0.175, z0 + 0.70),
        (0.115, z0 + 0.735),
        (0.035, z0 + 0.752),
        (0.008, z0 + 0.758),
    ]
    _turned(f, '上檐 · 绿釉葫芦宝顶', (0.0, 0.0), finial_prof, JADE_FINIAL, n=28)


def _build_landscape_boulder(f):
    """Weathered upright blocky red-ochre landscape monolith (景石, right/west of north steps in
    daoxiang_2.jpg & boulder_crop.png) with flat-chiseled front face, stepped left shoulder,
    blunt rounded crest, 3D gilded vertical calligraphy 奮進華農, and engraved seal chop."""
    bx, by = 3.85, -3.55
    # Local R78 terrain under boulder is z_rel ~ +0.31 m; bury base cleanly to -0.25 m
    bz0 = -0.25
    bz1 = 2.25    # ~1.94 m proud above local lawn slope, matching boulder_crop.png

    # Blocky upright sculpted monolith with stepped shoulders and blunt crest (NOT a pointed cone)
    n_u, n_v = 24, 16
    pts = []
    p_bot = f.point(bx, by, bz0)
    p_top = f.point(bx - 0.10, by + 0.02, bz1)
    pts.append(p_bot)
    for iv in range(1, n_v):
        t = iv / n_v  # 0=buried bottom, 1=top crest
        z = bz0 + (bz1 - bz0) * t
        # Broad blocky slab profile staying wide through t=0.82, then stepped blunt crest
        if t < 0.80:
            base_w = 0.64 * (1.0 - 0.08 * t + 0.05 * sin(t * pi))
            base_d = 0.38 * (1.0 - 0.08 * t)
        else:
            s_top = (t - 0.80) / 0.20  # 0..1 across top cap
            cap = (1.0 - s_top ** 2.4) ** 0.55
            base_w = 0.60 * max(0.12, cap)
            base_d = 0.35 * max(0.12, cap)
        # Slight leftward lean & narrower upper crest shifted slightly toward -X (matching boulder_crop.png)
        cx = bx - 0.10 * (t ** 1.8)
        cy = by
        for iu in range(n_u):
            ang = iu * tau / n_u
            ca, sa = cos(ang), sin(ang)
            # Squared-off slab cross section (superellipse exponent) so sides read chunky & flat-planed
            sq = 1.0 / ((abs(ca) ** 2.8 + abs(sa) ** 2.8) ** (1.0 / 2.8))
            # Stepped right shoulder drop above t=0.72 on +X side (matching boulder_crop.png!)
            shoulder = 1.0
            if ca > 0.2 and t > 0.68:
                shoulder = 1.0 - 0.26 * ca * min(1.0, (t - 0.68) / 0.18)
            # Flat-chiseled vertical north face (sa < -0.35) for clean vertical engraving
            flat = 0.78 if sa < -0.25 else 1.0
            rough = (1.0
                     + 0.065 * sin(3.0 * ang + 3.8 * t)
                     + 0.045 * cos(5.0 * ang - 5.4 * t)
                     + 0.025 * sin(7.0 * ang + 8.1 * t))
            if sa < -0.45 and 0.18 < t < 0.84:
                rough = 0.96 + 0.012 * sin(3.0 * ang + 3.0 * t)
            rx = base_w * sq * shoulder * rough
            ry = base_d * sq * flat * rough
            pts.append(f.point(cx + rx * ca, cy + ry * sa, z))
    pts.append(p_top)
    top_idx = len(pts) - 1

    faces = []
    for iu in range(n_u):
        j = (iu + 1) % n_u
        faces.append((0, 1 + j, 1 + iu))
    for iv in range(n_v - 2):
        r0 = 1 + iv * n_u
        r1 = 1 + (iv + 1) * n_u
        for iu in range(n_u):
            j = (iu + 1) % n_u
            faces.append((r0 + iu, r0 + j, r1 + j, r1 + iu))
    last_r = 1 + (n_v - 2) * n_u
    for iu in range(n_u):
        j = (iu + 1) % n_u
        faces.append((last_r + iu, last_r + j, top_idx))
    f.m.mesh('景石 · 奋进石', pts, faces, BOULDER)

    # Vertical gilded calligraphy 奮進華農 cleanly proud above local +0.31 m lawn
    glyphs = json.loads((Path(__file__).resolve().parent / 'huarui_lettering.json').read_text(encoding='utf8'))
    for ch, gx_off, gz in (('奮', -0.07, 1.76), ('進', -0.04, 1.46),
                           ('華', 0.00, 1.16), ('農', 0.03, 0.86)):
        _extrude_glyph(f, '景石 · 金字' + ch, glyphs[ch], bx + gx_off, by - 0.275,
                       gz, 0.220, 0.022, GOLD)
    # Small engraved square seal chop to lower-left of 華 (matching boulder_crop.png)
    f.box('景石 · 落款印章', bx - 0.21, by - 0.280, 1.07, 0.070, 0.018, 0.070, SEAL_RED)


def huarui(m):
    m.site(SITE, TITLE, ANCHOR, pad=ID)
    f = huarui_frame(m)
    _build_plinth_and_stairs(f)
    _build_columns_and_benches(f)
    _build_entablature_and_plaque(f)
    _build_lower_roof(f)
    _build_upper_drum(f)
    _build_upper_circular_roof(f)
    _build_landscape_boulder(f)


def build(m):
    huarui(m)
