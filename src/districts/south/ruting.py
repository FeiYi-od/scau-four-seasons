# SPDX-License-Identifier: MIT
"""Wushan South District / NQ-024 Ru Pavilion (儒亭, OSM way/693481410, formerly '湿地水亭').

Standalone editable geometry replacing the 440-vertex generic placeholder in R74.4.
Located on the south-side mid-lake island of Poyang Lake Wetland Park (OSM pond 4273052 hole 0),
donated in Dec 2013 by Guangzhou Borch Machinery Co., Ltd., echoing Ruyuan & the Confucius
statue on the north bank. Local metre frame centered on the R74.4 parcel anchor
(-357.8465, -453.6885), pad Z = -5.1300 m, front entrance facing NNE (+6.9 deg east of north)
perpendicular to the north lakeside walkway and toward Ruyuan across Poyang Lake.
All heights are relative to the R74.4 parcel pad. Pure Python stdlib only.
See ruting.md for photographic references, fitted dimensions, R74.4 bridge conflict, and estimates.
"""
from __future__ import annotations
import json
from math import cos, hypot, pi, radians, sin, tan, tau
from pathlib import Path

ID = '693481410'
SITE = 'south-ruting'
TITLE = '儒亭 · 鄱阳湖南岸重檐八角水亭'
ANCHOR = (-357.8465, -453.6885)
PAD_Z = -5.1300
# Local -Y faces NNE (+6.9 deg east of North) across Poyang Lake toward Ruyuan & Confucius statue,
# perpendicular to the lakeside walkway segment (-360.67, -451.44) -> (-351.75, -452.52).
# Local +X faces WNW (right hand when facing the front plaque: 儒 on +X right, 亭 on -X left).
YAW = pi - radians(6.9)

# Swatch palette calibrated from scau.edu.cn Poyang Lake photo, hnxb.scau.edu.cn macro closeup
# (2022-09-30 p.4), and 2024 oliteahouse photo (dressed further by south/materials.py in Cycles).
GRANITE_CURB = '#7E868C'   # Medium cool-grey flamed granite plinth curb blocks
GRANITE_DARK = '#5C6368'   # Recessed curb mortar joints, buried foundation & apron edging
BORDER_STONE = '#C5C6C2'   # Pale light-grey stone perimeter floor border inside granite curb
FLOOR_TILE = '#C8B09A'     # Warm buff-terracotta square ceramic pavilion floor pavers
GRAVEL_APRON = '#989B98'   # Compact crushed-pebble island courtyard apron around plinth
WHITE_STONE = '#DDD9D0'    # Turned drum column bases & 7-sided curved white Meirenkao benches
BURGUNDY = '#6E2A2D'       # Deep burgundy / oxblood-red painted concrete columns, beams & drum
BURGUNDY_DARK = '#542022'  # Slightly deeper burgundy-red recessed framing & interior tie-beams
PLASTER_WHITE = '#E0DCD0'  # Smooth warm off-white plaster eaves soffits, corner beams & friezes
CELADON = '#648877'        # Patinated antique celadon-green fretwork (挂落), brackets & drum grilles
CELADON_DARK = '#48685A'   # Recessed shadow face of carved celadon brackets
PLAQUE_BG = '#3A291C'      # Deep warm bronze-walnut satin-lacquered wooden plaque board
PLAQUE_RIM = '#483424'     # Subtle dark bronze-wood beveled plaque edge & cleats
GOLD = '#CFA23B'           # Brushed gold-leaf 3D running-script calligraphy (儒亭)
SEAL_RED = '#82342A'       # Two stacked small incised square seal chops at left edge of plaque
JADE_TILE = '#296050'      # Deep emerald-jade glazed barrel roof tiles & upturned ridges
JADE_PAN = '#1D4A3E'       # Darker jade-green glazed pan-tile valleys, drips & drum skirt
JADE_FINIAL = '#1D5248'    # Glossy dark jade-teal glazed slender pillar finial (宝顶)
STEEL_ROD = '#4B5054'      # Slender vertical metallic lightning rod rising from apex finial
SHADOW_DARK = '#151413'    # Deep recessed shadow core behind clerestory openwork drum windows

# Primary structural dimensions (metres relative to PAD_Z = -5.1300 m).
# Calibrated jointly from OSM 693481410 (area 50.96 m^2), R74.4 placeholder (R_COL=3.188 m,
# R_PLINTH=3.933 m), R78 island terrain (-5.195 m south .. -5.395 m north), and human-scale photos.
SKIRT_Z = -1.00            # Buried foundation bottom (world Z = -6.130 m, matches R74.4 base)
APRON_Z = -0.055           # Compact gravel courtyard apron top (world Z = -5.185 m, clean above -5.195 m lawn)
DECK_Z = 0.145             # Pavilion tile floor top (world Z = -4.985 m; crisp 0.20 m single step)
R_APRON = 4.48             # Outer radius of compact octagonal pebble apron (water starts at 5.29 m)
R_PLINTH = 4.00            # Octagonal granite step circumradius (area 45.25 m^2)
R_COL = 3.22               # Octagon circumradius of 8 burgundy column centers
COL_R_BOT = 0.156          # Column shaft radius above white drum base
COL_R_TOP = 0.144          # Column shaft radius at capital (subtle entasis)
COL_BASE_H = 0.24          # Height of turned pale-stone circular drum column base
COL_TOP_Z = DECK_Z + 4.22  # Top of burgundy columns meeting smooth white eaves soffit
R_DRUM = 2.00              # Circumradius of octagonal upper burgundy clerestory drum
DRUM_BOT_Z = DECK_Z + 5.14
DRUM_TOP_Z = DECK_Z + 6.18
R_UP_EAVE = 3.12           # Radius of circular upper overhanging white soffit & green roof eave
UP_EAVE_Z = DECK_Z + 5.84
UP_APEX_Z = DECK_Z + 7.22
FINIAL_TOP_Z = DECK_Z + 7.92  # Apex of glazed pillar finial (world Z +2.91 m; +8.13 m above apron)
ROD_TOP_Z = DECK_Z + 8.48     # Tip of slender vertical lightning rod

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


def ruting_frame(m):
    return Frame(m, ANCHOR, YAW)


def _oct_ring(r):
    """Regular octagon vertices with flat faces perpendicular to local +-X, +-Y and +-45 deg."""
    return [(r * cos(-3.0 * pi / 8.0 + k * pi / 4.0),
             r * sin(-3.0 * pi / 8.0 + k * pi / 4.0)) for k in range(8)]


def _ensure_positive_volume(pts, faces):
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
        return [tuple(reversed(fc)) for fc in faces]
    return faces


