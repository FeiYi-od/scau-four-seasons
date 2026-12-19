# SPDX-License-Identifier: MIT
"""Wushan South District / JD-11a Linfeng Pavilion (林风亭, Arboretum Main Entrance West).

Standalone editable geometry for Linfeng Pavilion (林风亭), its 24-step white-granite
hillside staircase with lotus-bud balustrades, and the inscribed yellow-ochre Huangla
landscape boulder (林風亭景石), located west of the SCAU Arboretum south main entrance
(树木园正门西侧) overlooking Huazijing Road (华农紫荆路) and the Comprehensive Sports Arena.
Donated in September 2018 by alumni of the College of Forestry and Landscape Architecture
(Class of 1986 Landscape Architecture, led by alumnus Zhang Hailin).

Local metre frame centered on the crest terrace above OSM steps way/856024876 at
ANCHOR = (99.00, -450.40), PAD_Z = 8.6000 m, front entrance (local -Y) facing South-Southwest
(S 0.65 deg W) directly down OSM steps 856024876 toward Huazijing Road.
All heights are relative to PAD_Z. Pure Python stdlib only.
See linfeng.md for photographic references, site elevation survey, and honest omissions.
"""
from __future__ import annotations
import json
from math import cos, hypot, pi, radians, sin, tan, tau
from pathlib import Path

ID = '856024876'
SITE = 'south-linfeng'
TITLE = '林风亭 · 树木园正门西侧重檐六角亭与白石长阶'
ANCHOR = (99.00, -450.40)
PAD_Z = 8.6000
# Aligned with OSM steps way/856024876: (98.78, -473.27) -> (99.01, -452.94), N 0.65 deg E.
# Local -Y faces S 0.65 deg W down the stairs; local +X faces E 0.65 deg S (right hand when
# standing at the foot of the stairs facing the pavilion: boulder on +X, plaque reads right-to-left).
YAW = -radians(0.65)

# Swatch palette calibrated from scau.edu.cn official Arboretum golden-hour photo and 2024
# oliteahouse daylight front photo (dressed further by south/materials.py in Cycles).
GRANITE_LIGHT = '#C4C3BD'   # Weathered pale-grey flamed granite treads, balustrades & lotus buds
GRANITE_MID = '#9F9E98'     # Deeper grey granite stair risers, cheek walls & plinth ashlar blocks
GRANITE_DARK = '#6E6E69'    # Recessed mortar joints, step shadow seams & buried foundation
FLOOR_STONE = '#B2ACA2'     # Warm pale-grey granite paving inside hexagonal pavilion deck
COL_BASE = '#C2C1BB'        # Turned pale-grey stone drum column bases (鼓墩柱础)
MAHOGANY = '#4A241E'        # Deep chestnut-mahogany painted columns & curved wooden benches
MAHOGANY_DARK = '#371B17'   # Deeper mahogany stepped-fret lattice (步步锦挂落) & ceiling ribs
BLUE_PAINT = '#1B467E'      # Lingnan cobalt/ultramarine polychrome beam & drum outer frames
TEAL_PAINT = '#237167'      # Turquoise-teal upper drum colonnettes & beam inner bands
GREEN_PAINT = '#267D50'     # Vibrant emerald-green cantilevered corner brackets & polychrome trim
LIME_GOLD = '#A9B957'       # Warm yellow-green inner polychrome cartouche fillet borders
CREAM_PANEL = '#D8D1BE'     # Pale warm cream-ivory painted cartouche panels (包袱芯板)
CRIMSON_GRILLE = '#541D1B'  # Deep maroon-crimson fine square-grid drum lattice windows
CINNABAR_RIM = '#873125'    # Aged lacquer cinnabar-red curved outer eave fascia board (朱红连檐)
RAFTER_PALE = '#CFCAC0'     # Exposed pale grey-cream flying rafters & eaves boarding
TILE_CHARCOAL = '#3C3F42'   # Dark Cantonese charcoal-grey barrel roof tiles & ridges (岭南青灰瓦)
TILE_PAN = '#2D3033'        # Deeper charcoal pan-tile roof bed, Wadang caps & Dishui drips
RIDGE_LIME = '#CECCC4'      # Crisp pale-lime plaster flank trim fillets tucked under ridges
FINIAL_GREY = '#333639'     # Dark charcoal-grey stacked lotus-gourd finial (青灰宝顶)
PLAQUE_BG = '#1A1918'       # Satin-black lacquered wooden plaque & vertical couplet boards
GOLD = '#C99B35'            # Brushed gold-leaf plaque calligraphy, double border & couplet traces
BOULDER_OCHRE = '#C57B1B'   # Rich Guangdong yellow-ochre Huangla wax-stone monolith (黄蜡石)
VERMILION = '#B8231B'       # Deep vermilion-red carved calligraphy (林風亭) on golden boulder
SHADOW_DARK = '#151413'     # Deep shadow backing behind clerestory square-grid lattice windows

# Primary structural dimensions (metres relative to PAD_Z = 8.6000 m).
# Verified against R78 local terrain & OSM 856024876 steps (y=-464.68..-452.93, Z=6.54..8.39 m).
SKIRT_Z = -2.35             # Buried foundation bottom (world Z = 6.25 m)
DECK_Z = 0.44               # Hexagonal pavilion deck top (world Z = 9.04 m)
R_PLINTH = 3.55             # Hexagonal plinth circumradius (apothem = 3.074 m, area = 32.74 m^2)
R_COL = 2.86                # Hexagon circumradius of 6 mahogany column centers (side = 2.86 m)
COL_R_BOT = 0.148           # Column shaft radius above granite drum base
COL_R_TOP = 0.136           # Column shaft radius at capital (subtle entasis)
COL_BASE_H = 0.24           # Turned pale-granite drum column base height
COL_TOP_Z = DECK_Z + 3.62   # Column capital meeting upper polychrome architrave & corner brackets
R_DRUM = 1.66               # Hexagonal clerestory drum circumradius (apothem = 1.438 m)
DRUM_BOT_Z = DECK_Z + 4.46
DRUM_TOP_Z = DECK_Z + 5.92
UP_APEX_Z = DECK_Z + 7.42   # Hexagonal pyramidal upper roof spire apex
FINIAL_TOP_Z = DECK_Z + 8.32  # Top of dark charcoal stacked lotus-gourd finial

# Grand south staircase constants (local y from -13.95 m up to plinth edge -3.074 m; run = 10.876 m)
STAIR_N = 24                # 24 granite steps (6 balustrade bays x 4 treads per bay, 0.453 m tread)
STAIR_BAYS = 6              # 6 white-granite balustrade bays (7 lotus-bud posts per side)
STAIR_Y_TOP = -R_PLINTH * cos(pi / 6.0)  # -3.0744 m (world y = -453.47 m, meets south plinth face)
STAIR_Y_BOT = -13.95        # world y = -464.35 m (inside OSM 856024876 footprint)
STAIR_Z_BOT = -1.98         # world Z = 6.62 m (connects via apron to 6.59 m sidewalk)
STAIR_HALF_W = 1.12         # Clear stair tread half-width (2.24 m clear, 2.56 m outer balustrades)

COS6 = cos(pi / 6.0)        # 0.8660254
SIN6 = sin(pi / 6.0)        # 0.5
TAN6 = tan(pi / 6.0)        # 0.5773503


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


def linfeng_frame(m):
    return Frame(m, ANCHOR, YAW)


def _hex_ring(r):
    """Regular hexagon vertices with flat faces perpendicular to local +-Y (front & back)."""
    return [(r * cos(-2.0 * pi / 3.0 + k * pi / 3.0),
             r * sin(-2.0 * pi / 3.0 + k * pi / 3.0)) for k in range(6)]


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


def _turned(f, name, center_xy, profile_rz, mat, n=24, phase=0.0):
    """Closed solid of revolution around vertical axis at center_xy."""
    cx, cy = center_xy
    pts = []
    for r, z in profile_rz:
        for i in range(n):
            a = phase + i * tau / n
            pts.append(f.point(cx + r * cos(a), cy + r * sin(a), z))
    m_rings = len(profile_rz)
    faces = [tuple(reversed(range(n)))]
    for k in range(m_rings - 1):
        b0, b1 = k * n, (k + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((b0 + i, b0 + j, b1 + j, b1 + i))
    faces.append(tuple(range((m_rings - 1) * n, m_rings * n)))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _annular_turned(f, name, outer_prof, inner_prof, mat, n=6, phase=0.0):
    """Closed hollow polygonal ring frame (for interior ceiling trim)."""
    loop = list(outer_prof) + list(reversed(inner_prof))
    m_loop = len(loop)
    pts = []
    for r, z in loop:
        for i in range(n):
            a = phase + i * tau / n
            pts.append(f.point(r * cos(a), r * sin(a), z))
    faces = []
    for k in range(m_loop):
        b0 = k * n
        b1 = ((k + 1) % m_loop) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((b0 + i, b0 + j, b1 + j, b1 + i))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _unit(v):
    d = hypot(v[0], hypot(v[1], v[2]))
    return (v[0] / d, v[1] / d, v[2] / d) if d > 1e-12 else (0.0, 0.0, 1.0)


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1],
            a[2] * b[0] - a[0] * b[2],
            a[0] * b[1] - a[1] * b[0])