def _turned(f, name, center_xy, profile, mat, n=24, phase=0.0):
    """Closed solid of revolution around vertical axis at center_xy."""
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
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _annular_turned(f, name, center_xy, loop_profile, mat, n=8, phase=0.0):
    """Closed hollow-center toroidal/annular solid of revolution (no center caps).
    loop_profile is a closed loop of [(r, z), ...] stations ordered around the cross section."""
    cx, cy = center_xy
    m = len(loop_profile)
    pts = []
    for r, z in loop_profile:
        for i in range(n):
            a = phase + i * tau / n
            pts.append(f.point(cx + r * cos(a), cy + r * sin(a), z))
    faces = []
    for row in range(m):
        b0 = row * n
        b1 = ((row + 1) % m) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((b0 + i, b0 + j, b1 + j, b1 + i))
    faces = _ensure_positive_volume(pts, faces)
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
    b_vec = (0.0, 0.0, 1.0) if abs(tangents[0][2]) < 0.85 else (1.0, 0.0, 0.0)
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
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _curved_arch_rib(f, name, stations, rx, rz, mat, segs=6):
    """Closed solid semi-cylindrical barrel tile rib riding along a 3D spine."""
    ring_uv = [(cos(pi * (1.0 - j / segs)), sin(pi * (1.0 - j / segs))) for j in range(segs + 1)]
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
    faces = [tuple(range(m))]
    for i in range(len(stations) - 1):
        s0 = i * m
        s1 = (i + 1) * m
        for k in range(m):
            h = (k + 1) % m
            faces.append((s0 + k, s1 + k, s1 + h, s0 + h))
    last = (len(stations) - 1) * m
    faces.append(tuple(reversed(range(last, last + m))))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _shell_grid(f, name, top_grid, bot_grid, mat):
    """Closed solid shell between two matching (nr x nc) grids of 3D points."""
    nr = len(top_grid)
    nc = len(top_grid[0])
    pts_local = [top_grid[r][c] for r in range(nr) for c in range(nc)]
    pts_local += [bot_grid[r][c] for r in range(nr) for c in range(nc)]
    off = nr * nc
    faces = []
    for r in range(nr - 1):
        for c in range(nc - 1):
            a = r * nc + c
            b = a + 1
            d = (r + 1) * nc + c
            e = d + 1
            faces.append((a, d, e, b))
            faces.append((off + a, off + b, off + e, off + d))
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
    pts = [f.point(*p) for p in pts_local]
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _oriented_prism_tri(f, name, pts_local, mat):
    """Closed triangular prism (verts 0,1,2 back; 3,4,5 front) oriented to strictly positive volume."""
    faces = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    pts = [f.point(*p) for p in pts_local]
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _extrude_xz_polygon(f, name, poly_xz, y0, y1, mat):
    """Extrude a 2D polygon in bay (X, Z) from y0 (front) to y1 (back) as a closed positive solid."""
    shape = list(poly_xz)
    if sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(shape, shape[1:] + shape[:1])) < 0:
        shape.reverse()
    n = len(shape)
    pts = [f.point(x, y0, z) for x, z in shape] + [f.point(x, y1, z) for x, z in shape]
    tris = list(_triangulate(shape))
    faces = [(a, b, c) for a, b, c in tris] + [(n + c, n + b, n + a) for a, b, c in tris]
    faces += [(j, n + j, n + (j + 1) % n, (j + 1) % n) for j in range(n)]
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _extrude_glyph(f, name, glyph, x0, y0, z0, size, depth, mat, tilt=0.0):
    """Extrude a triangulated 2D glyph from ruting_lettering.json into a closed 3D solid.
    Faces local -Y (outward from plaque), tilted top-forward by tilt radians."""
    pts2 = glyph['points']
    tris = glyph['faces']
    edges = glyph['edges']
    n = len(pts2)
    ct, st = cos(tilt), sin(tilt)

    def place(gx, gz, dy):
        # Tilt > 0 pitches the top (+gz) forward toward -Y so plaque reads downward from below.
        lx = x0 + gx * size
        ly = y0 + dy * ct - gz * size * st
        lz = z0 + gz * size * ct + dy * st
        return f.point(lx, ly, lz)

    front = [place(u, v, -depth) for u, v in pts2]
    back = [place(u, v, 0.0) for u, v in pts2]
    pts = front + back
    faces = [(a, b, c) for a, b, c in tris]
    faces += [(n + c, n + b, n + a) for a, b, c in tris]
    for a, b in edges:
        faces.append((a, n + a, n + b, b))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _build_plinth_and_floor(f):
    """Low single-step octagonal granite plinth, pale stone border apron, warm buff square floor
    tiles (0.42 m grid matching olitea_ruting.jpg), and compact crushed-gravel island apron
    grounded cleanly on the R78 Poyang Lake island terrain (south -5.19 m .. north -5.39 m)."""
    # 1. Compact octagonal crushed-gravel island courtyard apron with jointed granite retaining edging
    f.slab('台基 · 散水埋地基层', _oct_ring(R_APRON - 0.02), SKIRT_Z + 0.15, APRON_Z - 0.04, GRANITE_DARK)
    f.slab('台基 · 砾石散水坪', _oct_ring(R_APRON - 0.04), APRON_Z - 0.06, APRON_Z, GRAVEL_APRON)
    ap_a = R_APRON * COS8
    ap_h = R_APRON * SIN8
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        xs = [(-ap_h + 0.015) + j * (2.0 * (ap_h - 0.015)) / 5.0 for j in range(6)]
        for j in range(5):
            bf.rect('台基 · 散水收边石', xs[j] + 0.004, xs[j + 1] - 0.004,
                    -ap_a - 0.06, -ap_a + 0.06, SKIRT_Z + 0.15, APRON_Z + 0.004, GRANITE_CURB)

    # 2. Deeply buried octagonal foundation core
    f.slab('台基 · 埋地基座', _oct_ring(R_PLINTH - 0.04), SKIRT_Z, DECK_Z - 0.03, GRANITE_DARK)

    # 3. Jointed medium cool-grey flamed granite perimeter step blocks on all 8 sides
    apothem = R_PLINTH * COS8
    half_side = R_PLINTH * SIN8
    n_blocks = 5
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        xs = [(-half_side + 0.015) + j * (2.0 * (half_side - 0.015)) / n_blocks for j in range(n_blocks + 1)]
        for j in range(n_blocks):
            bf.rect('台基 · 灰花岗岩压边条石',
                    xs[j] + 0.004, xs[j + 1] - 0.004,
                    -apothem - 0.02, -apothem + 0.16,
                    APRON_Z - 0.03, DECK_Z - 0.004, GRANITE_CURB)

    # 4. Pale light-grey stone perimeter floor border inside granite curb (matches poyang1_base.png)
    f.slab('台基 · 浅灰石边带', _oct_ring(R_PLINTH - 0.09), DECK_Z - 0.032, DECK_Z - 0.004, BORDER_STONE)
    # Recessed grout bed beneath warm buff ceramic floor tiles
    inner_r = R_PLINTH - 0.44
    f.slab('台基 · 亭心地坪基层', _oct_ring(inner_r), DECK_Z - 0.012, DECK_Z - 0.004, GRANITE_DARK)

    # 5. Individual warm buff-terracotta square floor tiles (~0.42 m grid, ~6.5 tiles across opening)
    tile_sz = 0.42
    gap = 0.0045
    inner_a = (inner_r - 0.03) * COS8
    for ix in range(-9, 10):
        for iy in range(-9, 10):
            cx, cy = ix * tile_sz, iy * tile_sz
            x0, x1 = cx - tile_sz * 0.5 + gap, cx + tile_sz * 0.5 - gap
            y0, y1 = cy - tile_sz * 0.5 + gap, cy + tile_sz * 0.5 - gap
            corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
            if all(max(abs(px), abs(py), (abs(px) + abs(py)) / 1.41421356) <= inner_a for px, py in corners):
                f.rect('台基 · 亭内暖米方砖', x0, x1, y0, y1, DECK_Z - 0.005, DECK_Z, FLOOR_TILE)