def _swept_tube(f, name, path, radii, mat, n=8):
    """Closed watertight swept circular tube along 3D polyline."""
    if isinstance(radii, (int, float)):
        radii = [float(radii)] * len(path)
    tangents = [_unit((q[0] - p[0], q[1] - p[1], q[2] - p[2])) for p, q in zip(path, path[1:])]
    b = (0.0, 0.0, 1.0) if abs(tangents[0][2]) < 0.85 else (1.0, 0.0, 0.0)
    pts = []
    for i, p in enumerate(path):
        t0 = tangents[max(i - 1, 0)]
        t1 = tangents[min(i, len(tangents) - 1)]
        td = _unit((t0[0] + t1[0], t0[1] + t1[1], t0[2] + t1[2]))
        a = _unit(_cross(b, td))
        b = _cross(td, a)
        r = radii[i]
        for k in range(n):
            u, v = r * cos(k * tau / n), r * sin(k * tau / n)
            pts.append(f.point(p[0] + a[0] * u + b[0] * v,
                               p[1] + a[1] * u + b[1] * v,
                               p[2] + a[2] * u + b[2] * v))
    faces = [tuple(reversed(range(n)))]
    for i in range(1, len(path)):
        s0, s1 = (i - 1) * n, i * n
        for k in range(n):
            j = (k + 1) % n
            faces.append((s0 + k, s0 + j, s1 + j, s1 + k))
    faces.append(tuple(range((len(path) - 1) * n, len(path) * n)))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _shell_grid(f, name, top_grid, bot_grid, mat):
    """Closed manifold thick curved roof shell from matching (nr x nc) top & bottom grids."""
    nr, nc = len(top_grid), len(top_grid[0])
    pts = [f.point(*p) for row in top_grid for p in row]
    pts += [f.point(*p) for row in bot_grid for p in row]
    off = nr * nc
    faces = []
    for i in range(nr - 1):
        for j in range(nc - 1):
            a = i * nc + j
            b = a + 1
            c = a + nc + 1
            d = a + nc
            faces.append((a, b, c, d))
            faces.append((off + d, off + c, off + b, off + a))
    for j in range(nc - 1):
        faces.append((j + 1, j, off + j, off + j + 1))
        r = (nr - 1) * nc
        faces.append((r + j, r + j + 1, off + r + j + 1, off + r + j))
    for i in range(nr - 1):
        a, d = i * nc, (i + 1) * nc
        faces.append((a, d, off + d, off + a))
        b, c = a + nc - 1, d + nc - 1
        faces.append((c, b, off + b, off + c))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _curved_arch_rib(f, name, stations, half_w, height, mat, segs=6):
    """Closed semi-cylindrical barrel-tile rib swept along a list of (pos, right, up, scale)."""
    prof = [(-1.0, 0.0)]
    for i in range(segs + 1):
        ang = pi - i * pi / segs
        prof.append((cos(ang), 0.16 + 0.84 * sin(ang)))
    prof.append((1.0, 0.0))
    m_p = len(prof)
    pts = []
    for pos, rvec, uvec, sr in stations:
        for px, pz in prof:
            rx = px * half_w * sr
            uz = pz * height * (0.72 + 0.28 * sr)
            pts.append(f.point(pos[0] + rvec[0] * rx + uvec[0] * uz,
                               pos[1] + rvec[1] * rx + uvec[1] * uz,
                               pos[2] + rvec[2] * rx + uvec[2] * uz))
    faces = [tuple(reversed(range(m_p)))]
    for i in range(len(stations) - 1):
        b0, b1 = i * m_p, (i + 1) * m_p
        for k in range(m_p):
            j = (k + 1) % m_p
            faces.append((b0 + k, b0 + j, b1 + j, b1 + k))
    faces.append(tuple(range((len(stations) - 1) * m_p, len(stations) * m_p)))
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _oriented_prism_tri(f, name, local_pts, mat):
    """Closed triangular prism (6 local points: 3 back + 3 front) with guaranteed positive volume."""
    pts = [f.point(*p) for p in local_pts]
    faces = [
        (0, 2, 1),
        (3, 4, 5),
        (0, 1, 4, 3),
        (1, 2, 5, 4),
        (2, 0, 3, 5),
    ]
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


def _extrude_glyph(f, name, glyph, x0, y0, z0, size, depth, mat, tilt=0.0):
    """Extrude a normalized 2D glyph in the XZ plane facing local -Y (optional forward tilt)."""
    pts2 = glyph['points']
    tris = glyph['faces']
    edges = glyph['edges']
    n = len(pts2)
    ct, st = cos(tilt), sin(tilt)

    def to_3d(u, v, ny):
        # Tilt forward around horizontal X axis so top leans toward -Y
        y_rot = ny * ct - v * st
        z_rot = ny * st + v * ct
        return f.point(x0 + u, y0 + y_rot, z0 + z_rot)

    pts = [to_3d(u * size, v * size, 0.0) for u, v in pts2]
    pts += [to_3d(u * size, v * size, -depth) for u, v in pts2]
    faces = [(c, b, a) for a, b, c in tris]
    faces += [(n + a, n + b, n + c) for a, b, c in tris]
    faces += [(a, b, n + b, n + a) for a, b in edges]
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh(name, pts, faces, mat)


# ---------------------------------------------------------------------------
# 1. Hexagonal Plinth, North Rear Steps, and Grand 24-Step White-Granite Stair
# ---------------------------------------------------------------------------