def _build_columns_and_benches(f):
    """Eight turned pale-stone drum column bases, 8 deep burgundy-red cylindrical columns,
    and 7 continuous white-stone curved-back Meirenkao benches (only North bay k=0 open)."""
    col_pts = _oct_ring(R_COL)

    # Turned white/pale-grey stone cylindrical drum base with chamfered upper molding
    base_prof = [
        (0.228, DECK_Z - 0.01),
        (0.228, DECK_Z + 0.055),
        (0.218, DECK_Z + 0.070),
        (0.222, DECK_Z + 0.145),
        (0.205, DECK_Z + 0.185),
        (0.180, DECK_Z + 0.215),
        (0.168, DECK_Z + COL_BASE_H),
    ]
    # Tall slender deep burgundy-red column shaft with subtle entasis
    col_prof = [
        (COL_R_BOT, DECK_Z + COL_BASE_H - 0.006),
        (COL_R_BOT * 0.985, DECK_Z + 1.50),
        (COL_R_TOP * 1.01, DECK_Z + 3.00),
        (COL_R_TOP, COL_TOP_Z - 0.04),
        (COL_R_TOP + 0.012, COL_TOP_Z + 0.06),
    ]
    for cx, cy in col_pts:
        _turned(f, '柱础 · 白麻石圆鼓墩', (cx, cy), base_prof, WHITE_STONE, n=24)
        _turned(f, '亭柱 · 暗枣红圆柱', (cx, cy), col_prof, BURGUNDY, n=24)

    # 7 continuous curved-back white Meirenkao benches on bays k = 1, 2, 3, 4, 5, 6, 7
    a_col = R_COL * COS8
    h_col = R_COL * SIN8
    seat_z0, seat_z1 = DECK_Z + 0.40, DECK_Z + 0.47
    for k in range(1, 8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)

        # 2 sturdy tapered trapezoidal white-stone bench legs per bay (matches poyang1_base.png)
        for sx in (-0.54, 0.54):
            yb0, yb1 = -a_col - 0.145, -a_col + 0.135
            yt0, yt1 = -a_col - 0.195, -a_col + 0.185
            xb_hw, xt_hw = 0.075, 0.100
            lpts = [
                bf.point(sx - xb_hw, yb0, DECK_Z - 0.006),
                bf.point(sx + xb_hw, yb0, DECK_Z - 0.006),
                bf.point(sx + xb_hw, yb1, DECK_Z - 0.006),
                bf.point(sx - xb_hw, yb1, DECK_Z - 0.006),
                bf.point(sx - xt_hw, yt0, seat_z0 + 0.006),
                bf.point(sx + xt_hw, yt0, seat_z0 + 0.006),
                bf.point(sx + xt_hw, yt1, seat_z0 + 0.006),
                bf.point(sx - xt_hw, yt1, seat_z0 + 0.006),
            ]
            lfaces = [
                (0, 3, 2, 1),
                (4, 5, 6, 7),
                (0, 1, 5, 4),
                (2, 3, 7, 6),
                (3, 0, 4, 7),
                (1, 2, 6, 5),
            ]
            bf.m.mesh('美人靠 · 石凳腿', lpts, lfaces, WHITE_STONE)

        # Continuous white stone seat slab: mitered cleanly at interior junctions (1..7),
        # neatly squared off just beyond front entrance column on k=1 (-X end) and k=7 (+X end).
        y_in = -a_col + 0.21
        y_out = -a_col - 0.26
        hx_in_m = (-y_in) * TAN8 - 0.012
        hx_out_m = (-y_out) * TAN8 - 0.012
        # Check which end touches the open front bay k=0:
        # Bay k=1 is rotated +45 deg (CCW): its -X side meets bay k=0 (+X side)!
        # Bay k=7 is rotated -45 deg (CW): its +X side meets bay k=0 (-X side)!
        xl_in = -(h_col + 0.14) if k == 1 else -hx_in_m
        xl_out = -(h_col + 0.14) if k == 1 else -hx_out_m
        xr_in = (h_col + 0.14) if k == 7 else hx_in_m
        xr_out = (h_col + 0.14) if k == 7 else hx_out_m
        seat_poly = [(xl_in, y_in), (xr_in, y_in), (xr_out, y_out), (xl_out, y_out)]
        bf.slab('美人靠 · 坐凳石板', seat_poly, seat_z0, seat_z1, WHITE_STONE)

        # Lower backrest tie-rail along outer edge of seat
        y_rail_bot = -a_col - 0.20
        hx_rb = (-y_rail_bot) * TAN8 - 0.02
        rl0 = -(h_col + 0.08) if k == 1 else -hx_rb
        rr0 = (h_col + 0.08) if k == 7 else hx_rb
        bf.rect('美人靠 · 下横枋', rl0, rr0, y_rail_bot - 0.028, y_rail_bot + 0.028,
                seat_z1 - 0.005, seat_z1 + 0.042, WHITE_STONE)

        # 11 gracefully S-curved swan-neck white stone backrest slats per bay (verified on both photos!)
        n_slats = 11
        x_left = -(h_col - 0.16) if k == 1 else -(hx_rb - 0.13)
        x_right = (h_col - 0.16) if k == 7 else (hx_rb - 0.13)
        for i in range(n_slats):
            sx = x_left + (x_right - x_left) * i / (n_slats - 1)
            slat_pts = []
            slat_r = []
            for j in range(9):
                t = j / 8.0
                dy = -(0.22 * (3.0 * t * t - 2.0 * t * t * t) - 0.040 * sin(t * pi * 2.0) * (1.0 - 0.35 * t))
                zz = seat_z1 + 0.02 + t * 0.39
                slat_pts.append((sx, y_rail_bot + dy, zz))
                slat_r.append(0.025)
            _swept_tube(bf, '美人靠 · 弯背栏条', slat_pts, slat_r, WHITE_STONE, n=8)

        # Thick rectangular white top handrail capping all curved slats
        y_top_in = y_rail_bot - 0.18
        y_top_out = y_rail_bot - 0.285
        hx_ti = (-y_top_in) * TAN8 - 0.012
        hx_to = (-y_top_out) * TAN8 - 0.012
        tl_in = -(h_col + 0.11) if k == 1 else -hx_ti
        tl_out = -(h_col + 0.11) if k == 1 else -hx_to
        tr_in = (h_col + 0.11) if k == 7 else hx_ti
        tr_out = (h_col + 0.11) if k == 7 else hx_to
        rail_poly = [(tl_in, y_top_in), (tr_in, y_top_in), (tr_out, y_top_out), (tl_out, y_top_out)]
        bf.slab('美人靠 · 靠背扶手', rail_poly, seat_z1 + 0.385, seat_z1 + 0.455, WHITE_STONE)


def _build_carved_bracket(bf, sign, x_col_face, y_mid, z_rail_bot):
    """Sculpted celadon-green scrolling floral corner bracket (青绿花牙雀替)
    matching hnxb_94162935921.JPG macro close-up: outer scalloped profile + recessed inner panel."""
    # Outer silhouette from column junction inward by 0.35 m and downward by 0.27 m
    prof_outer = [
        (0.00, 0.005),
        (0.35, 0.005),
        (0.35, -0.045),
        (0.28, -0.055),
        (0.24, -0.105),
        (0.18, -0.135),
        (0.15, -0.195),
        (0.09, -0.225),
        (0.05, -0.265),
        (0.00, -0.265),
    ]
    prof_inner = [
        (0.025, -0.022),
        (0.295, -0.022),
        (0.255, -0.065),
        (0.205, -0.105),
        (0.145, -0.135),
        (0.115, -0.185),
        (0.055, -0.220),
        (0.025, -0.220),
    ]
    # sign = -1 sits at left (-X) column extending toward +X; sign = +1 sits at right (+X) toward -X
    d = -sign
    outer_xz = [(x_col_face + d * dx, z_rail_bot + dz) for dx, dz in prof_outer]
    inner_xz = [(x_col_face + d * dx, z_rail_bot + dz) for dx, dz in prof_inner]
    # Recessed carved core slab
    _extrude_xz_polygon(bf, '雀替 · 青绿云纹花牙', outer_xz, y_mid - 0.024, y_mid + 0.024, CELADON)
    # Raised relief scroll border molding on front & back faces
    _extrude_xz_polygon(bf, '雀替 · 花牙浮雕芯', inner_xz, y_mid - 0.032, y_mid - 0.020, CELADON_DARK)
    _extrude_xz_polygon(bf, '雀替 · 花牙浮雕芯', inner_xz, y_mid + 0.020, y_mid + 0.032, CELADON_DARK)