def _build_plinth_and_stairs(f):
    """Hexagonal granite terrace platform, 2-step north Arboretum exit, and the signature
    24-step white-granite south staircase with 6 balustrade bays (14 lotus-bud newel posts)."""
    # Deep buried foundation core (ensures zero floating on steep south ridge slope)
    f.slab('台基 · 埋地基座', _hex_ring(R_PLINTH - 0.06), SKIRT_Z, DECK_Z - 0.14, GRANITE_DARK)
    # Exposed grey granite plinth curb rim & stepped outer trim
    f.slab('台基 · 花岗岩台面', _hex_ring(R_PLINTH), DECK_Z - 0.14, DECK_Z - 0.012, GRANITE_MID)
    f.slab('台基 · 压顶边石', _hex_ring(R_PLINTH + 0.045), DECK_Z - 0.065, DECK_Z - 0.008, GRANITE_LIGHT)
    # Recessed hexagonal granite floor deck inside border
    f.slab('台基 · 亭心地坪', _hex_ring(R_PLINTH - 0.24), DECK_Z - 0.025, DECK_Z, FLOOR_STONE)

    # Individual granite curb ashlar blocks along all 6 plinth faces (readable stone joints)
    ap_p = R_PLINTH * COS6
    for k in range(6):
        bf = f.child(0.0, 0.0, k * pi / 3.0)
        half_s = R_PLINTH * SIN6
        n_blk = 6
        bw = (2.0 * half_s - 0.06) / n_blk
        for j in range(n_blk):
            bx = -half_s + 0.03 + (j + 0.5) * bw
            # Leave south front center clean where stairs join; dress all other faces
            if k == 0 and abs(bx) < STAIR_HALF_W + 0.16:
                continue
            bf.box('台基 · 分缝条石', bx, -ap_p + 0.015, DECK_Z - 0.34,
                   bw - 0.014, 0.16, 0.56, GRANITE_MID)
            bf.box('台基 · 压顶分块', bx, -ap_p - 0.005, DECK_Z - 0.032,
                   bw - 0.012, 0.22, 0.064, GRANITE_LIGHT)

    # Subtle radial & concentric floor paving grid lines inside the hexagonal deck
    for k in range(6):
        bf = f.child(0.0, 0.0, k * pi / 3.0)
        bf.box('台基 · 地面嵌条', 0.0, -ap_p + 0.28, DECK_Z + 0.003,
               2.0 * (R_PLINTH - 0.34) * SIN6, 0.022, 0.006, GRANITE_DARK)
    f.slab('台基 · 中心六角嵌花', _hex_ring(0.72), DECK_Z - 0.005, DECK_Z + 0.004, GRANITE_LIGHT)

    # North rear exit (k=3, local +Y): 2 neat granite steps down to north Arboretum footway (Z=8.85 m)
    nf = f.child(0.0, 0.0, pi)
    for i in range(2):
        y0 = -ap_p - 0.02 - i * 0.38
        y1 = y0 - 0.38
        zt = DECK_Z - 0.13 * (i + 1)
        nf.rect('北阶 · 接地石踏步', -1.18, 1.18, y1, y0, zt - 0.72, zt, GRANITE_MID)
        nf.rect('北阶 · 踏步压板', -1.20, 1.20, y1 - 0.02, y0 + 0.01, zt - 0.038, zt + 0.006, GRANITE_LIGHT)

    # --- Grand South 24-Step White-Granite Staircase (matching linfeng_stairs_zoom.jpg) ---
    run = STAIR_Y_TOP - STAIR_Y_BOT          # 11.7256 m
    rise = DECK_Z - STAIR_Z_BOT              # 2.4800 m
    tread = run / STAIR_N                    # 0.4886 m
    riser = rise / STAIR_N                   # 0.1033 m

    # Flush bottom granite threshold apron bridging from stair foot (-13.95) to sidewalk (-14.70)
    apron_top = [
        [(-STAIR_HALF_W - 0.24, -14.70, STAIR_Z_BOT - 0.03),
         (STAIR_HALF_W + 0.24, -14.70, STAIR_Z_BOT - 0.03)],
        [(-STAIR_HALF_W - 0.24, STAIR_Y_BOT + 0.05, STAIR_Z_BOT + 0.004),
         (STAIR_HALF_W + 0.24, STAIR_Y_BOT + 0.05, STAIR_Z_BOT + 0.004)],
    ]
    apron_bot = [[(x, y, z - 0.45) for x, y, z in row] for row in apron_top]
    _shell_grid(f, '台阶 · 入口接地石坪', apron_top, apron_bot, GRANITE_LIGHT)

    # Solid sloped masonry stair carriage buried deep under steps & flanking cheek walls
    car_top = [
        [(-STAIR_HALF_W - 0.22, STAIR_Y_BOT - 0.02, STAIR_Z_BOT - 0.02),
         (STAIR_HALF_W + 0.22, STAIR_Y_BOT - 0.02, STAIR_Z_BOT - 0.02)],
        [(-STAIR_HALF_W - 0.22, STAIR_Y_TOP + 0.12, DECK_Z - 0.04),
         (STAIR_HALF_W + 0.22, STAIR_Y_TOP + 0.12, DECK_Z - 0.04)],
    ]
    car_bot = [[(x, y, z - 1.35) for x, y, z in row] for row in car_top]
    _shell_grid(f, '台阶 · 埋地基座', car_top, car_bot, GRANITE_DARK)

    # 24 crisp granite steps with left/right split-slab center joint & overhanging bullnose lip
    for i in range(STAIR_N):
        y0 = STAIR_Y_BOT + i * tread
        y1 = y0 + tread + 0.02
        zt = STAIR_Z_BOT + (i + 1) * riser
        zb = zt - riser - 0.16
        # Riser block
        f.rect('台阶 · 石阶立面', -STAIR_HALF_W, STAIR_HALF_W, y0, y1, zb, zt - 0.036, GRANITE_MID)
        # Split left & right granite tread slabs with a neat center joint (clearly seen in photo!)
        joint_x = -0.14 if i % 2 == 0 else 0.14
        f.rect('台阶 · 花岗岩踏面', -STAIR_HALF_W - 0.005, joint_x - 0.006,
               y0 - 0.024, y1, zt - 0.038, zt, GRANITE_LIGHT)
        f.rect('台阶 · 花岗岩踏面', joint_x + 0.006, STAIR_HALF_W + 0.005,
               y0 - 0.024, y1, zt - 0.038, zt, GRANITE_LIGHT)
        # Crisp dark shadow reveal right under bullnose lip
        f.rect('台阶 · 踏面暗缝', -STAIR_HALF_W, STAIR_HALF_W,
               y0 - 0.012, y0 + 0.008, zt - 0.052, zt - 0.036, GRANITE_DARK)

    # Sloped white-granite side stringer curbs (垂带石) + 7 pairs of lotus-bud newel posts + 3-bar rails
    rail_x = STAIR_HALF_W + 0.12  # +/- 1.24 m (outer balustrade width = 2.64 m, matches R74 steps)
    bay_dy = run / STAIR_BAYS
    bay_dz = rise / STAIR_BAYS

    for s in (-1, 1):
        xc = s * rail_x
        # Continuous sloped side stringer / retaining cheek wall buried cleanly into grass embankment
        curb_top = [
            [(xc - 0.105, STAIR_Y_BOT - 0.08, STAIR_Z_BOT + 0.06),
             (xc + 0.105, STAIR_Y_BOT - 0.08, STAIR_Z_BOT + 0.06)],
            [(xc - 0.105, STAIR_Y_TOP + 0.12, DECK_Z + 0.06),
             (xc + 0.105, STAIR_Y_TOP + 0.12, DECK_Z + 0.06)],
        ]
        curb_bot = [[(x, y, z - 1.45) for x, y, z in row] for row in curb_top]
        _shell_grid(f, '栏板 · 白石垂带挡墙', curb_top, curb_bot, GRANITE_MID)
        # Subtle ashlar granite vertical joint strips on outer retaining wall face for realistic scale
        for p_idx in range(1, STAIR_BAYS):
            jy = STAIR_Y_BOT + p_idx * bay_dy
            jz = STAIR_Z_BOT + p_idx * bay_dz
            f.box('栏板 · 挡墙分缝线', xc + s * 0.106, jy, jz - 0.42, 0.012, 0.016, 0.96, GRANITE_DARK)

        # 7 square white-granite newel posts (望柱) with sculpted oval lotus-bud finials (荷苞柱头)
        post_pts = []
        for p_idx in range(STAIR_BAYS + 1):
            py = STAIR_Y_BOT + p_idx * bay_dy
            pz = STAIR_Z_BOT + p_idx * bay_dz
            post_h = 0.88
            # Square shaft with slightly widened plinth foot & chamfered neck cap
            f.box('栏板 · 白石望柱', xc, py, pz + post_h * 0.5, 0.162, 0.162, post_h + 0.08, GRANITE_LIGHT)
            f.box('栏板 · 望柱柱座', xc, py, pz + 0.06, 0.188, 0.188, 0.14, GRANITE_MID)
            f.box('栏板 · 望柱柱帽', xc, py, pz + post_h + 0.025, 0.178, 0.178, 0.042, GRANITE_LIGHT)
            # Carved ovoid lotus-bud finial (莲花苞柱头, 14-sided turned bud with petal base collar)
            z_bud = pz + post_h + 0.044
            bud_prof = [
                (0.062, z_bud),
                (0.070, z_bud + 0.024),
                (0.056, z_bud + 0.042),
                (0.074, z_bud + 0.082),
                (0.076, z_bud + 0.124),
                (0.066, z_bud + 0.162),
                (0.046, z_bud + 0.194),
                (0.020, z_bud + 0.214),
                (0.006, z_bud + 0.222),
            ]
            _turned(f, '栏板 · 荷苞柱头', (xc, py), bud_prof, GRANITE_LIGHT, n=14)
            post_pts.append((py, pz))

        # 6 sloped balustrade bays: 3 parallel horizontal granite rails (inset into posts, zero coplanar caps)
        for p_idx in range(STAIR_BAYS):
            y0, z0 = post_pts[p_idx]
            y1, z1 = post_pts[p_idx + 1]
            t_in = 0.032
            ya = y0 + (y1 - y0) * t_in
            za = z0 + (z1 - z0) * t_in
            yb = y1 - (y1 - y0) * t_in
            zb = z1 - (z1 - z0) * t_in
            # Top beveled handrail
            f.bar('栏板 · 白石扶手', (xc, ya, za + 0.78), (xc, yb, zb + 0.78), 0.128, 0.105, GRANITE_LIGHT)
            f.bar('栏板 · 扶手压顶', (xc, ya, za + 0.84), (xc, yb, zb + 0.84), 0.098, 0.032, GRANITE_LIGHT)
            # Middle horizontal bar
            f.bar('栏板 · 白石中横栏', (xc, ya, za + 0.48), (xc, yb, zb + 0.48), 0.086, 0.088, GRANITE_LIGHT)
            # Lower base bar
            f.bar('栏板 · 白石下横栏', (xc, ya, za + 0.18), (xc, yb, zb + 0.18), 0.096, 0.105, GRANITE_MID)


# ---------------------------------------------------------------------------
# 2. Six Chestnut-Mahogany Columns, Turned Granite Bases & 4-Sided Benches
# ---------------------------------------------------------------------------