def _build_entablature_and_plaque(f):
    """Deep burgundy-red entablature, crisp 8-sided recessed white frieze panels (including above
    the front plaque!), 3-unit celadon-green fretwork (挂落), 16 carved celadon corner brackets
    (雀替), and forward-tilted dark bronze-black '儒亭' gilded plaque with two seal chops."""
    a_col = R_COL * COS8
    h_col = R_COL * SIN8
    span_x = h_col - COL_R_TOP * 0.86  # clear bay half-span between column faces (~1.11 m)

    z_rail_bot = DECK_Z + 2.94   # bottom of lower burgundy fretwork rail
    z_fret_bot = DECK_Z + 3.01   # bottom of celadon fretwork
    z_fret_top = DECK_Z + 3.43   # top of celadon fretwork (0.42 m tall)
    z_mid_top = DECK_Z + 3.69    # top of middle burgundy main lintel beam
    z_frieze_top = DECK_Z + 4.03 # top of recessed matte white frieze panel (0.34 m tall)
    z_top_beam = COL_TOP_Z + 0.04  # top of upper burgundy frieze beam under white soffit

    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)

        # 1. Lower burgundy fretwork rail + middle main lintel + top frieze beam
        bf.rect('檐下 · 挂落下压枋', -h_col + 0.03, h_col - 0.03,
                -a_col - 0.075, -a_col + 0.075, z_rail_bot, z_fret_bot, BURGUNDY)
        bf.rect('檐下 · 中额枋', -h_col + 0.02, h_col - 0.02,
                -a_col - 0.135, -a_col + 0.135, z_fret_top, z_mid_top, BURGUNDY)
        bf.rect('檐下 · 上额枋', -h_col + 0.02, h_col - 0.02,
                -a_col - 0.140, -a_col + 0.140, z_frieze_top, z_top_beam, BURGUNDY)

        # 2. Recessed matte off-white frieze panel on ALL 8 SIDES (verified in olitea_frieze.png!)
        bf.rect('檐下 · 楣板背墙', -span_x - 0.04, span_x + 0.04,
                -a_col - 0.088, -a_col + 0.125, z_mid_top - 0.005, z_frieze_top + 0.005, BURGUNDY)
        bf.rect('檐下 · 白底楣板', -span_x + 0.08, span_x - 0.08,
                -a_col - 0.106, -a_col - 0.084, z_mid_top + 0.015, z_frieze_top - 0.015, PLASTER_WHITE)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * (span_x - 0.08), sign * (h_col + 0.02)))
            bf.rect('檐下 · 楣板转角壁柱', x0, x1, -a_col - 0.138, -a_col - 0.082,
                    z_mid_top - 0.003, z_frieze_top + 0.003, BURGUNDY)

        # 3. Celadon-green 3-unit interlocking geometric fretwork (三联青绿套方挂落)
        fy0, fy1 = -a_col - 0.032, -a_col + 0.032
        fw = span_x - 0.008
        # Burgundy upper side trim & outer celadon perimeter frame
        bf.rect('挂落 · 青绿外框', -fw, fw, fy0, fy1, z_fret_bot, z_fret_bot + 0.032, CELADON)
        bf.rect('挂落 · 青绿外框', -fw, fw, fy0, fy1, z_fret_top - 0.032, z_fret_top, CELADON)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * (fw - 0.032), sign * fw))
            bf.rect('挂落 · 青绿外框', x0, x1, fy0, fy1, z_fret_bot + 0.03, z_fret_top - 0.03, CELADON)

        # Divide bay into 3 crisp identical framed rectangular units (matches olitea_frieze.png)
        n_units = 3
        inner_w = 2.0 * (fw - 0.032)
        unit_w = inner_w / n_units
        zm = 0.5 * (z_fret_bot + z_fret_top)
        uh = (z_fret_top - z_fret_bot) - 0.064
        for u in range(n_units):
            ux0 = -(fw - 0.032) + u * unit_w
            ux1 = ux0 + unit_w
            uc = 0.5 * (ux0 + ux1)
            # Double divider stiles between adjacent units
            if u > 0:
                bf.rect('挂落 · 青绿分隔竖棂', ux0 - 0.016, ux0 + 0.016,
                        fy0 + 0.004, fy1 - 0.004, z_fret_bot + 0.03, z_fret_top - 0.03, CELADON)
            # Inner inset horizontal rectangular ring (套方回纹) inside each unit
            rx0, rx1 = ux0 + 0.095, ux1 - 0.095
            rz0, rz1 = zm - uh * 0.29, zm + uh * 0.29
            bar_t = 0.026
            bf.rect('挂落 · 青绿套方横棂', rx0, rx1, fy0 + 0.006, fy1 - 0.006, rz0, rz0 + bar_t, CELADON)
            bf.rect('挂落 · 青绿套方横棂', rx0, rx1, fy0 + 0.006, fy1 - 0.006, rz1 - bar_t, rz1, CELADON)
            bf.rect('挂落 · 青绿套方竖棂', rx0, rx0 + bar_t, fy0 + 0.006, fy1 - 0.006, rz0 + bar_t - 0.002, rz1 - bar_t + 0.002, CELADON)
            bf.rect('挂落 · 青绿套方竖棂', rx1 - bar_t, rx1, fy0 + 0.006, fy1 - 0.006, rz0 + bar_t - 0.002, rz1 - bar_t + 0.002, CELADON)
            # Horizontal middle tie-bars linking outer frame -> inner ring -> inner core bar
            bf.rect('挂落 · 青绿套方横棂', ux0 + 0.012, rx0 + 0.004, fy0 + 0.006, fy1 - 0.006, zm - 0.013, zm + 0.013, CELADON)
            bf.rect('挂落 · 青绿套方横棂', rx1 - 0.004, ux1 - 0.012, fy0 + 0.006, fy1 - 0.006, zm - 0.013, zm + 0.013, CELADON)
            bf.rect('挂落 · 青绿套方横棂', rx0 + bar_t + 0.05, rx1 - bar_t - 0.05, fy0 + 0.008, fy1 - 0.008, zm - 0.012, zm + 0.012, CELADON)
            # Short vertical tenon stubs connecting inner ring to top & bottom frame rails
            for sx_off in (-0.11, 0.11):
                bf.rect('挂落 · 青绿套方竖棂', uc + sx_off - 0.012, uc + sx_off + 0.012,
                        fy0 + 0.006, fy1 - 0.006, z_fret_bot + 0.03, rz0 + 0.004, CELADON)
                bf.rect('挂落 · 青绿套方竖棂', uc + sx_off - 0.012, uc + sx_off + 0.012,
                        fy0 + 0.006, fy1 - 0.006, rz1 - 0.004, z_fret_top - 0.03, CELADON)

        # 4. Pair of sculpted celadon scrolling floral corner brackets (青绿花牙雀替)
        for sign in (-1, 1):
            _build_carved_bracket(bf, sign, sign * fw, -a_col, z_rail_bot)

    # 5. Forward-tilted dark bronze-espresso '儒亭' plaque on front bay (k=0)
    # Hung over the celadon fretwork & lower edge of middle burgundy beam, keeping the white
    # frieze panel completely visible above and the celadon fretwork peeking on both sides.
    plaque_y = -a_col - 0.165
    plaque_z = DECK_Z + 3.29
    pw, ph, pt = 1.34, 0.55, 0.044
    tilt = radians(11.0)
    ct, st = cos(tilt), sin(tilt)

    def plaque_pt(lx, ly_off, lz_off):
        # ly_off < 0 is front face; tilt > 0 pitches top (+lz_off) forward (-Y)
        return (lx,
                plaque_y + ly_off * ct - lz_off * st,
                plaque_z + lz_off * ct + ly_off * st)

    # Tilted rectangular board with subtle chamfered rear cleats
    bpts = [
        f.point(*plaque_pt(-pw * 0.5, 0.0, -ph * 0.5)),
        f.point(*plaque_pt(pw * 0.5, 0.0, -ph * 0.5)),
        f.point(*plaque_pt(pw * 0.5, 0.0, ph * 0.5)),
        f.point(*plaque_pt(-pw * 0.5, 0.0, ph * 0.5)),
        f.point(*plaque_pt(-pw * 0.5, pt, -ph * 0.5)),
        f.point(*plaque_pt(pw * 0.5, pt, -ph * 0.5)),
        f.point(*plaque_pt(pw * 0.5, pt, ph * 0.5)),
        f.point(*plaque_pt(-pw * 0.5, pt, ph * 0.5)),
    ]
    bfaces = _ensure_positive_volume(bpts, [
        (0, 1, 2, 3),  # front (-Y)
        (4, 7, 6, 5),  # back (+Y)
        (0, 4, 5, 1),  # bottom
        (2, 6, 7, 3),  # top
        (0, 3, 7, 4),  # left
        (1, 5, 6, 2),  # right
    ])
    f.m.mesh('匾额 · 暗铜漆匾板', bpts, bfaces, PLAQUE_BG)

    # Mounting cleats anchoring tilted plaque back cleanly into middle burgundy lintel
    for sx in (-0.44, 0.44):
        f.rect('匾额 · 匾板背托', sx - 0.04, sx + 0.04,
               plaque_y + pt * 0.6, -a_col - 0.11,
               plaque_z - 0.08, plaque_z + 0.14, PLAQUE_RIM)

    # 3D extruded brushed-gold calligraphy: 儒 (+X right), 亭 (-X left) reading right-to-left
    glyphs = json.loads((Path(__file__).resolve().parent / 'ruting_lettering.json').read_text(encoding='utf8'))
    for ch, gx, gsz in (('儒', 0.255, 0.355), ('亭', -0.255, 0.355)):
        _extrude_glyph(f, '匾额 · 金字' + ch, glyphs[ch], gx, plaque_y - 0.001,
                       plaque_z - 0.005, gsz, 0.015, GOLD, tilt=tilt)

    # Two subtle incised square seal chops at far left (-X) edge (verified in hnxb macro closeup)
    for sz_off in (0.125, -0.140):
        sw, sh, sd = 0.048, 0.052, 0.0025
        cx_s = -0.575
        spts = [
            f.point(*plaque_pt(cx_s - sw * 0.5, -sd, sz_off - sh * 0.5)),
            f.point(*plaque_pt(cx_s + sw * 0.5, -sd, sz_off - sh * 0.5)),
            f.point(*plaque_pt(cx_s + sw * 0.5, -sd, sz_off + sh * 0.5)),
            f.point(*plaque_pt(cx_s - sw * 0.5, -sd, sz_off + sh * 0.5)),
            f.point(*plaque_pt(cx_s - sw * 0.5, 0.002, sz_off - sh * 0.5)),
            f.point(*plaque_pt(cx_s + sw * 0.5, 0.002, sz_off - sh * 0.5)),
            f.point(*plaque_pt(cx_s + sw * 0.5, 0.002, sz_off + sh * 0.5)),
            f.point(*plaque_pt(cx_s - sw * 0.5, 0.002, sz_off + sh * 0.5)),
        ]
        sfaces = _ensure_positive_volume(spts, [
            (0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)
        ])
        f.m.mesh('匾额 · 落款印章', spts, sfaces, SEAL_RED)


def _lower_surface(u, v):
    """Doubly-curved Chinese octagonal lower roof point in bay frame (u in [-1,1], v in [0,1]).
    v=0 meets the octagonal burgundy clerestory drum; v=1 is the lower eave lip.
    Exact symmetry at u=+-1 guarantees seamless miter along all 8 hips."""
    a_top = (R_DRUM - 0.03) * COS8        # 1.839 m
    a_eave = 4.18                         # generous mid-bay overhang apothem (R_mid ~ 4.52 m)
    au = abs(u)
    # Corner projection flares gracefully out to sweeping winged eaves
    a_eff = a_top + (a_eave - a_top) * v + 0.36 * (au ** 2.45) * (v ** 2.05)
    y = -a_eff
    x = u * a_eff * TAN8
    # Classic concave Lingnan roof curve (举折) + dramatic soaring winged corners (翼角起翘)
    z_top = DRUM_BOT_Z + 0.12
    z_drop = 1.24 * (0.36 * v + 0.64 * (v ** 1.60))
    z_lift = 0.84 * (au ** 2.35) * (v ** 1.95)
    z = z_top - z_drop + z_lift
    return (x, y, z)


def _surface_frame(fn, u, v):
    """Point, right tangent, down-slope tangent, and outward-up normal (no clamping at v>1)."""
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
    nx = dv[1] * du[2] - dv[2] * du[1]
    ny = dv[2] * du[0] - dv[0] * du[2]
    nz = dv[0] * du[1] - dv[1] * du[0]
    nl = hypot(nx, ny, nz)
    nvec = (nx / nl, ny / nl, nz / nl)
    vl = hypot(*dv)
    tvec = (dv[0] / vl, dv[1] / vl, dv[2] / vl)
    rx = nvec[1] * tvec[2] - nvec[2] * tvec[1]
    ry = nvec[2] * tvec[0] - nvec[0] * tvec[2]
    rz = nvec[0] * tvec[1] - nvec[1] * tvec[0]
    rl = hypot(rx, ry, rz)
    rvec = (rx / rl, ry / rl, rz / rl)
    return p, rvec, tvec, nvec


def _build_white_corner_beam(bf):
    """Prominent sculpted off-white haunched radial hip beam (白底弧形翘角梁) along u = +1.
    Signature feature of Ru Pavilion visible in poyang1_roof.png & olitea_roof.png: bold flat
    vertical sides (~0.27 m wide), squared inner butt emerging from the burgundy column head, and
    a deep sweeping curved belly curving upward toward the upturned corner tip."""
    tx, ty = COS8, SIN8
    half_w = 0.138
    n_st = 13
    pts_local = []
    # Run from column head (v=0.33, ~r=3.05 m) smoothly out under the upturned corner tip (v=0.95)
    for i in range(n_st):
        s = i / (n_st - 1)
        v = 0.33 + 0.62 * s
        p_surf = _lower_surface(1.0, v)
        # Top edge tucked cleanly inside smooth white soffit slab
        z_top = p_surf[2] - 0.032
        # Bold sculptural convex belly (deep chunky ~0.46 m at column end, curving smoothly up to ~0.09 m tip)
        depth = 0.45 * ((1.0 - s) ** 1.15) + 0.11 * sin(s * pi) + 0.08 * (1.0 - 0.35 * s)
        z_bot = z_top - depth
        hw = half_w * (1.0 - 0.20 * s)
        for sign_w, zz in ((-1, z_bot), (1, z_bot), (1, z_top), (-1, z_top)):
            pts_local.append((p_surf[0] + tx * (sign_w * hw),
                              p_surf[1] + ty * (sign_w * hw),
                              zz))
    faces = [(0, 3, 2, 1)]
    for i in range(n_st - 1):
        b0 = i * 4
        b1 = (i + 1) * 4
        for k in range(4):
            h = (k + 1) % 4
            faces.append((b0 + k, b0 + h, b1 + h, b1 + k))
    last = (n_st - 1) * 4
    faces.append((last, last + 1, last + 2, last + 3))
    pts = [bf.point(*p) for p in pts_local]
    faces = _ensure_positive_volume(pts, faces)
    bf.m.mesh('下檐 · 白底弧形翘角梁', pts, faces, PLASTER_WHITE)