def _build_columns_and_benches(f):
    """Six slightly entasised mahogany columns with turned stone drum bases and four
    curved dark-mahogany wooden Meirenkao benches (leaving South & North bays open)."""
    cols = _hex_ring(R_COL)
    for cx, cy in cols:
        # Turned pale-grey granite drum column base (鼓墩柱础)
        base_prof = [
            (0.225, DECK_Z - 0.015),
            (0.225, DECK_Z + 0.042),
            (0.195, DECK_Z + 0.072),
            (0.212, DECK_Z + 0.132),
            (0.205, DECK_Z + 0.186),
            (0.172, DECK_Z + 0.224),
            (COL_R_BOT + 0.008, DECK_Z + COL_BASE_H),
        ]
        _turned(f, '柱础 · 青白石鼓墩', (cx, cy), base_prof, COL_BASE, n=20)
        # Tapered dark mahogany cylindrical column shaft
        shaft_prof = [
            (COL_R_BOT, DECK_Z + COL_BASE_H - 0.01),
            (COL_R_BOT * 0.985, DECK_Z + 1.40),
            (COL_R_TOP * 1.02, DECK_Z + 2.80),
            (COL_R_TOP, COL_TOP_Z + 0.08),
        ]
        _turned(f, '亭柱 · 暗栗红圆柱', (cx, cy), shaft_prof, MAHOGANY, n=20)
        # Decorative turquoise-and-gold painted collar capital band visible at top of columns
        cap_prof = [
            (COL_R_TOP + 0.004, COL_TOP_Z - 0.34),
            (COL_R_TOP + 0.012, COL_TOP_Z - 0.30),
            (COL_R_TOP + 0.012, COL_TOP_Z - 0.02),
            (COL_R_TOP + 0.004, COL_TOP_Z + 0.02),
        ]
        _turned(f, '亭柱 · 青绿彩绘柱头', (cx, cy), cap_prof, TEAL_PAINT, n=20)

    # Four non-entrance bays (k = 1, 2, 4, 5): curved mahogany wooden Meirenkao benches
    # (South k=0 and North k=3 stay completely open as verified in linfengting.jpg & arb_2.jpg)
    ap_c = R_COL * COS6
    half_span = R_COL * SIN6 - 0.16  # clear span between column shafts (~1.27 m half-span)
    seat_z = DECK_Z + 0.46
    for k in (1, 2, 4, 5):
        bf = f.child(0.0, 0.0, k * pi / 3.0)
        # Curved wooden bench seat slats (4 longitudinal dark-mahogany slats)
        for j in range(4):
            sy = -ap_c + 0.17 - j * 0.105
            bf.box('美人靠 · 栗红木坐条', 0.0, sy, seat_z, 2.0 * half_span + 0.04, 0.088, 0.036, MAHOGANY)
        # Front & back seat apron rails
        bf.box('美人靠 · 坐凳前枋', 0.0, -ap_c + 0.21, seat_z - 0.042, 2.0 * half_span, 0.048, 0.068, MAHOGANY_DARK)
        bf.box('美人靠 · 坐凳后枋', 0.0, -ap_c - 0.16, seat_z - 0.042, 2.0 * half_span, 0.048, 0.068, MAHOGANY_DARK)
        # Three pairs of contoured wooden bench legs grounded to floor deck
        for lx in (-0.82, 0.0, 0.82):
            bf.box('美人靠 · 木凳立腿', lx, -ap_c + 0.16, DECK_Z + 0.22, 0.068, 0.068, 0.44, MAHOGANY_DARK)
            bf.box('美人靠 · 木凳立腿', lx, -ap_c - 0.14, DECK_Z + 0.22, 0.068, 0.068, 0.44, MAHOGANY_DARK)
            bf.box('美人靠 · 腿间拉档', lx, -ap_c + 0.01, DECK_Z + 0.16, 0.048, 0.30, 0.046, MAHOGANY_DARK)
        # Curved S-profile goose-neck backrest balusters (11 curved wooden ribs per bay)
        n_bars = 11
        for i in range(n_bars):
            bx = -half_span + 0.12 + (2.0 * half_span - 0.24) * i / (n_bars - 1)
            curve = [
                (bx, -ap_c - 0.15, seat_z - 0.02),
                (bx, -ap_c - 0.24, seat_z + 0.13),
                (bx, -ap_c - 0.30, seat_z + 0.29),
                (bx, -ap_c - 0.26, seat_z + 0.44),
                (bx, -ap_c - 0.18, seat_z + 0.56),
            ]
            _swept_tube(bf, '美人靠 · 鹅颈弯背条', curve, 0.020, MAHOGANY, n=8)
        # Continuous sculpted top armrest rail & intermediate horizontal rail
        bf.box('美人靠 · 鹅颈扶手', 0.0, -ap_c - 0.18, seat_z + 0.57,
               2.0 * half_span + 0.08, 0.088, 0.048, MAHOGANY)
        bf.box('美人靠 · 靠背中横档', 0.0, -ap_c - 0.29, seat_z + 0.29,
               2.0 * half_span + 0.04, 0.042, 0.046, MAHOGANY_DARK)


# ---------------------------------------------------------------------------
# 3. Lingnan Polychrome Entablature, Stepped Fretwork, Plaque & Couplet Boards
# ---------------------------------------------------------------------------

def _build_stepped_fret(bf, x0, x1, y_c, z0, z1, n_cells=5):
    """Openwork Lingnan stepped-fret lattice (步步锦挂落, matching linfeng_couplets_crop.jpg)."""
    t = 0.032
    d = 0.040
    # Outer top, bottom & end frame bars
    bf.rect('挂落 · 步步锦框', x0, x1, y_c - d * 0.5, y_c + d * 0.5, z1 - t, z1, MAHOGANY_DARK)
    bf.rect('挂落 · 步步锦框', x0, x1, y_c - d * 0.5, y_c + d * 0.5, z0, z0 + t, MAHOGANY_DARK)
    bf.rect('挂落 · 步步锦框', x0, x0 + t, y_c - d * 0.5, y_c + d * 0.5, z0 + t * 0.5, z1 - t * 0.5, MAHOGANY_DARK)
    bf.rect('挂落 · 步步锦框', x1 - t, x1, y_c - d * 0.5, y_c + d * 0.5, z0 + t * 0.5, z1 - t * 0.5, MAHOGANY_DARK)
    zm = (z0 + z1) * 0.5
    cw = (x1 - x0) / n_cells
    bar_w = 0.028
    # Horizontal mid-line & alternating stepped key rectangles
    bf.rect('挂落 · 步步锦棂条', x0 + t * 0.5, x1 - t * 0.5, y_c - d * 0.42, y_c + d * 0.42,
            zm - bar_w * 0.5, zm + bar_w * 0.5, MAHOGANY_DARK)
    for i in range(n_cells):
        cx0 = x0 + i * cw
        cx1 = cx0 + cw
        xm = (cx0 + cx1) * 0.5
        if i > 0:
            bf.rect('挂落 · 步步锦棂条', cx0 - bar_w * 0.5, cx0 + bar_w * 0.5,
                    y_c - d * 0.42, y_c + d * 0.42, z0 + t * 0.5, z1 - t * 0.5, MAHOGANY_DARK)
        # Alternating upper/lower inset rectangular meander loops
        if i % 2 == 0:
            bf.rect('挂落 · 步步锦棂条', xm - bar_w * 0.5, xm + bar_w * 0.5,
                    y_c - d * 0.42, y_c + d * 0.42, zm, z1 - t * 0.5, MAHOGANY_DARK)
            bf.rect('挂落 · 步步锦棂条', cx0 + cw * 0.22, cx1 - cw * 0.22,
                    y_c - d * 0.42, y_c + d * 0.42, z0 + (zm - z0) * 0.48 - bar_w * 0.5,
                    z0 + (zm - z0) * 0.48 + bar_w * 0.5, MAHOGANY_DARK)
            for sx in (cx0 + cw * 0.22, cx1 - cw * 0.22):
                bf.rect('挂落 · 步步锦棂条', sx - bar_w * 0.5, sx + bar_w * 0.5,
                        y_c - d * 0.42, y_c + d * 0.42, z0 + t * 0.5, zm, MAHOGANY_DARK)
        else:
            bf.rect('挂落 · 步步锦棂条', xm - bar_w * 0.5, xm + bar_w * 0.5,
                    y_c - d * 0.42, y_c + d * 0.42, z0 + t * 0.5, zm, MAHOGANY_DARK)
            bf.rect('挂落 · 步步锦棂条', cx0 + cw * 0.22, cx1 - cw * 0.22,
                    y_c - d * 0.42, y_c + d * 0.42, zm + (z1 - zm) * 0.52 - bar_w * 0.5,
                    zm + (z1 - zm) * 0.52 + bar_w * 0.5, MAHOGANY_DARK)
            for sx in (cx0 + cw * 0.22, cx1 - cw * 0.22):
                bf.rect('挂落 · 步步锦棂条', sx - bar_w * 0.5, sx + bar_w * 0.5,
                        y_c - d * 0.42, y_c + d * 0.42, zm, z1 - t * 0.5, MAHOGANY_DARK)


def _build_polychrome_beam(bf, half_w, y_c, z0, z1, inner_also=True):
    """Lingnan polychrome beam (青绿苏式彩画额枋): cobalt-blue outer frame, emerald-green
    end wraps, warm lime-gold inner molding, and pale cream-ivory center cartouche."""
    # Core structural cobalt-blue architrave beam
    bf.rect('额枋 · 青蓝彩画枋', -half_w, half_w, y_c - 0.10, y_c + 0.10, z0, z1, BLUE_PAINT)
    # Emerald-green lower soffit & end collar bands
    bf.rect('额枋 · 翠绿彩边', -half_w - 0.02, half_w + 0.02, y_c - 0.115, y_c + 0.115,
            z0 - 0.032, z0 + 0.012, GREEN_PAINT)
    bf.rect('额枋 · 翠绿彩边', -half_w - 0.02, half_w + 0.02, y_c - 0.115, y_c + 0.115,
            z1 - 0.012, z1 + 0.032, GREEN_PAINT)
    for sx in (-1, 1):
        ex0, ex1 = sorted((sx * (half_w - 0.26), sx * (half_w - 0.02)))
        bf.rect('额枋 · 青绿箍头', ex0, ex1, y_c - 0.112, y_c + 0.112, z0 + 0.01, z1 - 0.01, TEAL_PAINT)
    # Raised cream-ivory central cartouche (包袱彩画芯板) with lime-gold inner rim & corner chamfers
    cw = max(0.28, half_w - 0.40)
    ch = (z1 - z0) * 0.66
    zc = (z0 + z1) * 0.5
    signs = (-1, 1) if inner_also else (-1,)
    for sf in signs:
        fy = y_c + sf * 0.102
        bf.box('额枋 · 彩画金绿框', 0.0, fy + sf * 0.006, zc, 2.0 * cw + 0.10, 0.016, ch + 0.06, LIME_GOLD)
        bf.box('额枋 · 米白彩画芯板', 0.0, fy + sf * 0.012, zc, 2.0 * cw, 0.014, ch, CREAM_PANEL)
        # Traditional Lingnan bracket-corner cloud scrolls & delicate ink-sage inner motif inside cartouche
        for sx in (-1, 1):
            bf.box('额枋 · 彩画端饰', sx * (cw - 0.055), fy + sf * 0.016, zc, 0.055, 0.008, ch * 0.72, BLUE_PAINT)
            bf.box('额枋 · 彩画端饰', sx * (cw - 0.115), fy + sf * 0.016, zc, 0.032, 0.008, ch * 0.48, TEAL_PAINT)
        bf.box('额枋 · 彩画墨纹饰', 0.0, fy + sf * 0.016, zc + ch * 0.08, cw * 0.54, 0.007, ch * 0.10, TEAL_PAINT)
        bf.box('额枋 · 彩画墨纹饰', 0.0, fy + sf * 0.016, zc - ch * 0.10, cw * 0.36, 0.007, ch * 0.08, GREEN_PAINT)