def _build_lower_roof(f):
    """Smooth white vaulted interior ceiling, smooth curved off-white plaster eaves soffit,
    8 sculptural white haunched corner hip beams, green glazed pan-tile bed, 120 curved barrel
    tile ribs + 120 circular Wadang caps + 112 hanging Dishui drips, 8 dramatic recurved green
    hip ridges with curled horn tips, and glazed blue-green drum skirt + collar ridge."""
    a_col = R_COL * COS8
    h_col = R_COL * SIN8

    # 1. Smooth off-white vaulted octagonal interior ceiling (visible through entrance in olitea_ruting.jpg)
    # Closed hollow annular octagon rising from column beam top to the bright white center coffer,
    # bordered by a crisp hollow burgundy molding frame (NOT a solid dark cap!)
    vault_loop = [
        (R_COL + 0.04, COL_TOP_Z - 0.04),
        (R_DRUM - 0.06, DRUM_BOT_Z - 0.14),
        (R_DRUM - 0.06, DRUM_BOT_Z - 0.02),
        (R_COL + 0.04, COL_TOP_Z + 0.06),
    ]
    _annular_turned(f, '下檐 · 亭内白底斜顶', (0.0, 0.0), vault_loop, PLASTER_WHITE, n=8, phase=-3.0 * pi / 8.0)
    f.slab('下檐 · 亭内白底平顶', _oct_ring(R_DRUM - 0.04), DRUM_BOT_Z - 0.14, DRUM_BOT_Z - 0.02, PLASTER_WHITE)
    trim_loop = [
        (R_DRUM - 0.14, DRUM_BOT_Z - 0.175),
        (R_DRUM - 0.24, DRUM_BOT_Z - 0.175),
        (R_DRUM - 0.24, DRUM_BOT_Z - 0.125),
        (R_DRUM - 0.14, DRUM_BOT_Z - 0.125),
    ]
    _annular_turned(f, '下檐 · 亭内边线压框', (0.0, 0.0), trim_loop, BURGUNDY_DARK, n=8, phase=-3.0 * pi / 8.0)

    # 2. Eight bays of smooth white soffit, sculpted corner beams & glazed green roof tiles
    nu, nv = 16, 10
    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)

        # Smooth curved warm off-white plaster roof soffit & green pan-tile shell (NO exposed rafters!)
        soff_top, soff_bot = [], []
        pan_top, pan_bot = [], []
        for iv in range(nv + 1):
            v = iv / nv
            st_r, sb_r, pt_r, pb_r = [], [], [], []
            for iu in range(nu + 1):
                u = -1.0 + 2.0 * iu / nu
                p, _, _, nvec = _surface_frame(_lower_surface, u, v)
                # Slightly thicker white plaster slab near column, refining cleanly at eave lip
                thick = 0.088 - 0.024 * v
                st_r.append((p[0] - nvec[0] * 0.006, p[1] - nvec[1] * 0.006, p[2] - nvec[2] * 0.006))
                sb_r.append((p[0] - nvec[0] * thick, p[1] - nvec[1] * thick, p[2] - nvec[2] * thick))
                pt_r.append((p[0] + nvec[0] * 0.028, p[1] + nvec[1] * 0.028, p[2] + nvec[2] * 0.028))
                pb_r.append((p[0] - nvec[0] * 0.008, p[1] - nvec[1] * 0.008, p[2] - nvec[2] * 0.008))
            soff_top.append(st_r)
            soff_bot.append(sb_r)
            pan_top.append(pt_r)
            pan_bot.append(pb_r)
        _shell_grid(bf, '下檐 · 白底弧形望板', soff_top, soff_bot, PLASTER_WHITE)
        _shell_grid(bf, '下檐 · 绿釉底瓦面', pan_top, pan_bot, JADE_PAN)

        # Signature white sculpted haunched corner hip beam along u = +1
        _build_white_corner_beam(bf)

        # 15 curved 3D emerald-jade barrel tile ribs (筒瓦垄) + 15 Wadang + 14 Dishui per face
        n_ribs = 15
        for r_idx in range(n_ribs):
            u_rib = -0.92 + 1.84 * r_idx / (n_ribs - 1)
            stations = []
            for iv in range(11):
                v = 0.02 + 1.00 * iv / 10.0
                p, rvec, tvec, nvec = _surface_frame(_lower_surface, u_rib, v)
                p_lift = (p[0] + nvec[0] * 0.024, p[1] + nvec[1] * 0.024, p[2] + nvec[2] * 0.024)
                sr = 0.68 + 0.32 * v
                stations.append((p_lift, rvec, nvec, sr))
            _curved_arch_rib(bf, '下檐 · 曲面琉璃筒瓦', stations, 0.062, 0.058, JADE_TILE, segs=6)

            # Circular glazed Wadang end-cap seated coaxial at eave tip
            p_end, rvec, tvec, nvec = _surface_frame(_lower_surface, u_rib, 1.015)
            w_back = (p_end[0] + nvec[0] * 0.032 - tvec[0] * 0.015,
                      p_end[1] + nvec[1] * 0.032 - tvec[1] * 0.015,
                      p_end[2] + nvec[2] * 0.032 - tvec[2] * 0.015)
            w_front = (p_end[0] + nvec[0] * 0.032 + tvec[0] * 0.024,
                       p_end[1] + nvec[1] * 0.032 + tvec[1] * 0.024,
                       p_end[2] + nvec[2] * 0.032 + tvec[2] * 0.024)
            bf.rod('下檐 · 绿釉瓦当', w_back, w_front, 0.058, JADE_TILE, n=10)

            # Triangular Ruyi Dishui drip-tile hanging cleanly DOWNWARD between barrel ribs
            if r_idx < n_ribs - 1:
                u_mid = u_rib + 1.84 / (n_ribs - 1) * 0.5
                p_d, rv, tv, nv_d = _surface_frame(_lower_surface, u_mid, 1.012)
                w_d, h_d, t_d = 0.054, 0.072, 0.020
                d_local = []
                for sign_t in (-0.5, 0.5):
                    off_t = sign_t * t_d
                    for du_l, dn_l in ((-w_d, 0.010), (w_d, 0.010), (0.0, -h_d)):
                        d_local.append((
                            p_d[0] + rv[0] * du_l + nv_d[0] * dn_l + tv[0] * off_t,
                            p_d[1] + rv[1] * du_l + nv_d[1] * dn_l + tv[1] * off_t,
                            p_d[2] + rv[2] * du_l + nv_d[2] * dn_l + tv[2] * off_t,
                        ))
                _oriented_prism_tri(bf, '下檐 · 绿釉滴水', d_local, JADE_PAN)

        # Sweeping upturned hip ridge (垂脊) + slender recurved curled horn tip (卷尾翘角)
        ridge_pts = []
        ridge_r = []
        for s in range(13):
            t = s / 12.0
            p, _, _, nvec = _surface_frame(_lower_surface, 1.0, 0.01 + 1.01 * t)
            ridge_pts.append((p[0] + nvec[0] * 0.075, p[1] + nvec[1] * 0.075, p[2] + nvec[2] * 0.075))
            ridge_r.append(0.092 - 0.015 * t)
        p_tip = ridge_pts[-1]
        hx, hy = SIN8, -COS8
        for j in range(1, 8):
            tt = j / 7.0
            # Graceful upward sweep curving slightly inward at the top curled tip (matches olitea_roof.png)
            dr_out = 0.30 * tt - 0.25 * (tt ** 2.4)
            dz_up = 0.56 * (tt ** 1.35)
            ridge_pts.append((p_tip[0] + hx * dr_out, p_tip[1] + hy * dr_out, p_tip[2] + dz_up))
            ridge_r.append(0.074 * (1.0 - 0.78 * tt) + 0.015)
        _swept_tube(bf, '下檐 · 绿釉垂脊与翘角', ridge_pts, ridge_r, JADE_TILE, n=8)

        # Glazed blue-green sloped tile drum skirt & rounded glazed horizontal collar ridge
        # (replaces flat top face that caught grey sky glare; matches olitea_roof.png)
        p_l = _lower_surface(-0.99, 0.0)
        p_r = _lower_surface(0.99, 0.0)
        sk_top, sk_bot = [], []
        for iv in range(3):
            t = iv / 2.0
            y_sk = p_l[1] - 0.10 * t
            z_sk = (p_l[2] + 0.175) * (1.0 - t) + (p_l[2] + 0.015) * t
            tr, br = [], []
            for iu in range(3):
                u = -0.99 + 1.98 * iu / 2.0
                x_sk = u * (-y_sk) * TAN8
                tr.append((x_sk, y_sk, z_sk + 0.032))
                br.append((x_sk, y_sk + 0.04, z_sk - 0.020))
            sk_top.append(tr)
            sk_bot.append(br)
        _shell_grid(bf, '下檐 · 鼓座围脊', sk_top, sk_bot, JADE_PAN)
        # Rounded glazed emerald coping tube along top edge of collar skirt
        c_pts = [(p_l[0] + (p_r[0] - p_l[0]) * i / 4.0, p_l[1] - 0.01, p_l[2] + 0.195) for i in range(5)]
        _swept_tube(bf, '下檐 · 鼓座围脊盖瓦', c_pts, [0.052] * 5, JADE_TILE, n=8)