def _build_entablature_plaque_and_couplets(f):
    """All 6 polychrome upper beams, lower stepped-fretwork panels, interior polychrome ring beams,
    tilted black-gold '林风亭' plaque, and two hanging vertical column couplet boards."""
    ap_c = R_COL * COS6
    half_s = R_COL * SIN6  # 1.430 m
    beam_z0 = DECK_Z + 3.04
    beam_z1 = DECK_Z + 3.54

    for k in range(6):
        bf = f.child(0.0, 0.0, k * pi / 3.0)
        # Main upper polychrome architrave beam on all 6 sides
        _build_polychrome_beam(bf, half_s - 0.06, -ap_c, beam_z0, beam_z1, inner_also=True)
        # Stepped-fret lattice (步步锦挂落) hanging cleanly below beam
        # South (k=0) and North (k=3) entrance bays sit higher for >=2.42 m headroom; side bays slightly deeper
        fret_z0 = DECK_Z + 2.46 if k in (0, 3) else DECK_Z + 2.34
        _build_stepped_fret(bf, -half_s + 0.14, half_s - 0.14, -ap_c, fret_z0, beam_z0 - 0.02, n_cells=5)
        # Side corner drop-brackets (雀替) beneath fretwork on the 4 non-entrance side bays
        if k not in (0, 3):
            for sx in (-1, 1):
                qx0, qx1 = sorted((sx * (half_s - 0.14), sx * (half_s - 0.50)))
                bf.rect('挂落 · 转角花牙', qx0, qx1, -ap_c - 0.022, -ap_c + 0.022,
                        fret_z0 - 0.24, fret_z0 + 0.01, MAHOGANY_DARK)

    # Interior concentric hexagonal polychrome tie-beams (cleanly mitered to hexagon vertices)
    for rad_in, zb_in, zt_in in ((2.08, DECK_Z + 3.26, DECK_Z + 3.64),
                                 (1.56, DECK_Z + 3.68, DECK_Z + 4.02)):
        ap_i = rad_in * COS6
        hs_i = rad_in * SIN6 - 0.03
        for k in range(6):
            bf = f.child(0.0, 0.0, k * pi / 3.0)
            _build_polychrome_beam(bf, hs_i, -ap_i, zb_in, zt_in, inner_also=False)
    # Recessed dark-wood interior hexagonal ceiling cap, radial ribs, framed green border & lotus medallion
    f.slab('亭内 · 叠级天花顶板', _hex_ring(1.60), DECK_Z + 4.00, DECK_Z + 4.10, MAHOGANY_DARK)
    for cx, cy in _hex_ring(1.42):
        f.bar('亭内 · 天花放射梁', (cx * 0.16, cy * 0.16, DECK_Z + 3.98), (cx, cy, DECK_Z + 3.98), 0.075, 0.065, MAHOGANY)
    _turned(f, '亭内 · 中心莲盘', (0.0, 0.0), [
        (0.32, DECK_Z + 4.01), (0.32, DECK_Z + 3.96), (0.22, DECK_Z + 3.93),
        (0.12, DECK_Z + 3.91), (0.04, DECK_Z + 3.90),
    ], GOLD, n=18)
    _annular_turned(
        f, '亭内 · 天花彩绘井口',
        [(1.56, DECK_Z + 3.95), (1.56, DECK_Z + 4.03)],
        [(1.34, DECK_Z + 3.95), (1.34, DECK_Z + 4.03)],
        GREEN_PAINT, n=6, phase=-2.0 * pi / 3.0,
    )

    # --- Front Plaque '林风亭' (South k=0 bay, right-to-left: 林 on +X right, 风 center, 亭 on -X left) ---
    tilt = radians(7.0)
    pw, ph, pd = 1.56, 0.56, 0.055
    py_c = -ap_c - 0.145
    pz_c = DECK_Z + 3.28
    # Tilted plaque frame helper
    ct, st = cos(tilt), sin(tilt)

    def _plaque_box(label, lx, ly, lz, w, d, h, mat):
        # Build rotated box tilted by +tilt around local X at (0, py_c, pz_c)
        hw, hd, hh = w * 0.5, d * 0.5, h * 0.5
        corners = []
        for sz in (-1, 1):
            for sy in (-1, 1):
                for sx in (-1, 1):
                    ux = lx + sx * hw
                    uy = ly + sy * hd
                    uz = lz + sz * hh
                    wy = py_c + uy * ct - uz * st
                    wz = pz_c + uy * st + uz * ct
                    corners.append(f.point(ux, wy, wz))
        faces = [
            (0, 2, 3, 1), (4, 5, 7, 6),
            (0, 1, 5, 4), (2, 6, 7, 3),
            (0, 4, 6, 2), (1, 3, 7, 5),
        ]
        faces = _ensure_positive_volume(corners, faces)
        f.m.mesh(label, corners, faces, mat)

    # Main black lacquer plaque board + cleats + outer & inner double gold border frames
    _plaque_box('匾额 · 黑漆匾板', 0.0, 0.0, 0.0, pw, pd, ph, PLAQUE_BG)
    for sx in (-0.54, 0.54):
        f.bar('匾额 · 后侧挂撑', (sx, -ap_c - 0.08, pz_c + 0.10),
              (sx, py_c + 0.01, pz_c + 0.10), 0.045, 0.045, MAHOGANY_DARK)
    # Double gold border trim (outer rim + delicate inner hairline matching linfeng_couplets_crop.jpg)
    for bw_off, bh_off, thick, d_out in ((0.0, 0.0, 0.036, 0.012), (0.048, 0.048, 0.014, 0.014)):
        fw, fh = pw - 2.0 * bw_off, ph - 2.0 * bh_off
        for sz in (-1, 1):
            _plaque_box('匾额 · 金边框', 0.0, -pd * 0.5 - d_out * 0.5, sz * (fh * 0.5 - thick * 0.5),
                        fw, d_out, thick, GOLD)
        for sx in (-1, 1):
            _plaque_box('匾额 · 金边框', sx * (fw * 0.5 - thick * 0.5), -pd * 0.5 - d_out * 0.5, 0.0,
                        thick, d_out, fh - 2.0 * thick + 0.004, GOLD)

    # 3D Gilded Running-Script Calligraphy '林 风 亭' (right-to-left: 亭 < 风 < 林 along +X)
    glyphs = json.loads((Path(__file__).resolve().parent / 'linfeng_lettering.json').read_text(encoding='utf8'))
    for ch, gx in (('林', 0.38), ('风', 0.02), ('亭', -0.34)):
        _extrude_glyph(f, '匾额 · 金字' + ch, glyphs[ch], gx, py_c - pd * 0.5 - 0.002,
                       pz_c, 0.285, 0.016, GOLD, tilt=tilt)
    # Small vertical left colophon stroke trace visible at left end of plaque (slender, no invented text)
    for j in range(5):
        _plaque_box('匾额 · 左侧落款刻痕', -0.60, -pd * 0.5 - 0.005, 0.115 - j * 0.048,
                    0.015 if j % 2 == 0 else 0.020, 0.006, 0.022, GOLD)

    # --- Two Hanging Vertical Couplet Boards on Front Columns (-120 deg & -60 deg) ---
    # Exact couplet text is not 100% legible in available photos; represent authentic black-lacquer
    # boards with thin gold border frames and organic shallow calligraphic brush-stroke traces.
    cw_b, ch_b, cd_b = 0.215, 1.56, 0.034
    cz_b = DECK_Z + 2.34
    for sx, side_lbl in ((-1, '左'), (1, '右')):
        cx_b = sx * half_s
        cy_b = -ap_c - COL_R_BOT - 0.022
        f.box('楹联 · 黑漆联板', cx_b, cy_b, cz_b, cw_b, cd_b, ch_b, PLAQUE_BG)
        # Mounting cleats to front column shaft
        for zc_c in (cz_b - 0.56, cz_b + 0.56):
            f.box('楹联 · 固定挂件', cx_b, cy_b + 0.025, zc_c, 0.08, 0.04, 0.04, MAHOGANY_DARK)
        # Thin gold outer trim line
        for sz in (-1, 1):
            f.box('楹联 · 金边线', cx_b, cy_b - cd_b * 0.5 - 0.003, sz * (ch_b * 0.5 - 0.012) + cz_b,
                  cw_b - 0.012, 0.008, 0.012, GOLD)
        for sd in (-1, 1):
            f.box('楹联 · 金边线', cx_b + sd * (cw_b * 0.5 - 0.010), cy_b - cd_b * 0.5 - 0.003, cz_b,
                  0.012, 0.008, ch_b - 0.024, GOLD)
        # Seven varied delicate brushed-gold calligraphic stroke clusters per couplet (unverified text)
        stroke_patterns = (
            ((-0.020, 0.030, 0.044, 0.010), (0.000, 0.000, 0.012, 0.072), (0.016, -0.022, 0.038, 0.010)),
            ((-0.018, 0.018, 0.010, 0.056), (0.012, 0.024, 0.036, 0.010), (0.006, -0.014, 0.048, 0.010)),
            ((0.000, 0.028, 0.054, 0.010), (-0.018, -0.004, 0.010, 0.048), (0.018, -0.008, 0.010, 0.050)),
            ((-0.012, 0.026, 0.046, 0.010), (0.010, 0.002, 0.034, 0.010), (-0.006, -0.026, 0.052, 0.010)),
            ((0.000, 0.022, 0.012, 0.052), (-0.022, -0.006, 0.028, 0.010), (0.018, -0.018, 0.034, 0.010)),
            ((-0.016, 0.020, 0.036, 0.010), (0.016, 0.010, 0.010, 0.058), (-0.008, -0.020, 0.042, 0.010)),
            ((0.000, 0.030, 0.050, 0.010), (-0.012, -0.002, 0.010, 0.054), (0.014, -0.014, 0.034, 0.010)),
        )
        for j, pats in enumerate(stroke_patterns):
            gz_t = cz_b + 0.57 - j * 0.19
            for dx_p, dz_p, sw_p, sh_p in pats:
                f.box('楹联 · 浅刻金字残迹', cx_b + dx_p * sx, cy_b - cd_b * 0.5 - 0.0025, gz_t + dz_p,
                      sw_p, 0.004, sh_p, GOLD)


# ---------------------------------------------------------------------------
# 4. Lower Hexagonal Sweeping Double-Curved Roof (下檐六角高翘青灰筒瓦顶)
# ---------------------------------------------------------------------------

def _lower_surface(u, v):
    """Parametric lower hexagonal roof face in bay-local coordinates (u in [-1,1], v in [0,1]).
    Strong Lingnan sweeping upward wing-corner curvature matching arb2_roof_drum_zoom.jpg."""
    a_in = R_DRUM * COS6 - 0.02      # 1.418 m (drum junction)
    a_out = 3.58                     # 3.58 m mid-eave apothem (corner radius = 4.13 m + flare)
    flare = 0.56 * (v ** 2.2) * (u ** 4)
    y_dist = a_in + (a_out - a_in) * v + flare
    x = u * y_dist * TAN6
    z_in = DECK_Z + 4.56
    z_eave = DECK_Z + 3.44
    # Deep concave roof slope (举折) + soaring dramatic Lingnan corner upturn (高翘飞檐)
    z_slope = z_in - (z_in - z_eave) * (0.42 * v + 0.58 * (v ** 1.55))
    z_lift = 0.88 * (v ** 2.35) * (abs(u) ** 2.65)
    return (x, -y_dist, z_slope + z_lift)


def _upper_surface(u, v):
    """Parametric upper hexagonal pyramidal spire roof face (u in [-1,1], v in [0,1]).
    v=0 is the hexagonal spire apex, v=1 is the dramatic upturned upper eave."""
    a_in = 0.14
    a_out = 2.48                     # mid-eave apothem (corner radius ~ 2.86 m + 0.54 m flare)
    flare = 0.54 * (v ** 2.2) * (u ** 4)
    y_dist = a_in + (a_out - a_in) * v + flare
    x = u * y_dist * TAN6
    z_in = UP_APEX_Z
    z_eave = DECK_Z + 5.74
    z_slope = z_in - (z_in - z_eave) * (0.34 * v + 0.66 * (v ** 1.65))
    z_lift = 0.96 * (v ** 2.40) * (abs(u) ** 2.60)
    return (x, -y_dist, z_slope + z_lift)


def _surface_frame(surf_fn, u, v):
    """Return (pos, right_u, down_v, up_normal) on a parametric roof face."""
    p = surf_fn(u, v)
    du = 0.012
    dv = 0.012
    u0, u1 = max(-1.0, u - du), min(1.0, u + du)
    v0, v1 = max(0.0, v - dv), min(1.06, v + dv)
    pu0, pu1 = surf_fn(u0, v), surf_fn(u1, v)
    pv0, pv1 = surf_fn(u, v0), surf_fn(u, v1)
    ru = _unit((pu1[0] - pu0[0], pu1[1] - pu0[1], pu1[2] - pu0[2]))
    tv = _unit((pv1[0] - pv0[0], pv1[1] - pv0[1], pv1[2] - pv0[2]))
    # Ensure upward surface normal (+Z component)
    nv = _unit(_cross(tv, ru))
    if nv[2] < 0:
        nv = (-nv[0], -nv[1], -nv[2])
    return p, ru, tv, nv