def _build_upper_drum(f):
    """Deep burgundy-red octagonal clerestory drum with 8 recessed patinated celadon-green
    3-medallion coin-floral openwork windows (三联铜钱海棠花窗, verified in olitea_roof.png)."""
    a_d = R_DRUM * COS8
    h_d = R_DRUM * SIN8
    win_z0 = DRUM_BOT_Z + 0.36
    win_z1 = DRUM_TOP_Z - 0.20
    win_hw = 0.58

    # Inner dark core octagon behind all 8 openwork windows
    f.slab('鼓座 · 窗后暗影芯体', _oct_ring(R_DRUM - 0.18), DRUM_BOT_Z - 0.05, DRUM_TOP_Z + 0.04, SHADOW_DARK)

    for k in range(8):
        bf = f.child(0.0, 0.0, k * pi / 4.0)
        bf.rect('鼓座 · 枣红墙裙', -h_d, h_d, -a_d - 0.02, -a_d + 0.16,
                DRUM_BOT_Z - 0.06, win_z0, BURGUNDY)
        bf.rect('鼓座 · 枣红上檐墙', -h_d, h_d, -a_d - 0.02, -a_d + 0.16,
                win_z1, DRUM_TOP_Z + 0.04, BURGUNDY)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * win_hw, sign * h_d))
            bf.rect('鼓座 · 转角墙柱', x0, x1, -a_d - 0.02, -a_d + 0.16,
                    win_z0 - 0.005, win_z1 + 0.005, BURGUNDY)
        # Subtle recessed window sill ledge
        bf.rect('鼓座 · 窗台压线', -win_hw - 0.04, win_hw + 0.04,
                -a_d - 0.042, -a_d + 0.04, win_z0 - 0.032, win_z0 + 0.005, BURGUNDY)

        # Celadon-green 3-medallion floral-coin openwork window grille
        fy = -a_d + 0.048
        cell_w = (2.0 * win_hw) / 3.0
        cell_h = win_z1 - win_z0
        zc = (win_z0 + win_z1) * 0.5
        bf.rect('鼓座 · 青绿花窗外框', -win_hw, win_hw, fy - 0.028, fy + 0.028, win_z0, win_z0 + 0.028, CELADON)
        bf.rect('鼓座 · 青绿花窗外框', -win_hw, win_hw, fy - 0.028, fy + 0.028, win_z1 - 0.028, win_z1, CELADON)
        for j in range(4):
            mx = -win_hw + j * cell_w
            bf.rect('鼓座 · 青绿花窗竖框', mx - 0.016, mx + 0.016, fy - 0.028, fy + 0.028,
                    win_z0 + 0.022, win_z1 - 0.022, CELADON)
        rad = min(cell_w, cell_h) * 0.37
        for j in range(3):
            cx = -win_hw + (j + 0.5) * cell_w
            ring_pts = [(cx + rad * cos(i * tau / 12.0), fy, zc + rad * sin(i * tau / 12.0)) for i in range(13)]
            _swept_tube(bf, '鼓座 · 青绿花窗圆环', ring_pts, [0.015] * 13, CELADON, n=6)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    bf.bar('鼓座 · 青绿花窗棂条',
                           (cx + sx * 0.034, fy, zc + sz * 0.034),
                           (cx + sx * (cell_w * 0.44), fy, zc + sz * (cell_h * 0.42)),
                           0.018, 0.026, CELADON)
            for sz in (-1, 1):
                bf.box('鼓座 · 青绿花窗方心', cx, fy, zc + sz * 0.040, 0.098, 0.028, 0.018, CELADON)
            for sx in (-1, 1):
                bf.box('鼓座 · 青绿花窗方心', cx + sx * 0.040, fy, zc, 0.018, 0.028, 0.098, CELADON)


def _upper_profile(t):
    """Radial profile (r, z) of the circular conical upper roof for t in [0, 1] (apex -> eave)."""
    r = 0.20 + (R_UP_EAVE - 0.20) * t
    z = UP_APEX_Z - (UP_APEX_Z - UP_EAVE_Z) * (0.34 * t + 0.66 * (t ** 1.55))
    return r, z


def _build_upper_circular_roof(f):
    """Circular conical upper roof (上檐圆攒尖绿琉璃瓦顶): wide smooth circular off-white
    plaster soffit (no exposed rafters), 48 radial curved emerald-jade barrel tiles + 48 Wadang
    + 48 hanging Dishui drips, slender multi-ringed glazed pillar finial & metallic lightning rod."""
    n_seg = 48

    # 1. Smooth overhanging circular warm off-white plaster soffit & molded lip
    soffit_rev = [
        (0.18, DRUM_TOP_Z - 0.06),
        (R_DRUM - 0.04, DRUM_TOP_Z - 0.06),
        (R_DRUM + 0.06, DRUM_TOP_Z - 0.01),
        (R_UP_EAVE - 0.14, UP_EAVE_Z - 0.095),
        (R_UP_EAVE - 0.02, UP_EAVE_Z - 0.112),
        (R_UP_EAVE + 0.035, UP_EAVE_Z - 0.092),
        (R_UP_EAVE + 0.035, UP_EAVE_Z - 0.008),
        (R_DRUM + 0.22, UP_EAVE_Z + 0.38),
        (0.18, UP_APEX_Z - 0.10),
    ]
    _turned(f, '上檐 · 白底圆形檐底', (0.0, 0.0), soffit_rev, PLASTER_WHITE, n=n_seg)

    # 2. Glazed emerald-jade concave conical pan-tile shell
    pan_rev = [(0.16, UP_APEX_Z - 0.08), (R_UP_EAVE - 0.02, UP_EAVE_Z - 0.006)]
    for j in range(10, -1, -1):
        t = j / 10.0
        r, z = _upper_profile(t)
        pan_rev.append((r + 0.015, z + 0.026))
    _turned(f, '上檐 · 圆攒尖底瓦面', (0.0, 0.0), pan_rev, JADE_PAN, n=n_seg)

    # 3. 48 radial curved emerald-jade barrel tile ribs + 48 Wadang caps + 48 downward Dishui drips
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
        _curved_arch_rib(f, '上檐 · 放射琉璃筒瓦', stations, 0.062, 0.056, JADE_TILE, segs=6)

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
        f.rod('上檐 · 绿釉瓦当', w0, w1, 0.056, JADE_TILE, n=10)

        ang_m = (i + 0.5) * tau / n_seg
        cm, sm = cos(ang_m), sin(ang_m)
        rv_m = (sm, -cm, 0.0)
        uv_m = (nr_c * cm, nr_c * sm, nz_c)
        tv_m = (tr * cm, tr * sm, tz)
        pm = (r_e * cm, r_e * sm, z_e)
        d_local = []
        for sign_t in (-0.5, 0.5):
            ot = sign_t * 0.020
            for du_l, dn_l in ((-0.054, 0.010), (0.054, 0.010), (0.0, -0.070)):
                d_local.append((
                    pm[0] + rv_m[0] * du_l + uv_m[0] * dn_l + tv_m[0] * ot,
                    pm[1] + rv_m[1] * du_l + uv_m[1] * dn_l + tv_m[1] * ot,
                    pm[2] + rv_m[2] * du_l + uv_m[2] * dn_l + tv_m[2] * ot,
                ))
        _oriented_prism_tri(f, '上檐 · 绿釉滴水', d_local, JADE_PAN)

    # 4. Slender multi-ringed dark jade-teal glazed pillar finial (宝顶, verified in poyang1_roof.png)
    z0 = UP_APEX_Z - 0.04
    finial_prof = [
        (0.32, z0),
        (0.32, z0 + 0.055),
        (0.24, z0 + 0.105),
        (0.145, z0 + 0.150),
        (0.125, z0 + 0.195),
        (0.142, z0 + 0.235),
        (0.108, z0 + 0.275),
        (0.112, z0 + 0.440),
        (0.132, z0 + 0.485),
        (0.102, z0 + 0.525),
        (0.138, z0 + 0.600),
        (0.144, z0 + 0.660),
        (0.118, z0 + 0.715),
        (0.055, z0 + 0.738),
        (0.018, z0 + 0.745),
    ]
    _turned(f, '上檐 · 绿釉宝顶', (0.0, 0.0), finial_prof, JADE_FINIAL, n=28)

    # 5. Slender vertical metallic lightning rod rising from apex finial (verified in olitea_roof.png)
    f.rod('上檐 · 金属避雷针', (0.0, 0.0, FINIAL_TOP_Z - 0.04), (0.0, 0.0, ROD_TOP_Z), 0.011, STEEL_ROD, n=8)


def ruting(m):
    m.site(SITE, TITLE, ANCHOR, pad=ID)
    f = ruting_frame(m)
    _build_plinth_and_floor(f)
    _build_columns_and_benches(f)
    _build_entablature_and_plaque(f)
    _build_lower_roof(f)
    _build_upper_drum(f)
    _build_upper_circular_roof(f)


def build(m):
    ruting(m)