def _build_hex_roof_tier(f, surf_fn, prefix, n_ribs, r_bracket_in, z_bracket_in,
                         horn_dr, horn_dz, drum_collar=False):
    """Build one complete hexagonal double-curved Cantonese tiled roof tier:
    exposed pale rafters, green cantilevered diagonal corner brackets, cinnabar-red curved fascia,
    roof boarding, charcoal pan-tile bed, 3D curved barrel tiles, circular Wadang caps,
    downward Dishui drip-tiles, soaring ridges with white-lime fillets, and optional drum collar."""
    nu, nv = 12, 8
    for k in range(6):
        bf = f.child(0.0, 0.0, k * pi / 3.0)

        # 1. Exposed pale grey-cream flying rafters fanning underneath overhanging eave
        for r_idx in range(n_ribs):
            u_r = -0.88 + 1.76 * r_idx / (n_ribs - 1)
            p0 = surf_fn(u_r, 0.20)
            p1 = surf_fn(u_r, 0.995)
            bf.bar(prefix + ' · 浅白飞椽',
                   (p0[0], p0[1], p0[2] - 0.088),
                   (p1[0], p1[1], p1[2] - 0.082),
                   0.048, 0.056, RAFTER_PALE)

        # 2. Prominent emerald-green stepped diagonal cantilevered corner bracket beam (绿彩角梁托)
        # Lies along right hip diagonal (u = +1, direction (SIN6, -COS6)) matching arb2_roof_drum_zoom.jpg
        hx, hy = SIN6, -COS6
        p_hip_mid = surf_fn(1.0, 0.72)
        p_hip_tip = surf_fn(1.0, 0.98)
        # Main sloped green bracket beam projecting out from column capital toward corner eave
        bf.bar(prefix + ' · 绿彩翘角托梁',
               (hx * r_bracket_in, hy * r_bracket_in, z_bracket_in),
               (p_hip_tip[0] - hx * 0.08, p_hip_tip[1] - hy * 0.08, p_hip_tip[2] - 0.14),
               0.145, 0.165, GREEN_PAINT)
        # Stepped lower scroll bracket & pale-gold side relief trim on corner beam
        bf.bar(prefix + ' · 绿彩托梁下垫',
               (hx * (r_bracket_in + 0.06), hy * (r_bracket_in + 0.06), z_bracket_in - 0.12),
               (p_hip_mid[0], p_hip_mid[1], p_hip_mid[2] - 0.24),
               0.120, 0.115, GREEN_PAINT)
        bf.bar(prefix + ' · 托梁浅金底线',
               (hx * (r_bracket_in + 0.10), hy * (r_bracket_in + 0.10), z_bracket_in - 0.18),
               (p_hip_mid[0], p_hip_mid[1], p_hip_mid[2] - 0.30),
               0.085, 0.036, LIME_GOLD)

        # 3. Bold cinnabar-red curved outer eave fascia board (朱红弯曲连檐封板, smoothly tapered at wing tips)
        fascia_top, fascia_bot = [], []
        for iu in range(nu + 1):
            u = -0.994 + 1.988 * iu / nu
            p_b = surf_fn(u, 0.945)
            p_f = surf_fn(u, 1.012)
            # Gently taper depth near upturned corner wings so fascia meets ridge cleanly
            f_dep = 0.118 - 0.036 * (abs(u) ** 2.4)
            fascia_top.append([(p_b[0], p_b[1], p_b[2] - 0.020), (p_f[0], p_f[1], p_f[2] - 0.020)])
            fascia_bot.append([(p_b[0], p_b[1], p_b[2] - f_dep), (p_f[0], p_f[1], p_f[2] - f_dep)])
        _shell_grid(bf, prefix + ' · 朱红连檐封板', fascia_top, fascia_bot, CINNABAR_RIM)

        # 4. Watertight pale eaves boarding (望板) + dark charcoal pan-tile bed (青灰底瓦面)
        board_top, board_bot = [], []
        pan_top, pan_bot = [], []
        for iv in range(nv + 1):
            v = iv / nv
            bt_row, bb_row, pt_row, pb_row = [], [], [], []
            for iu in range(nu + 1):
                u = -1.0 + 2.0 * iu / nu
                p, _, _, nvec = _surface_frame(surf_fn, u, v)
                bt_row.append((p[0] - nvec[0] * 0.008, p[1] - nvec[1] * 0.008, p[2] - nvec[2] * 0.008))
                bb_row.append((p[0] - nvec[0] * 0.068, p[1] - nvec[1] * 0.068, p[2] - nvec[2] * 0.068))
                pt_row.append((p[0] + nvec[0] * 0.028, p[1] + nvec[1] * 0.028, p[2] + nvec[2] * 0.028))
                pb_row.append((p[0] - nvec[0] * 0.006, p[1] - nvec[1] * 0.006, p[2] - nvec[2] * 0.006))
            board_top.append(bt_row)
            board_bot.append(bb_row)
            pan_top.append(pt_row)
            pan_bot.append(pb_row)
        _shell_grid(bf, prefix + ' · 浅白屋面望板', board_top, board_bot, RAFTER_PALE)
        _shell_grid(bf, prefix + ' · 青灰底瓦面', pan_top, pan_bot, TILE_PAN)

        # 5. Curved 3D Cantonese dark-charcoal barrel tile ribs + circular Wadang + downward Dishui
        for r_idx in range(n_ribs):
            u_rib = -0.935 + 1.870 * r_idx / (n_ribs - 1)
            stations = []
            for iv in range(11):
                v = 0.02 + 0.998 * iv / 10.0
                p, rvec, tvec, nvec = _surface_frame(surf_fn, u_rib, v)
                p_lift = (p[0] + nvec[0] * 0.022, p[1] + nvec[1] * 0.022, p[2] + nvec[2] * 0.022)
                sr = (0.34 + 0.66 * v) if not drum_collar else (0.64 + 0.36 * v)
                stations.append((p_lift, rvec, nvec, sr))
            _curved_arch_rib(bf, prefix + ' · 青灰曲面筒瓦', stations, 0.056, 0.054, TILE_CHARCOAL, segs=6)

            # Circular charcoal Wadang end-cap (瓦当) seated coaxially at eave tip
            p_end, rvec, tvec, nvec = _surface_frame(surf_fn, u_rib, 1.015)
            w0 = (p_end[0] + nvec[0] * 0.028 - tvec[0] * 0.015,
                  p_end[1] + nvec[1] * 0.028 - tvec[1] * 0.015,
                  p_end[2] + nvec[2] * 0.028 - tvec[2] * 0.015)
            w1 = (p_end[0] + nvec[0] * 0.028 + tvec[0] * 0.024,
                  p_end[1] + nvec[1] * 0.028 + tvec[1] * 0.024,
                  p_end[2] + nvec[2] * 0.028 + tvec[2] * 0.024)
            bf.rod(prefix + ' · 青灰瓦当', w0, w1, 0.052, TILE_PAN, n=10)

            # Downward-pointing triangular Dishui drip-tile (滴水) hanging cleanly in -Z
            if r_idx < n_ribs - 1:
                u_mid = u_rib + 1.870 / (n_ribs - 1) * 0.5
                p_d, rv, tv, _ = _surface_frame(surf_fn, u_mid, 1.012)
                w_d, h_d, t_d = 0.048, 0.068, 0.018
                d_local = []
                for sign_t in (-0.5, 0.5):
                    ot = sign_t * t_d
                    for du_l, dz_l in ((-w_d, 0.010), (w_d, 0.010), (0.0, -h_d)):
                        d_local.append((
                            p_d[0] + rv[0] * du_l + tv[0] * ot,
                            p_d[1] + rv[1] * du_l + tv[1] * ot,
                            p_d[2] + dz_l + tv[2] * ot,
                        ))
                _oriented_prism_tri(bf, prefix + ' · 青灰滴水', d_local, TILE_PAN)

        # 6. Dramatic soaring upturned ridge (高翘细尖垂脊) + slender white-lime edge fillet tucked cleanly underneath
        ridge_pts, ridge_r = [], []
        lime_pts, lime_r = [], []
        for s in range(13):
            t = s / 12.0
            p, _, _, nvec = _surface_frame(surf_fn, 1.0, 0.01 + 1.005 * t)
            ridge_pts.append((p[0] + nvec[0] * 0.072, p[1] + nvec[1] * 0.072, p[2] + nvec[2] * 0.072))
            ridge_r.append(0.076 - 0.014 * t)
            if s <= 11:
                lime_pts.append((p[0] + nvec[0] * 0.032, p[1] + nvec[1] * 0.032, p[2] + nvec[2] * 0.032))
                lime_r.append(0.056 - 0.012 * t)
        p_tip = ridge_pts[-1]
        for j in range(1, 7):
            tt = j / 6.0
            dr_out = horn_dr * tt - 0.16 * (tt ** 2.4)
            dz_up = horn_dz * (tt ** 1.38)
            ridge_pts.append((p_tip[0] + hx * dr_out, p_tip[1] + hy * dr_out, p_tip[2] + dz_up))
            ridge_r.append(0.058 * (1.0 - 0.78 * tt) + 0.011)
        _swept_tube(bf, prefix + ' · 青灰垂脊与高翘飞角', ridge_pts, ridge_r, TILE_CHARCOAL, n=8)
        _swept_tube(bf, prefix + ' · 垂脊白灰边线', lime_pts, lime_r, RIDGE_LIME, n=6)

        # Optional lower-roof collar ridge wrapping the base of the hexagonal clerestory drum
        if drum_collar:
            p_l = surf_fn(-0.99, 0.0)
            p_r = surf_fn(0.99, 0.0)
            bf.bar('下檐 · 鼓座围脊', (p_l[0], p_l[1], p_l[2] + 0.05),
                   (p_r[0], p_r[1], p_r[2] + 0.05), 0.14, 0.12, TILE_PAN)
            bf.bar('下檐 · 鼓座围脊盖瓦', (p_l[0], p_l[1] - 0.012, p_l[2] + 0.125),
                   (p_r[0], p_r[1] - 0.012, p_r[2] + 0.125), 0.10, 0.058, TILE_CHARCOAL)


# ---------------------------------------------------------------------------
# 5. Hexagonal Polychrome Clerestory Drum & Crimson Square-Grid Lattice Windows
# ---------------------------------------------------------------------------

def _build_upper_drum(f):
    """Hexagonal Lingnan polychrome clerestory drum (六角彩绘鼓座):
    6 turquoise-teal corner colonnettes, richly framed blue/lime-gold/cream lower spandrels
    and upper lintels, and 6 recessed dark-crimson fine square-grid lattice windows (朱红方格花窗)."""
    ap_d = R_DRUM * COS6
    h_d = R_DRUM * SIN6     # 0.830 m half-side
    win_z0 = DRUM_BOT_Z + 0.44
    win_z1 = DRUM_TOP_Z - 0.40
    win_hw = 0.62

    # Inner shadow core backing all 6 square-grid clerestory windows
    f.slab('鼓座 · 窗后暗影芯体', _hex_ring(R_DRUM - 0.22), DRUM_BOT_Z - 0.08, DRUM_TOP_Z + 0.06, SHADOW_DARK)

    # 6 turquoise-teal cylindrical corner colonnettes with cobalt/gold ring collars
    for cx, cy in _hex_ring(R_DRUM):
        f.rod('鼓座 · 青蓝彩绘角柱', (cx, cy, DRUM_BOT_Z - 0.04), (cx, cy, DRUM_TOP_Z + 0.04),
              0.098, TEAL_PAINT, n=14)
        for rz in (DRUM_BOT_Z + 0.10, win_z0, win_z1, DRUM_TOP_Z - 0.10):
            f.rod('鼓座 · 角柱青蓝环箍', (cx, cy, rz - 0.025), (cx, cy, rz + 0.025),
                  0.106, BLUE_PAINT, n=14)

    for k in range(6):
        bf = f.child(0.0, 0.0, k * pi / 3.0)
        # Solid cobalt-blue outer drum spandrel (below window) & lintel (above window)
        bf.rect('鼓座 · 彩画下裙板', -h_d + 0.04, h_d - 0.04, -ap_d - 0.01, -ap_d + 0.16,
                DRUM_BOT_Z - 0.02, win_z0, BLUE_PAINT)
        bf.rect('鼓座 · 彩画上额板', -h_d + 0.04, h_d - 0.04, -ap_d - 0.01, -ap_d + 0.16,
                win_z1, DRUM_TOP_Z + 0.02, BLUE_PAINT)
        for sign in (-1, 1):
            x0, x1 = sorted((sign * win_hw, sign * (h_d - 0.04)))
            bf.rect('鼓座 · 窗侧青绿框', x0, x1, -ap_d - 0.01, -ap_d + 0.16,
                    win_z0 - 0.005, win_z1 + 0.005, TEAL_PAINT)

        # Vibrant lime-gold & emerald-green framed cream cartouches on spandrel & lintel (arb2_roof_drum_zoom!)
        for z_lo, z_hi in ((DRUM_BOT_Z + 0.04, win_z0 - 0.03), (win_z1 + 0.03, DRUM_TOP_Z - 0.04)):
            zm = (z_lo + z_hi) * 0.5
            zh = z_hi - z_lo
            bf.box('鼓座 · 彩画绿边', 0.0, -ap_d - 0.014, zm, 2.0 * win_hw + 0.06, 0.016, zh, GREEN_PAINT)
            bf.box('鼓座 · 彩画黄绿框', 0.0, -ap_d - 0.020, zm, 2.0 * win_hw - 0.04, 0.014, zh - 0.055, LIME_GOLD)
            bf.box('鼓座 · 米白彩画芯板', 0.0, -ap_d - 0.025, zm, 2.0 * win_hw - 0.16, 0.012, zh - 0.11, CREAM_PANEL)
            # Small central lotus/floral painted accent inside cartouche
            bf.box('鼓座 · 彩画莲纹饰', 0.0, -ap_d - 0.030, zm, 0.24, 0.008, zh * 0.36, CINNABAR_RIM)

        # Recessed dark-crimson fine square-grid lattice window (朱红细密方格花窗: 8 cols x 4 rows)
        fy = -ap_d + 0.045
        bf.rect('鼓座 · 朱红窗框', -win_hw, win_hw, fy - 0.026, fy + 0.026, win_z0, win_z0 + 0.028, CRIMSON_GRILLE)
        bf.rect('鼓座 · 朱红窗框', -win_hw, win_hw, fy - 0.026, fy + 0.026, win_z1 - 0.028, win_z1, CRIMSON_GRILLE)
        for sign in (-1, 1):
            bf.rect('鼓座 · 朱红窗框', sign * (win_hw - 0.014) - 0.014, sign * (win_hw - 0.014) + 0.014,
                    fy - 0.026, fy + 0.026, win_z0 + 0.02, win_z1 - 0.02, CRIMSON_GRILLE)
        n_cols, n_rows = 8, 4
        for j in range(1, n_cols):
            gx = -win_hw + (2.0 * win_hw) * j / n_cols
            bf.rect('鼓座 · 方格窗竖棂', gx - 0.010, gx + 0.010, fy - 0.018, fy + 0.018,
                    win_z0 + 0.022, win_z1 - 0.022, CRIMSON_GRILLE)
        for j in range(1, n_rows):
            gz = win_z0 + (win_z1 - win_z0) * j / n_rows
            bf.rect('鼓座 · 方格窗横棂', -win_hw + 0.022, win_hw - 0.022, fy - 0.018, fy + 0.018,
                    gz - 0.010, gz + 0.010, CRIMSON_GRILLE)


def _build_upper_finial(f):
    """Dark charcoal-grey multi-tiered lotus-gourd finial (青灰多节宝顶, arb2_roof_drum_zoom.jpg)."""
    z0 = UP_APEX_Z - 0.04
    prof = [
        (0.32, z0),
        (0.32, z0 + 0.055),
        (0.24, z0 + 0.11),
        (0.18, z0 + 0.17),
        (0.21, z0 + 0.24),
        (0.15, z0 + 0.30),
        (0.20, z0 + 0.40),
        (0.21, z0 + 0.49),
        (0.15, z0 + 0.56),
        (0.11, z0 + 0.62),
        (0.14, z0 + 0.70),
        (0.11, z0 + 0.78),
        (0.065, z0 + 0.85),
        (0.025, z0 + 0.90),
        (0.008, z0 + 0.94),
    ]
    _turned(f, '上檐 · 青灰宝顶', (0.0, 0.0), prof, FINIAL_GREY, n=24)


# ---------------------------------------------------------------------------
# 6. Golden-Ochre Huangla Landscape Boulder '林風亭' (景石 · 林风石)
# ---------------------------------------------------------------------------

def _build_landscape_boulder(f):
    """Chunky dome-shouldered yellow-ochre Huangla landscape monolith (黄蜡石景石) resting
    on the grassy embankment immediately east (right) of the lower balustrade bays, engraved
    with bold vermilion-red vertical calligraphy '林風亭' and fine right-side dedication traces."""
    # Local (+2.68, -11.80) -> world (101.55, -462.23), sitting cleanly outside the east railing
    # on the natural grass bank (world Z ~ 6.9..7.4 m -> local z ~ -1.7..-1.2 m).
    bx, by = 2.68, -11.80
    bz0 = -2.35   # buried cleanly below grass embankment (world 6.25 m)
    bz1 = 0.18    # broad rounded natural crest (world 8.78 m, ~1.88 m proud above grass slope!)

    n_u, n_v = 28, 20
    pts = [f.point(bx, by, bz0)]
    for iv in range(1, n_v):
        t = iv / n_v
        z = bz0 + (bz1 - bz0) * t
        # Chunky natural sculpted Huangla monolith with broad base, lower shoulders & blunt dome crown
        if t < 0.70:
            base_w = 0.96 * (1.0 - 0.18 * t + 0.07 * sin(t * pi))
            base_d = 0.56 * (1.0 - 0.12 * t)
        else:
            s_top = (t - 0.70) / 0.30
            cap = (1.0 - s_top ** 2.15) ** 0.50
            base_w = 0.84 * max(0.14, cap)
            base_d = 0.49 * max(0.12, cap)
        cx = bx - 0.07 * (t ** 1.4)
        cy = by + 0.10 * t
        for iu in range(n_u):
            ang = iu * tau / n_u
            ca, sa = cos(ang), sin(ang)
            sq = 1.0 / ((abs(ca) ** 2.4 + abs(sa) ** 2.4) ** (1.0 / 2.4))
            # Natural stepped rock shoulders on flanks (matching arb2_boulder_crop.jpg silhouette!)
            flank = 1.0
            if ca < -0.3 and 0.20 < t < 0.65:
                flank += 0.09 * (-ca) * sin((t - 0.20) / 0.45 * pi)
            if ca > 0.35 and 0.10 < t < 0.55:
                flank += 0.08 * ca * sin((t - 0.10) / 0.45 * pi)
            rough = (1.0
                     + 0.080 * sin(3.0 * ang + 3.6 * t)
                     + 0.055 * cos(5.0 * ang - 5.2 * t)
                     + 0.032 * sin(7.0 * ang + 7.8 * t))
            flat = 0.79 if sa < -0.25 else 1.0
            if sa < -0.45 and 0.15 < t < 0.86:
                rough = 0.96 + 0.012 * sin(3.0 * ang + 2.8 * t)
            pts.append(f.point(cx + base_w * sq * flank * rough * ca,
                               cy + base_d * sq * flat * rough * sa, z))
    pts.append(f.point(bx - 0.07, by + 0.10, bz1))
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
    faces = _ensure_positive_volume(pts, faces)
    f.m.mesh('景石 · 林风石', pts, faces, BOULDER_OCHRE)

    # Bold vermilion-red 3D vertical calligraphy '林 風 亭' (traditional 風, LXGW WenKai TC Bold)
    glyphs = json.loads((Path(__file__).resolve().parent / 'linfeng_lettering.json').read_text(encoding='utf8'))
    stone_tilt = -radians(5.0)
    for key, ch_lbl, gx_off, gz in (('石林', '林', -0.05, -0.34),
                                    ('風', '風', -0.02, -0.74),
                                    ('石亭', '亭', 0.01, -1.14)):
        t_h = (gz - bz0) / (bz1 - bz0)
        y_face = by + 0.10 * t_h - 0.408 * (1.0 - 0.09 * t_h)
        _extrude_glyph(f, '景石 · 红字' + ch_lbl, glyphs[key], bx + gx_off, y_face,
                       gz, 0.320, 0.030, VERMILION, tilt=stone_tilt)

    # Delicate fine-stroke vermilion dedication trace lines at lower-right (matching arb2_boulder_crop.jpg)
    # Represents '林风亭由校友张海林先生捐建 / 二〇一八年...' without fabricating blurred tail characters.
    for col_idx, (dx_c, z_hi_c, n_dots) in enumerate(((0.34, -0.70, 11), (0.43, -0.96, 6))):
        for j in range(n_dots):
            gz_d = z_hi_c - j * 0.058
            t_d = (gz_d - bz0) / (bz1 - bz0)
            y_d = by + 0.10 * t_d - 0.398 * (1.0 - 0.09 * t_d)
            # Slender varied brush-stroke traces instead of uniform square cubes
            sw_d = 0.026 if (j + col_idx) % 2 == 0 else 0.016
            sh_d = 0.012 if (j + col_idx) % 3 == 0 else 0.026
            f.box('景石 · 红字落款刻痕', bx + dx_c, y_d, gz_d, sw_d, 0.014, sh_d, VERMILION)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def linfeng(m):
    m.site(SITE, TITLE, ANCHOR, pad=ID)
    f = linfeng_frame(m)
    _build_plinth_and_stairs(f)
    _build_columns_and_benches(f)
    _build_entablature_plaque_and_couplets(f)
    _build_hex_roof_tier(
        f, _lower_surface, '下檐', n_ribs=17,
        r_bracket_in=R_COL - 0.14, z_bracket_in=COL_TOP_Z - 0.12,
        horn_dr=0.32, horn_dz=0.46, drum_collar=True,
    )
    _build_upper_drum(f)
    _build_hex_roof_tier(
        f, _upper_surface, '上檐', n_ribs=13,
        r_bracket_in=R_DRUM - 0.10, z_bracket_in=DRUM_TOP_Z - 0.12,
        horn_dr=0.28, horn_dz=0.44, drum_collar=False,
    )
    _build_upper_finial(f)
    _build_landscape_boulder(f)


def build(m):
    linfeng(m)
