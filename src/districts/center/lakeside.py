# SPDX-License-Identifier: MIT
"""Zhuyuan Hotel Lakeside East Wing (03148d54-005f-426a-99f6-f6ea00ca288f).

Local +X is East-Southeast (along -0.0864 rad), +Y is North-Northeast toward the
lake, +Z starts at 1F lakeside pavilion FFL (world pad Z = 3.605 m).
See lakeside.md for photo observations, estimates, and unverified elevations.
"""
from math import cos, sin, pi, tau
from pathlib import Path
import json
import random

ANCHOR = (-181.467, -247.701)
ANGLE = -0.0864
PAD_ID = '03148d54-005f-426a-99f6-f6ea00ca288f'
PAD_Z = 3.605

# Floor levels relative to 1F lakeside FFL (world Z = 3.605 m)
Z_PLINTH_N = -2.35
Z_PLINTH_S = -1.65
Z_F1_TOP = 3.68
Z_TERRACE = 4.10
LEVEL = 3.17
Z_F2_TOP = Z_TERRACE + LEVEL          # 7.27
Z_F3_TOP = Z_F2_TOP + LEVEL           # 10.44
Z_PARAPET = 11.86                     # bold terracotta attic band above 3F

# Palette harmonised with center-zhuyuan (model.py) and lakeside photo
WALL = '#97382A'
WALL_DEEP = '#7E2E23'
EAVE_DARK = '#5F231B'
PLINTH = '#6E6861'
STONE = '#989188'
STONE_LIGHT = '#B2ABA0'
SILL = '#CAC0B1'
WHITE = '#E7E3D9'
ALUM = '#B2B7B2'
ALUM_DARK = '#32383A'
STEEL = '#7D8588'
DARK = '#24292B'
LOUVER = '#DDD9D0'
MINT = '#A4C0AE'
MINT_GLASS = '#72A285'
GLASS = ('#2D454B', '#374F54', '#293D43', '#3F5758')
POLY = '#D8D1BE'
GOLD = '#BA8D36'
TILE_RED = '#B0432B'
WOOD = '#5C3826'
INTERIOR = '#B4A288'
CURTAIN = ('#BEB5A6', '#A49682', '#B5A996', '#A7ACA4')


class Local:
    def __init__(self, m):
        self.m = m
        self.c = cos(ANGLE)
        self.s = sin(ANGLE)

    def point(self, x, y, z):
        return (ANCHOR[0] + x * self.c - y * self.s,
                ANCHOR[1] + x * self.s + y * self.c,
                z)

    def b(self, name, x, y, z, w, d, h, mat, yaw=0.0):
        self.m.box(name, self.point(x, y, z), (w, d, h), mat, ANGLE + yaw)

    def block(self, name, x0, x1, y0, y1, z0, z1, mat):
        self.b(name, (x0 + x1) * .5, (y0 + y1) * .5, (z0 + z1) * .5,
               x1 - x0, y1 - y0, z1 - z0, mat)

    def pole(self, name, x, y, z0, z1, r, mat, sides=12):
        self.tube(name, (x, y, z0), (x, y, z1), r, mat, sides)

    def tube(self, name, a, b, r, mat, sides=10):
        self.m.cylinder(name, self.point(*a), self.point(*b), r, mat, sides)

    def beam(self, name, a, b, w, d, mat):
        self.m.beam(name, self.point(*a), self.point(*b), w, d, mat)

    def surface(self, name, pts, faces, mat):
        self.m.mesh(name, [self.point(*p) for p in pts], faces, mat)


def pleat_curtain(g, name, x, y, z0, z1, w, tint, phase):
    """Simple pleated curtain behind glass, facing +Y."""
    n = max(4, int(w / .085))
    h = z1 - z0
    pts, faces = [], []
    for k in range(5):
        q = k / 4.0
        for j in range(n + 1):
            u = j / n
            a = phase + u * w * tau / .18 + q * .15
            px = x + (u - .5) * w
            py = y + sin(a) * .026 * (1.0 - .15 * q)
            pts.append((px, py, z0 + q * h))
            if k and j:
                i = len(pts) - 1
                faces.append((i - n - 2, i - 1, i, i - n - 1))
    g.surface(name, pts, faces, tint)


def ac_unit(g, key, x, y, z, yaw=0.0, facing=1):
    """Wall/parapet mounted split AC condenser unit."""
    c, s = cos(yaw), sin(yaw)
    def put(label, lx, ly, lz, w, d, h, mat):
        g.b(key + ' · ' + label,
            x + lx * c - ly * s, y + lx * s + ly * c, z + lz,
            w, d, h, mat, yaw)
    put('空调外机箱', 0.0, 0.0, .29, .86, .34, .56, '#D9D5CA')
    put('空调顶盖', 0.0, 0.0, .578, .88, .36, .024, '#C8C3B8')
    # Fan grille on +Y (or -Y if facing=-1)
    fy = facing * .176
    put('风机暗腔', -.13, fy, .29, .42, .016, .42, '#343A3B')
    for j in range(-4, 5):
        put('风机护栅', -.13, fy + facing * .012, .29 + j * .044, .44, .012, .012, '#B6B3AA')
    put('检修侧板', .29, fy + facing * .004, .29, .22, .014, .48, '#C8C3B8')
    for sx in (-.34, .34):
        put('空调托架', sx, -.02, -.025, .045, .42, .042, STEEL)
        put('空调竖撑', sx, -facing * .19, -.18, .045, .042, .32, STEEL)


def louver_panel(g, key, x, y_front, w, z0, z1, count=None):
    """Recessed aluminum-framed horizontal white sunshade louvers facing +Y."""
    h = z1 - z0
    zc = (z0 + z1) * .5
    g.b(key + ' · 百叶背腔', x, y_front - .14, zc, w - .02, .04, h - .02, '#4A4945')
    for sx in (-1, 1):
        g.b(key + ' · 百叶铝边', x + sx * (w * .5 - .022), y_front - .03, zc, .042, .09, h, ALUM)
    for sz in (z0 + .018, z1 - .018):
        g.b(key + ' · 百叶铝框', x, y_front - .03, sz, w, .09, .036, ALUM)
    n = count or max(6, int(round((h - .08) / .082)))
    pitch = (h - .08) / n
    for j in range(n):
        zl = z0 + .04 + (j + .5) * pitch
        g.b(key + ' · 白色横百叶', x, y_front - .02, zl, w - .065, .072, .022, LOUVER)


def grid_window(g, rng, key, x, y_front, w, z0, z1):
    """Recessed 2-pane aluminum-framed window inside terracotta grid bay (+Y)."""
    h = z1 - z0
    zc = (z0 + z1) * .5
    y_gl = y_front - .20
    # Room interior box behind window so glass has realistic depth
    g.b(key + ' · 客房内墙', x, y_gl - .85, zc, w + .10, .06, h + .10, '#7E7265')
    g.b(key + ' · 客房顶板', x, y_gl - .44, z1 - .02, w + .08, .82, .05, '#B4AA99')
    # Deep plaster reveal sides & top/sill
    for sx in (-1, 1):
        g.b(key + ' · 窗侧返边', x + sx * (w * .5 - .02), y_front - .12, zc, .04, .24, h, WALL_DEEP)
    g.b(key + ' · 窗台压板', x, y_front - .10, z0 + .022, w + .02, .28, .044, SILL)
    # Outer white aluminum frame
    for sx in (-1, 1):
        g.b(key + ' · 白铝窗框', x + sx * (w * .5 - .046), y_gl, zc, .046, .075, h - .05, WHITE)
    for sz in (z0 + .064, z1 - .028):
        g.b(key + ' · 白铝窗框', x, y_gl, sz, w - .05, .075, .048, WHITE)
    # Center vertical mullion + lower transom
    z_tr = z0 + .42
    g.b(key + ' · 窗扇中梃', x, y_gl + .005, zc, .040, .065, h - .09, WHITE)
    g.b(key + ' · 窗横梃', x, y_gl + .005, z_tr, w - .09, .065, .038, WHITE)
    # Glass panes (slight offset between left/right sliding leaves)
    half = (w - .14) * .5
    tint = rng.choice(GLASS)
    for idx, sx in enumerate((-1, 1)):
        px = x + sx * (half * .5 + .018)
        dy = .012 if idx == 0 else -.012
        g.b(key + ' · 客房玻璃', px, y_gl + dy, (z_tr + z1 - .05) * .5,
            half - .015, .012, z1 - z_tr - .07, tint)
        g.b(key + ' · 窗下固定玻', px, y_gl, (z0 + .088 + z_tr - .02) * .5,
            half - .015, .012, z_tr - z0 - .11, tint)
        g.b(key + ' · 密封胶条', px, y_gl + dy + .008, z_tr + .028, half - .02, .010, .014, DARK)
    # Pleated indoor curtain
    if rng.random() < .82:
        cw = w * rng.uniform(.28, .48)
        side = rng.choice((-1, 1))
        pleat_curtain(g, key + ' · 室内窗帘', x + side * (w * .45 - cw * .5),
                      y_gl - .10, z0 + .09, z1 - .06, cw, rng.choice(CURTAIN), rng.random() * tau)


def five_wing_window(g, rng, key, x, y_wall, w, z0, z1, facing=1):
    """Deeply recessed white-framed 4-pane horizontal window (5-window wing & rear)."""
    h = z1 - z0
    zc = (z0 + z1) * .5
    fy = facing
    y_gl = y_wall - fy * .22
    # Interior cavity
    g.b(key + ' · 室后隔墙', x, y_gl - fy * .92, zc, w + .18, .08, h + .14, '#8A7E70')
    g.b(key + ' · 室顶棚', x, y_gl - fy * .46, z1 + .02, w + .14, .88, .05, '#BFB5A4')
    # Deep masonry reveals
    for sx in (-1, 1):
        g.b(key + ' · 深窗侧壁', x + sx * (w * .5 - .025), y_wall - fy * .12, zc, .05, .24, h, WALL_DEEP)
    g.b(key + ' · 窗顶返边', x, y_wall - fy * .12, z1 - .025, w, .24, .05, WALL_DEEP)
    g.b(key + ' · 石窗台', x, y_wall - fy * .06, z0 - .028, w + .14, .34, .056, SILL)
    g.b(key + ' · 滴水暗槽', x, y_wall + fy * .09, z0 - .062, w + .10, .022, .016, EAVE_DARK)
    # White aluminum outer frame
    for sx in (-1, 1):
        g.b(key + ' · 白铝外框', x + sx * (w * .5 - .055), y_gl, zc, .056, .088, h - .05, WHITE)
    for sz in (z0 + .028, z1 - .055):
        g.b(key + ' · 白铝外框', x, y_gl, sz, w - .05, .088, .056, WHITE)
    # Lower horizontal transom (~28% height, matches 5-window wing in photo!)
    z_tr = z0 + h * .29
    g.b(key + ' · 白铝横梃', x, y_gl + fy * .006, z_tr, w - .10, .072, .046, WHITE)
    g.b(key + ' · 白铝中梃', x, y_gl + fy * .006, zc, .048, .072, h - .10, WHITE)
    # Two upper sliding sashes + two lower panes
    half = (w - .16) * .5
    tint = rng.choice(GLASS)
    for idx, sx in enumerate((-1, 1)):
        px = x + sx * (half * .5 + .022)
        dy = fy * (.016 if idx == 0 else -.016)
        # Upper leaf sash bars + glass
        zh0, zh1 = z_tr + .025, z1 - .082
        g.b(key + ' · 推拉窗玻璃', px, y_gl + dy, (zh0 + zh1) * .5, half - .02, .012, zh1 - zh0 - .04, tint)
        for ss in (-1, 1):
            g.b(key + ' · 窗扇细框', px + ss * (half * .5 - .018), y_gl + dy, (zh0 + zh1) * .5,
                .028, .036, zh1 - zh0, WHITE)
        # Lower fixed panes (with center mullion already spanning)
        zl0, zl1 = z0 + .056, z_tr - .022
        g.b(key + ' · 下固定玻璃', px, y_gl, (zl0 + zl1) * .5, half - .015, .012, zl1 - zl0, tint)
    if rng.random() < .75 and fy > 0:
        cw = w * rng.uniform(.26, .46)
        side = rng.choice((-1, 1))
        pleat_curtain(g, key + ' · 室内窗帘', x + side * (w * .44 - cw * .5),
                      y_gl - .12, z0 + .07, z1 - .09, cw, rng.choice(CURTAIN), rng.random() * tau)


def build_east_grid_wing(g, rng):
    """East 3-story grid-lattice wing (X in [+0.40, +17.36], Y in [-10.32, +10.58])."""
    x0, x1 = .40, 17.36
    y0, y1 = -10.32, 10.58
    xm = (x0 + x1) * .5
    ym = (y0 + y1) * .5
    w_tot = x1 - x0
    d_tot = y1 - y0

    # Ground plinth & solid core walls (plinth stands 2.5cm proud with stone drip lip)
    g.block('东翼 · 台基石裙', x0 - .025, x1 + .025, y0 - .025, y1 + .025, Z_PLINTH_S, .55, PLINTH)
    # 1F solid rear/east/west structure behind 1F lakeside wing
    g.block('东翼 · 一层墙体', x0, x1, y0, y1 - .10, .55, Z_TERRACE, WALL)
    # Unified contiguous roof membrane (extends west to x0 to meet West Wing seamlessly!)
    g.block('东翼 · 屋顶隔热层', x0, x1 - .22, y0 + .22, y1 - .22, 10.82, 11.04, '#736C64')
    # Solid interior structural slab floors (2F, 3F, roof)
    for zf in (Z_TERRACE, Z_F2_TOP, Z_F3_TOP):
        g.block('东翼 · 结构楼板', x0 + .28, x1 - .28, y0 + .28, y1 - .52, zf - .16, zf + .06, '#A99F91')
    # West blank end wall (X = +0.40, completely solid above terrace, Y in [3.20, 10.58])
    g.block('东翼 · 西侧红山墙', x0, x0 + .34, 3.16, y1, Z_TERRACE, Z_PARAPET, WALL)
    # Subtle horizontal expansion seams on west blank wall
    for zj in (Z_F2_TOP, Z_F3_TOP):
        g.b('东翼 · 山墙分格缝', x0 - .006, (3.20 + y1) * .5, zj, .012, y1 - 3.20 - .08, .024, EAVE_DARK)
    # East wall (X = 17.36) with real recessed corridor windows (estimated), expansion bands & downpipes
    ew_ys = (-1.2, 2.6)
    ew_w = 1.44
    ez2_lo, ez2_hi = Z_TERRACE + .88, Z_TERRACE + 2.54  # 4.98 .. 6.64
    ez3_lo, ez3_hi = Z_F2_TOP + .88, Z_F2_TOP + 2.54    # 8.15 .. 9.81
    g.block('东翼 · 东端实墙', x1 - .34, x1, y0, y1, Z_TERRACE, ez2_lo, WALL)
    g.block('东翼 · 东端实墙', x1 - .34, x1, y0, y1, ez2_hi, ez3_lo, WALL)
    g.block('东翼 · 东端实墙', x1 - .34, x1, y0, y1, ez3_hi, Z_PARAPET, WALL)
    prev_y = y0
    for ey in ew_ys:
        g.block('东翼 · 东端窗间墙', x1 - .34, x1, prev_y, ey - ew_w * .5, ez2_lo, ez2_hi, WALL)
        g.block('东翼 · 东端窗间墙', x1 - .34, x1, prev_y, ey - ew_w * .5, ez3_lo, ez3_hi, WALL)
        prev_y = ey + ew_w * .5
        for fl, (zlo, zhi) in enumerate(((ez2_lo, ez2_hi), (ez3_lo, ez3_hi))):
            zc = (zlo + zhi) * .5
            wh = zhi - zlo
            g.b('东翼 · 东端室后墙', x1 - .54, ey, zc, .06, ew_w + .18, wh + .14, '#8A7E70')
            g.b('东翼 · 东端室顶棚', x1 - .36, ey, zhi - .02, .34, ew_w + .04, .04, '#BFB5A4')
            g.b('东翼 · 东端深窗侧壁', x1 - .18, ey - ew_w * .5 + .02, zc, .32, .04, wh - .02, WALL_DEEP)
            g.b('东翼 · 东端深窗侧壁', x1 - .18, ey + ew_w * .5 - .02, zc, .32, .04, wh - .02, WALL_DEEP)
            g.b('东翼 · 东端窗顶返边', x1 - .18, ey, zhi - .02, .32, ew_w - .02, .04, WALL_DEEP)
            g.b('东翼 · 东端窗台', x1 - .07, ey, zlo + .02, .30, ew_w + .10, .052, SILL)
            g.b('东翼 · 东端窗玻', x1 - .18, ey, zc, .018, ew_w - .10, wh - .10, GLASS[(fl + 1) % len(GLASS)])
            for sy in (ey - ew_w * .5 + .035, ey, ey + ew_w * .5 - .035):
                g.b('东翼 · 东端白框', x1 - .14, sy, zc, .07, .048, wh - .02, WHITE)
            for sz in (zlo + .055, zlo + wh * .34, zhi - .04):
                g.b('东翼 · 东端白框', x1 - .14, ey, sz, .07, ew_w - .04, .048, WHITE)
    g.block('东翼 · 东端窗间墙', x1 - .34, x1, prev_y, y1, ez2_lo, ez2_hi, WALL)
    g.block('东翼 · 东端窗间墙', x1 - .34, x1, prev_y, y1, ez3_lo, ez3_hi, WALL)
    for zj in (Z_TERRACE, Z_F2_TOP, Z_F3_TOP):
        g.b('东翼 · 东墙分格带', x1 + .012, ym, zj, .024, d_tot - .06, .055, WALL_DEEP)
    for ey in (-6.2, 4.8):
        g.pole('东翼 · 东墙落水管', x1 + .075, ey, Z_PLINTH_S + .3, Z_PARAPET - .2, .050, '#9B786A', 10)
        for k in range(6):
            g.pole('东翼 · 落水管箍', x1 + .075, ey, 1.2 + k * 1.85, 1.24 + k * 1.85, .064, STEEL, 10)
    # South rear wall (Y = -10.32) — solid bands + window piers (estimated rear elevation)
    g.block('东翼 · 南背底层墙', x0, x1, y0, y0 + .34, Z_TERRACE, Z_TERRACE + .88, WALL)
    g.block('东翼 · 南背层间墙', x0, x1, y0, y0 + .34, Z_F2_TOP - .62, Z_F2_TOP + .88, WALL)
    g.block('东翼 · 南背女儿墙', x0, x1, y0, y0 + .34, Z_F3_TOP - .62, Z_PARAPET, WALL)
    # North bold solid attic parapet above 3F grid (z = 10.44 .. 11.86)
    g.block('东翼 · 北面高檐带', x0, x1, y1 - .42, y1, Z_F3_TOP, Z_PARAPET, WALL)
    # Parapet stone/terracotta coping around all 4 edges
    g.block('东翼 · 女儿墙压顶', x0 - .05, x1 + .05, y1 - .46, y1 + .05, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)
    g.block('东翼 · 女儿墙压顶', x0 - .05, x1 + .05, y0 - .05, y0 + .40, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)
    g.block('东翼 · 女儿墙压顶', x0 - .05, x0 + .40, 3.16, y1 + .05, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)
    g.block('东翼 · 女儿墙压顶', x1 - .40, x1 + .05, y0 - .05, y1 + .05, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)

    # North 2F & 3F deep terracotta grid facade (10 sub-columns matching hotel-ref.jpg!)
    # Ordered East (+X) to West (-X) as seen left-to-right from the lake:
    # (width, kind): 'louver', 'win', 'mint'
    raw_cols = [
        (1.06, 'louver'),
        (1.58, 'win'),
        (1.06, 'louver'),
        (1.58, 'win'),
        (1.80, 'mint'),
        (1.72, 'win'),
        (1.72, 'win'),
        (1.52, 'mint'),
        (1.72, 'win'),
        (1.30, 'louver'),
    ]
    corner_w = .46
    net_w = (x1 - corner_w) - (x0 + corner_w)
    raw_sum = sum(w for w, _ in raw_cols)
    scale = net_w / raw_sum
    cols = [(w * scale, kind) for w, kind in raw_cols]

    # Left (East) and Right (West) corner piers framing the grid
    g.block('东翼 · 格构角柱', x1 - corner_w, x1, y1 - .52, y1, Z_TERRACE, Z_F3_TOP, WALL)
    g.block('东翼 · 格构角柱', x0, x0 + corner_w, y1 - .52, y1, Z_TERRACE, Z_F3_TOP, WALL)

    # Horizontal main floor beams & mid-story spandrel beams across grid
    for fl in range(2):
        zb = Z_TERRACE + fl * LEVEL
        zm = zb + 1.24   # mid horizontal bar separating lower spandrel from upper window
        zt = zb + LEVEL
        g.block('东翼 · 格构横梁', x0 + corner_w, x1 - corner_w, y1 - .50, y1, zb - .09, zb + .11, WALL)
        g.block('东翼 · 格构中横肋', x0 + corner_w, x1 - corner_w, y1 - .46, y1 - .02, zm - .075, zm + .075, WALL)
        if fl == 1:
            g.block('东翼 · 格构横梁', x0 + corner_w, x1 - corner_w, y1 - .50, y1, zt - .11, zt + .02, WALL)

    # Populate vertical ribs and each column cell for 2F & 3F
    cursor = x1 - corner_w
    rib_w = .13
    for idx, (cw, kind) in enumerate(cols):
        cx_hi = cursor
        cx_lo = cursor - cw
        cx = (cx_hi + cx_lo) * .5
        # Vertical red rib on the west side of each bay (except after last bay where corner pier stands)
        if idx < len(cols) - 1:
            g.block('东翼 · 格构竖肋', cx_lo - rib_w * .5, cx_lo + rib_w * .5,
                    y1 - .50, y1, Z_TERRACE, Z_F3_TOP, WALL)
        inner_w = cw - rib_w - .02
        for fl in range(2):
            zb = Z_TERRACE + fl * LEVEL
            zm = zb + 1.24
            zt = zb + LEVEL
            lo_z0, lo_z1 = zb + .11, zm - .075
            hi_z0, hi_z1 = zm + .075, zt - .11
            if kind == 'louver':
                louver_panel(g, '东翼 · 满幅百叶', cx, y1 - .06, inner_w, lo_z0, lo_z1, count=10)
                louver_panel(g, '东翼 · 满幅百叶', cx, y1 - .06, inner_w, hi_z0, hi_z1, count=18)
            elif kind == 'mint':
                for z_a, z_b in ((lo_z0, lo_z1), (hi_z0, hi_z1)):
                    zc = (z_a + z_b) * .5
                    hh = z_b - z_a
                    g.b('东翼 · 浅绿饰板', cx, y1 - .18, zc, inner_w - .04, .036, hh - .04, MINT)
                    for sx in (-1, 1):
                        g.b('东翼 · 饰板铝框', cx + sx * (inner_w * .5 - .02), y1 - .14, zc, .036, .06, hh, ALUM)
                    for sz in (z_a + .018, z_b - .018):
                        g.b('东翼 · 饰板铝框', cx, y1 - .14, sz, inner_w, .06, .036, ALUM)
            else:
                # Upper window + lower horizontal white louver spandrel
                louver_panel(g, '东翼 · 窗下百叶', cx, y1 - .06, inner_w, lo_z0, lo_z1, count=10)
                grid_window(g, rng, '东翼 · 格构深窗', cx, y1 - .10, inner_w, hi_z0, hi_z1)
        cursor = cx_lo

    # Estimated rear south windows (5 bays along Y = -10.32, facing -Y)
    rear_xs = [x0 + 1.95 + i * 3.26 for i in range(5)]
    for i, rx in enumerate(rear_xs):
        # Solid wall piers between rear windows
        prev_x = x0 if i == 0 else rear_xs[i - 1] + .98
        g.block('东翼 · 南背窗间墙', prev_x, rx - .98, y0, y0 + .34, Z_TERRACE + .88, Z_F2_TOP - .62, WALL)
        g.block('东翼 · 南背窗间墙', prev_x, rx - .98, y0, y0 + .34, Z_F2_TOP + .88, Z_F3_TOP - .62, WALL)
        for fl in range(2):
            zb = Z_TERRACE + fl * LEVEL
            five_wing_window(g, rng, '东翼 · 南背推窗', rx, y0, 1.96, zb + .88, zb + 2.55, facing=-1)
    g.block('东翼 · 南背窗间墙', rear_xs[-1] + .98, x1, y0, y0 + .34, Z_TERRACE + .88, Z_F2_TOP - .62, WALL)
    g.block('东翼 · 南背窗间墙', rear_xs[-1] + .98, x1, y0, y0 + .34, Z_F2_TOP + .88, Z_F3_TOP - .62, WALL)
    # Rear downpipes
    for rx in (x0 + 5.2, x1 - 4.8):
        g.pole('东翼 · 背墙落水管', rx, y0 - .08, Z_PLINTH_S + .3, Z_PARAPET - .2, .052, '#A07C6E', 10)
        for k in range(6):
            g.pole('东翼 · 落水管箍', rx, y0 - .08, 1.2 + k * 1.85, 1.24 + k * 1.85, .066, STEEL, 10)

    # Rooftop 3D Gold Inscription "竹 園 賓 館" (reusing inscription.json!)
    letters = json.loads(Path(__file__).with_name('inscription.json').read_text('utf-8'))
    # Seen from north (+Y) looking south (-Y): East (+X) is viewer's LEFT -> 竹 園 賓 館
    char_xs = [14.30, 11.00, 7.70, 4.40]
    y_sign = y1 - .22
    z_sign_base = Z_PARAPET + .075
    for k, (ch, (pts, front, edges)) in enumerate(letters.items()):
        sx = char_xs[k]
        n = len(pts)
        sc = 1.16
        zc = z_sign_base + .74
        xyz = [(sx - u * sc, yy, zc + v * sc) for yy in (y_sign + .068, y_sign - .068) for u, v in pts]
        faces = front + [[u + n for u in reversed(f)] for f in front]
        faces += [[j, i, i + n, j + n] for i, j in edges]
        g.surface('屋顶金字 · ' + ch, xyz, faces, GOLD)
        # Mounting plinth + twin vertical posts + rear diagonal braces
        g.b('屋顶金字 · 底座', sx, y_sign - .08, z_sign_base + .04, .62, .38, .08, DARK)
        for sd in (-1, 1):
            g.pole('屋顶金字 · 竖撑', sx + sd * .15, y_sign - .06, z_sign_base + .06, zc + .22, .018, STEEL, 8)
            g.beam('屋顶金字 · 斜撑', (sx + sd * .15, y_sign - .06, zc + .16),
                   (sx + sd * .15, y_sign - .52, z_sign_base + .04), .024, .024, STEEL)

    # Roof floodlight arm near west end + rooftop vent drum behind 館 (seen in hotel-ref.jpg!)
    g.pole('屋顶 · 挑臂灯杆', 2.45, y1 - .38, Z_PARAPET + .05, Z_PARAPET + .58, .028, STEEL, 8)
    g.beam('屋顶 · 挑臂灯杆', (2.45, y1 - .38, Z_PARAPET + .54), (1.35, y1 + .30, Z_PARAPET + .92), .036, .036, STEEL)
    g.b('屋顶 · 泛光灯头', 1.25, y1 + .36, Z_PARAPET + .90, .28, .20, .11, '#4C5052', yaw=.45)
    # Cylindrical stainless water tank/vent behind 館
    g.pole('屋顶 · 圆桶水箱', 4.55, y1 - 1.45, 11.04, Z_PARAPET + .46, .52, ALUM, 20)
    g.pole('屋顶 · 圆桶顶盖', 4.55, y1 - 1.45, Z_PARAPET + .46, Z_PARAPET + .52, .56, STEEL, 20)
    # Set-back rooftop stair/equipment penthouse (estimated, kept well behind roofline)
    g.block('东翼 · 屋面梯间', 6.8, 11.8, -6.2, -1.8, 11.04, 13.10, WALL)
    g.block('东翼 · 梯间压檐', 6.6, 12.0, -6.4, -1.6, 13.10, 13.26, WALL_DEEP)


def build_west_five_wing(g, rng):
    """West 3-story recessed smooth terracotta 5-window wing (X in [-15.54, +0.40], Y in [-10.32, +3.20])."""
    x0, x1 = -15.54, .40
    y0, y1 = -10.32, 3.20

    # Ground plinth & 1F base behind the lakeside wing
    g.block('西翼 · 台基石裙', x0 - .025, x1, y0 - .025, y1, Z_PLINTH_S, .55, PLINTH)
    g.block('西翼 · 一层墙体', x0, x1, y0, y1, .55, Z_TERRACE, WALL)
    g.block('西翼 · 屋顶隔热层', x0 + .22, x1, y0 + .22, y1 - .22, 10.82, 11.04, '#736C64')
    for zf in (Z_TERRACE, Z_F2_TOP, Z_F3_TOP):
        g.block('西翼 · 结构楼板', x0 + .28, x1 - .28, y0 + .28, y1 - .28, zf - .16, zf + .06, '#A99F91')

    # North facade (Y = +3.20): smooth terracotta wall with 5 recessed 3F windows & 2F windows
    win_xs = [-13.75, -10.65, -7.55, -4.45, -1.35]
    win_w = 1.98
    z3_lo, z3_hi = Z_F2_TOP + .86, Z_F2_TOP + 2.54     # 8.13 .. 9.81
    z2_lo, z2_hi = Z_TERRACE + .86, Z_TERRACE + 2.54   # 4.96 .. 6.64

    # Horizontal continuous wall bands on north facade
    g.block('西翼 · 北面二层窗下墙', x0, x1, y1 - .34, y1, Z_TERRACE, z2_lo, WALL)
    g.block('西翼 · 北面层间实墙', x0, x1, y1 - .34, y1, z2_hi, z3_lo, WALL)
    g.block('西翼 · 北面高檐带', x0, x1, y1 - .34, y1, z3_hi, Z_PARAPET, WALL)

    # Window piers + 5 windows on 3F and 2F
    for i, wx in enumerate(win_xs):
        prev_x = x0 if i == 0 else win_xs[i - 1] + win_w * .5
        g.block('西翼 · 北面窗间墙', prev_x, wx - win_w * .5, y1 - .34, y1, z2_lo, z2_hi, WALL)
        g.block('西翼 · 北面窗间墙', prev_x, wx - win_w * .5, y1 - .34, y1, z3_lo, z3_hi, WALL)
        five_wing_window(g, rng, '西翼 · 三层白框窗', wx, y1, win_w, z3_lo, z3_hi, facing=1)
        five_wing_window(g, rng, '西翼 · 二层白框窗', wx, y1, win_w, z2_lo, z2_hi, facing=1)
    g.block('西翼 · 北面窗间墙', win_xs[-1] + win_w * .5, x1, y1 - .34, y1, z2_lo, z2_hi, WALL)
    g.block('西翼 · 北面窗间墙', win_xs[-1] + win_w * .5, x1, y1 - .34, y1, z3_lo, z3_hi, WALL)

    # 2F projecting flat corridor overhang under the east end of the curved canopy (visible in hotel-ref.jpg!)
    ov_x0, ov_x1 = -5.40, .40
    ov_y1 = 6.35
    g.block('西翼 · 二层挑檐板', ov_x0, ov_x1, y1, ov_y1, Z_F2_TOP - .14, Z_F2_TOP + .10, WALL)
    g.block('西翼 · 二层挑檐压边', ov_x0 - .04, ov_x1 + .02, y1, ov_y1 + .04, Z_F2_TOP + .10, Z_F2_TOP + .16, WALL_DEEP)
    g.block('西翼 · 二层内廊墙', ov_x0 + .12, ov_x1, ov_y1 - .42, ov_y1 - .14, Z_TERRACE, Z_F2_TOP - .14, WALL)
    for cx in (-3.85, -1.65):
        # Small white-framed horizontal windows visible under the 2F overhang
        g.b('西翼 · 廊下小窗玻', cx, ov_y1 - .18, Z_TERRACE + 1.98, 1.12, .02, .74, GLASS[0])
        for sx in (-1, 0, 1):
            g.b('西翼 · 廊下小窗框', cx + sx * .55, ov_y1 - .14, Z_TERRACE + 1.98, .045, .08, .78, WHITE)
        for sz in (Z_TERRACE + 1.60, Z_TERRACE + 2.36):
            g.b('西翼 · 廊下小窗框', cx, ov_y1 - .14, sz, 1.16, .08, .045, WHITE)

    # West blank end wall (X = -15.54) with doorway opening at 2F north corner + rain hood + vertical cat-ladder!
    # Solid wall south of doorway (Y in [-10.32, +1.25]) and full wall above doorway (z > 6.85)
    g.block('西翼 · 西端实墙', x0, x0 + .34, y0, 1.25, Z_TERRACE, Z_PARAPET, WALL)
    g.block('西翼 · 西端实墙', x0, x0 + .34, 2.55, y1, Z_TERRACE, Z_PARAPET, WALL)
    g.block('西翼 · 西端实墙', x0, x0 + .34, 1.25, 2.55, 6.85, Z_PARAPET, WALL)
    g.block('西翼 · 西端实墙', x0, x0 + .34, 1.25, 2.55, Z_TERRACE, 4.50, WALL)
    # Recessed 2F doorway at West end wall (Y in [1.25, 2.55], z in [4.50, 6.85])
    g.b('西翼 · 西门门洞内墙', x0 + .55, 1.90, 5.68, .08, 1.45, 2.40, '#6E6459')
    g.b('西翼 · 西门玻璃门', x0 + .22, 1.90, 5.68, .04, 1.18, 2.26, GLASS[1])
    for sy in (1.28, 1.90, 2.52):
        g.b('西翼 · 西门白框', x0 + .18, sy, 5.68, .08, .055, 2.32, WHITE)
    for sz in (4.53, 6.28, 6.82):
        g.b('西翼 · 西门白框', x0 + .18, 1.90, sz, .08, 1.30, .055, WHITE)
    # Cantilevered concrete rain hood above 2F west doorway (directly seen in crop_hotel_right.png!)
    g.block('西翼 · 西门挑板雨棚', x0 - 1.38, x0 + .02, 1.05, 3.25, 6.94, 7.18, WALL)
    g.block('西翼 · 雨棚滴水沿', x0 - 1.40, x0 + .02, 1.03, 3.27, 6.88, 6.94, EAVE_DARK)

    # Terracotta-painted vertical steel roof-access cat-ladder on West End Wall (crop_hotel_right.png!)
    # Positioned cleanly just south of the doorway rain hood (Y in [0.42, 0.90]) so rungs never clip the hood!
    lx = x0 - .22
    ly0, ly1 = .42, .90
    for ly in (ly0, ly1):
        g.pole('西翼 · 外墙爬梯', lx, ly, 4.95, Z_PARAPET + .25, .022, '#923B2D', 8)
    for k in range(24):
        zr = 5.20 + k * .29
        if zr <= Z_PARAPET + .05:
            g.beam('西翼 · 爬梯踏棍', (lx, ly0, zr), (lx, ly1, zr), .024, .024, '#923B2D')
        if k % 4 == 0 and zr <= Z_PARAPET - .2:
            for ly in (ly0, ly1):
                g.beam('西翼 · 爬梯撑脚', (x0, ly, zr), (lx, ly, zr), .028, .028, WALL_DEEP)

    # Stepped terracotta parapet exterior staircase descending north along the west side (crop_hotel_right.png!)
    # Full walk-down flight from 2F west door (z=4.50) to lower landing (Y=8.52..9.85, clear of 滨湖西段 at Y=10.65),
    # then turning 90° west down 5 granite steps into the courtyard path.
    sx0, sx1 = x0 - 1.95, x0
    n_steps = 18
    step_d = .29
    step_h = .17
    y_bot = 3.30 + n_steps * step_d  # 8.52
    z_bot = 4.50 - n_steps * step_h  # 1.44
    y_land = 9.85
    g.block('西翼 · 外梯台基石裙', sx0 - .03, sx1, .92, y_land + .03, Z_PLINTH_S, .35, PLINTH)
    g.block('西翼 · 外梯上平台', sx0 + .22, sx1, .95, 3.30, .35, 4.46, WALL)
    g.block('西翼 · 外梯平台石面', sx0 + .12, sx1, 1.05, 3.28, 4.46, 4.52, STONE)
    for k in range(n_steps):
        ys0 = 3.30 + k * step_d
        ys1 = ys0 + step_d
        zt = 4.50 - k * step_h
        g.block('西翼 · 外梯实体', sx0 + .24, sx1, ys0, ys1, .35, zt - .045, WALL)
        g.block('西翼 · 外梯石踏步', sx0 + .24, sx1, ys0, ys1 + .016, zt - .045, zt, STONE)
        g.b('西翼 · 踏步防滑刻边', (sx0 + .24 + sx1) * .5, ys1 - .015, zt + .004, sx1 - sx0 - .28, .020, .006, DARK)
    # Clean watertight outer cheek wall + sloping parapet ending neatly at the lower landing entry (Y = y_bot)
    wy_list = [.95, 3.30, y_bot]
    wz_top = [5.56, 5.56, z_bot + 1.04]
    w_pts = []
    for yk, zk in zip(wy_list, wz_top):
        w_pts.extend([(sx0, yk, .35), (sx0 + .24, yk, .35), (sx0 + .24, yk, zk), (sx0, yk, zk)])
    w_faces = [(0, 1, 2, 3)]
    for seg in range(0, len(w_pts) - 4, 4):
        for i in range(4):
            j = (i + 1) % 4
            w_faces.append((seg + i, seg + 4 + i, seg + 4 + j, seg + j))
    last = len(w_pts) - 4
    w_faces.append((last + 3, last + 2, last + 1, last))
    g.surface('西翼 · 外梯整片栏墙', w_pts, w_faces, WALL)
    # Clean coping along the outer parapet top + end pillar cap at y_bot
    g.block('西翼 · 外梯压顶', sx0 - .03, sx0 + .27, .92, 3.32, 5.56, 5.64, WALL_DEEP)
    g.beam('西翼 · 外梯斜压顶', (sx0 + .12, 3.30, 5.60), (sx0 + .12, y_bot, z_bot + 1.08), .30, .08, WALL_DEEP)
    g.block('西翼 · 外梯压顶', sx0 - .03, sx0 + .27, y_bot - .12, y_bot + .04, z_bot + 1.04, z_bot + 1.12, WALL_DEEP)
    # Tubular metal inner handrail mounted along west end wall
    g.tube('西翼 · 外梯扶手', (sx1 - .08, 3.25, 5.38), (sx1 - .08, y_bot, z_bot + .90), .022, STEEL, 10)
    for frac in (.06, .35, .65, .94):
        hy = 3.25 + (y_bot - 3.25) * frac
        hz = 5.38 + (z_bot + .90 - 5.38) * frac
        g.beam('西翼 · 扶手墙托', (sx1, hy, hz - .06), (sx1 - .08, hy, hz), .024, .024, STEEL)
    # Lower landing + north return parapet wall (clean 0.80m gap south of 滨湖西段 at Y=10.65)
    g.block('西翼 · 外梯下平台', sx0, sx1, y_bot, y_land, .35, z_bot - .04, PLINTH)
    g.block('西翼 · 外梯下石面', sx0 - .02, sx1, y_bot, y_land + .02, z_bot - .04, z_bot, STONE)
    g.block('西翼 · 外梯北栏墙', sx0, sx1, y_land - .22, y_land, z_bot, z_bot + 1.04, WALL)
    g.block('西翼 · 外梯压顶', sx0 - .03, sx1 + .02, y_land - .25, y_land + .03, z_bot + 1.04, z_bot + 1.12, WALL_DEEP)
    # 5 wide granite entry steps turning 90° west down to courtyard grade (z=0.59, well inside EAB footprint)
    for k in range(5):
        xs1 = sx0 - k * .30
        xs0 = xs1 - .32
        zt = z_bot - (k + 1) * .17
        g.block('西翼 · 落地石阶', xs0, xs1, y_bot, y_land - .22, Z_PLINTH_S, zt, STONE)
    g.block('西翼 · 石阶北护墙', sx0 - 1.54, sx0, y_land - .22, y_land, Z_PLINTH_S, z_bot + .16, PLINTH)

    # Parapet coping around West 3F wing
    g.block('西翼 · 女儿墙压顶', x0 - .05, x1 + .02, y1 - .40, y1 + .05, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)
    g.block('西翼 · 女儿墙压顶', x0 - .05, x1 + .02, y0 - .05, y0 + .40, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)
    g.block('西翼 · 女儿墙压顶', x0 - .05, x0 + .40, y0 - .05, y1 + .05, Z_PARAPET, Z_PARAPET + .075, WALL_DEEP)

    # Estimated South rear elevation (Y = -10.32, facing -Y)
    g.block('西翼 · 南背底层墙', x0, x1, y0, y0 + .34, Z_TERRACE, Z_TERRACE + .86, WALL)
    g.block('西翼 · 南背层间墙', x0, x1, y0, y0 + .34, Z_F2_TOP - .63, Z_F2_TOP + .86, WALL)
    g.block('西翼 · 南背女儿墙', x0, x1, y0, y0 + .34, Z_F3_TOP - .63, Z_PARAPET, WALL)
    for i, wx in enumerate(win_xs):
        prev_x = x0 if i == 0 else win_xs[i - 1] + win_w * .5
        g.block('西翼 · 南背窗间墙', prev_x, wx - win_w * .5, y0, y0 + .34, z2_lo, z2_hi, WALL)
        g.block('西翼 · 南背窗间墙', prev_x, wx - win_w * .5, y0, y0 + .34, z3_lo, z3_hi, WALL)
        five_wing_window(g, rng, '西翼 · 南背推窗', wx, y0, win_w, z2_lo, z2_hi, facing=-1)
        five_wing_window(g, rng, '西翼 · 南背推窗', wx, y0, win_w, z3_lo, z3_hi, facing=-1)
    g.block('西翼 · 南背窗间墙', win_xs[-1] + win_w * .5, x1, y0, y0 + .34, z2_lo, z2_hi, WALL)
    g.block('西翼 · 南背窗间墙', win_xs[-1] + win_w * .5, x1, y0, y0 + .34, z3_lo, z3_hi, WALL)


def build_terrace_and_canopy(g):
    """2F open roof terrace (X in [-15.54, +0.40], Y in [3.20, 13.60]) + arched translucent canopy."""
    tx0, tx1 = -15.54, .40
    ty0, ty1 = 3.20, 13.56

    # Ground 1F supporting block under the 2F terrace deck
    g.block('露台 · 台下石裙', tx0 - .025, tx1, ty0, ty1 + .025, Z_PLINTH_N, .06, PLINTH)
    g.block('露台 · 台下一层主体', tx0, tx1, ty0, ty1, .06, Z_TERRACE - .08, WALL)
    # Terrace tiled floor deck (tucked cleanly inside north & west parapet walls so no exterior slab slit!)
    g.block('露台 · 铺地垫层', tx0 + .26, tx1, ty0, ty1 - .26, Z_TERRACE - .08, Z_TERRACE, STONE)
    # Subtle paving grid seams on terrace deck
    for ix in range(12):
        px = tx0 + .8 + ix * 1.32
        if px < tx1 - .2:
            g.b('露台 · 铺地分缝', px, (ty0 + ty1) * .5, Z_TERRACE + .003, .014, ty1 - ty0 - .52, .004, '#8A847C')
    for iy in range(8):
        py = ty0 + .6 + iy * 1.28
        if py < ty1 - .3:
            g.b('露台 · 铺地分缝', (tx0 + tx1 + .26) * .5, py, Z_TERRACE + .003, tx1 - tx0 - .52, .014, .004, '#8A847C')

    # Terracotta terrace parapet along north & west sides (z = Z_TERRACE - .08 .. 5.26), zero slab slit or miter overlap!
    z_par = 5.26
    g.block('露台 · 北面女儿墙', tx0, tx1, ty1 - .26, ty1, Z_TERRACE - .08, z_par, WALL)
    g.block('露台 · 女儿墙压顶', tx0 - .04, tx1 + .02, ty1 - .30, ty1 + .04, z_par, z_par + .065, WALL_DEEP)
    g.block('露台 · 西面女儿墙', tx0, tx0 + .26, ty0, ty1 - .26, Z_TERRACE - .08, z_par, WALL)
    g.block('露台 · 女儿墙压顶', tx0 - .04, tx0 + .30, ty0, ty1 - .30, z_par, z_par + .065, WALL_DEEP)

    # 4 white split-AC condenser units seated solidly on concrete pads behind parapet / on lower deck
    for ax in (-10.6, -6.4, -2.4, 2.2):
        if ax < .4:
            ay = ty1 - .58
            az = Z_TERRACE + .56
            g.b('露台 · 外机石座', ax, ay, Z_TERRACE + .28, .96, .48, .56, STONE)
            ac_unit(g, '露台 · 外机', ax, ay, az, yaw=0.0, facing=1)
        else:
            ay = 14.22
            az = 4.54
            g.b('露台 · 外机石座', ax, ay, 4.49, .96, .48, .10, STONE)
            ac_unit(g, '露台 · 外机', ax, ay, az, yaw=0.0, facing=1)

    # White curved PVC drain gooseneck pipes looping over the north terrace parapet (crop_hotel_lower.png!)
    for px in (-1.2, 4.2, 7.6, 12.6, 15.8):
        py_face = ty1 + .05 if px < .4 else 14.78
        z_top = z_par + .02 if px < .4 else 4.46
        g.pole('露台 · 白色排水管', px, py_face + .06, 2.25, z_top, .028, WHITE, 8)
        g.tube('露台 · 白色排水弯头', (px, py_face + .06, z_top), (px, py_face - .18, z_top + .14), .028, WHITE, 8)
        g.tube('露台 · 白色排水弯头', (px, py_face - .18, z_top + .14), (px, py_face - .42, z_top - .06), .028, WHITE, 8)

    # Arched Translucent Polycarbonate Pergola Canopy (X in [-9.65, +0.08], Y in [3.55, 11.15])
    # Arch curves across X (East-West) with open arched gables facing North (+Y) & South (-Y),
    # matching the sunlit open-arch silhouette in hotel-ref.jpg!
    cx0, cx1 = -9.65, .08
    cy0, cy1 = 3.55, 11.15
    cxm = (cx0 + cx1) * .5
    half_span = (cx1 - cx0) * .5  # 4.865 m
    z_spring = 6.68
    rise = 1.24

    def arch_z(x):
        u = (x - cxm) / half_span
        return z_spring + rise * (1.0 - u * u)

    n_bays = 6
    ys_rib = [cy0 + i * (cy1 - cy0) / n_bays for i in range(n_bays + 1)]
    # Vertical steel posts + base plates + longitudinal eaves beams along East/West edges
    for idx, ry in enumerate(ys_rib):
        if idx in (0, 2, 4, 6):
            for px in (cx0 + .08, cx1 - .08):
                g.pole('弧棚 · 钢立柱', px, ry, Z_TERRACE, z_spring + .04, .046, STEEL, 10)
                g.b('弧棚 · 柱脚钢板', px, ry, Z_TERRACE + .018, .18, .18, .032, DARK)
                dx = .52 if px < cxm else -.52
                g.beam('弧棚 · 柱顶斜撑', (px, ry, z_spring - .55), (px + dx, ry, z_spring + .02), .036, .036, STEEL)
    for px in (cx0 + .08, cx1 - .08):
        g.beam('弧棚 · 纵向檐梁', (px, cy0 - .12, z_spring), (px, cy1 + .12, z_spring), .075, .095, STEEL)

    # Parabolic arched steel truss ribs spanning East-West across X
    n_arc = 18
    xs_arc = [cx0 + j * (cx1 - cx0) / n_arc for j in range(n_arc + 1)]
    for ry in ys_rib:
        for j in range(n_arc):
            x_a, x_b = xs_arc[j], xs_arc[j + 1]
            g.beam('弧棚 · 弧形钢肋', (x_a, ry, arch_z(x_a)), (x_b, ry, arch_z(x_b)), .044, .062, STEEL)
        g.tube('弧棚 · 水平拉杆', (cx0 + .12, ry, z_spring + .04), (cx1 - .12, ry, z_spring + .04), .016, STEEL, 8)
        for wx in (cxm - 2.35, cxm, cxm + 2.35):
            g.tube('弧棚 · 桁架腹杆', (wx, ry, z_spring + .04), (wx, ry, arch_z(wx) - .02), .015, STEEL, 8)

    # 9 longitudinal purlins running North-South across the arched ribs
    for j in range(0, n_arc + 1, 2):
        px = xs_arc[j]
        pz = arch_z(px) + .035
        g.beam('弧棚 · 纵向檩条', (px, cy0 - .18, pz), (px, cy1 + .18, pz), .032, .036, ALUM)

    # Curved translucent corrugated polycarbonate glazing shell (closed manifold thin solid!)
    t_sheet = .018
    pts_top, pts_bot = [], []
    ny = n_bays
    ys_sh = [cy0 - .16 + i * ((cy1 - cy0) + .32) / ny for i in range(ny + 1)]
    for iy, sy in enumerate(ys_sh):
        for ix, sx in enumerate(xs_arc):
            za = arch_z(sx) + .055
            pts_top.append((sx, sy, za + t_sheet))
            pts_bot.append((sx, sy, za))
    stride = n_arc + 1
    n_pts = len(pts_top)
    all_pts = pts_top + pts_bot
    faces = []
    for iy in range(ny):
        for ix in range(n_arc):
            a = iy * stride + ix
            b = a + 1
            c = a + stride + 1
            d = a + stride
            faces.append((a, b, c, d))                                 # top (+Z normal)
            faces.append((a + n_pts, d + n_pts, c + n_pts, b + n_pts)) # bottom (-Z normal)
    for ix in range(n_arc):
        # South open gable (iy=0)
        faces.append((ix, ix + n_pts, ix + 1 + n_pts, ix + 1))
        # North open gable (iy=ny)
        o = ny * stride + ix
        faces.append((o, o + 1, o + 1 + n_pts, o + n_pts))
    for iy in range(ny):
        # West eaves (ix=0)
        a = iy * stride; d = (iy + 1) * stride
        faces.append((a, d, d + n_pts, a + n_pts))
        # East eaves (ix=n_arc)
        a = iy * stride + n_arc; d = (iy + 1) * stride + n_arc
        faces.append((a, a + n_pts, d + n_pts, d))
    g.surface('弧棚 · 透光弧形顶板', all_pts, faces, POLY)

    # Raised aluminum standing-seam batten caps along each bay joint
    for ry in ys_rib:
        for j in range(n_arc):
            x_a, x_b = xs_arc[j], xs_arc[j + 1]
            g.beam('弧棚 · 压条铝缝', (x_a, ry, arch_z(x_a) + .078),
                   (x_b, ry, arch_z(x_b) + .078), .036, .020, ALUM)

    # Low masonry terrace planter box along the north terrace inside parapet
    g.block('露台 · 砖砌花池', -13.6, -1.2, ty1 - 1.15, ty1 - .26, Z_TERRACE, Z_TERRACE + .52, WALL_DEEP)
    g.block('露台 · 花池泥土', -13.45, -1.35, ty1 - 1.05, ty1 - .36, Z_TERRACE + .42, Z_TERRACE + .48, 'earth')


def build_lakeside_front(g, rng):
    """1F lakeside front wing (X in [-20.05, +17.36], Y in [10.63, 21.13]):
    - East stepped fascia + corner box + pitched red porch canopy + lakeside embankment/railing/lamps
    - Center protruding 1F glazed pavilion + round exhaust fan + warm interior + rooftop clerestory monitor + 3 red piers
    - West 1F mint-green frosted glazed wing + rooftop chiller
    """
    # ------------------------------------------------------------------
    # 1. East stepped 1F fascia band (in front of East 3F Grid Wing, X in [-0.50, +17.36])
    # ------------------------------------------------------------------
    g.block('滨湖东段 · 石裙基座', -.50, 17.36, 10.58, 14.70, Z_PLINTH_N, .05, PLINTH)
    g.block('滨湖东段 · 一层墙身', -.50, 17.36, 10.58, 14.55, .05, 3.20, WALL)
    g.block('滨湖东段 · 水平檐带', -.50, 17.42, 10.58, 14.74, 3.20, 4.44, WALL)
    g.block('滨湖东段 · 檐口压顶', -.52, 17.46, 14.50, 14.80, 4.44, 4.52, WALL_DEEP)
    # Iconic projecting corner fascia box (X in [+5.20, +8.42], Y in [13.63, 16.05])
    g.block('滨湖东段 · 凸出转角檐盒', 5.15, 8.44, 13.63, 16.05, 3.05, 4.50, WALL)
    g.block('滨湖东段 · 转角压顶', 5.12, 8.48, 13.60, 16.10, 4.50, 4.58, WALL_DEEP)
    # Recessed ground window & wall-mounted AC under east fascia (crop_hotel_lower.png!)
    g.b('滨湖东段 · 底层窗玻璃', 9.8, 14.58, 1.55, 2.20, .03, 1.75, GLASS[2])
    for sx in (-1.10, 0.0, 1.10):
        g.b('滨湖东段 · 底层窗框', 9.8 + sx, 14.62, 1.55, .055, .08, 1.80, ALUM)
    for sz in (.67, 1.85, 2.43):
        g.b('滨湖东段 · 底层窗框', 9.8, 14.62, sz, 2.26, .08, .055, ALUM)
    ac_unit(g, '滨湖东段 · 挂壁外机', 7.35, 14.82, 2.28, yaw=0.0, facing=1)

    # Small pitched bright-terracotta porch awning on East lakeside (X in [+0.20, +7.20], Y in [15.40, 19.60])
    px0, px1 = .20, 7.20
    py0, py1 = 15.40, 19.55
    zp_hi, zp_lo = 2.82, 2.10
    # Sloped corrugated roof slab + white eaves fascia trim
    pts_roof = [
        (px0, py0, zp_hi), (px1, py0, zp_hi), (px1, py1, zp_lo), (px0, py1, zp_lo),
        (px0, py0, zp_hi - .10), (px1, py0, zp_hi - .10), (px1, py1, zp_lo - .10), (px0, py1, zp_lo - .10),
    ]
    f_roof = [
        (0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)
    ]
    g.surface('滨湖东段 · 小红坡雨棚', pts_roof, f_roof, TILE_RED)
    for j in range(18):
        rx = px0 + .18 + j * ((px1 - px0 - .36) / 17.0)
        g.beam('滨湖东段 · 雨棚瓦肋', (rx, py0 + .05, zp_hi + .022), (rx, py1 - .02, zp_lo + .022), .045, .035, '#9E3E2A')
    g.block('滨湖东段 · 雨棚白封檐', px0 - .04, px1 + .04, py1 - .02, py1 + .05, zp_lo - .13, zp_lo + .02, WHITE)
    g.block('滨湖东段 · 门廊地面', px0, px1, py0, py1 - .10, Z_PLINTH_N, .06, STONE)
    for sx in (px0 + .22, (px0 + px1) * .5, px1 - .22):
        g.b('滨湖东段 · 门廊方柱', sx, py1 - .26, (zp_lo - .10 + .06) * .5, .20, .20, zp_lo - .16, WALL_DEEP)

    # Far-east lakeside stone retaining embankment + galvanized railing + 2 garden globe lamps (crop_hotel_lower.png!)
    g.block('滨湖岸线 · 砌石驳岸', 7.20, 15.80, 18.80, 20.60, Z_PLINTH_N - .65, .05, PLINTH)
    g.block('滨湖岸线 · 驳岸石压顶', 7.15, 15.85, 18.75, 20.68, .05, .18, STONE_LIGHT)
    # 3-rail galvanized metal fence along Y = 20.42
    rx0, rx1 = 7.45, 15.65
    for k in range(6):
        fx = rx0 + k * (rx1 - rx0) / 5.0
        g.b('滨湖岸线 · 铁栏立柱', fx, 20.42, .68, .048, .048, 1.02, STEEL)
        g.b('滨湖岸线 · 铁栏柱座', fx, 20.42, .20, .11, .11, .04, DARK)
    for rz in (.42, .76, 1.14):
        g.beam('滨湖岸线 · 铁栏横杆', (rx0, 20.42, rz), (rx1, 20.42, rz), .036, .036, STEEL)
    # Two lakeside pedestrian garden lamps (visible far-left of crop_hotel_lower.png!)
    for gx, gy in ((13.40, 19.65), (7.65, 19.85)):
        g.pole('滨湖岸线 · 庭园灯杆', gx, gy, .18, 2.38, .044, '#6A706F', 10)
        g.pole('滨湖岸线 · 庭园灯座', gx, gy, .18, .28, .095, DARK, 10)
        g.pole('滨湖岸线 · 乳白灯罩', gx, gy, 2.38, 2.66, .135, '#EFECE2', 14)
        g.pole('滨湖岸线 · 锥形灯帽', gx, gy, 2.65, 2.75, .21, '#585F60', 14)

    # ------------------------------------------------------------------
    # 2. Center 1F Protruding Glazed Pavilion + Clerestory Monitor + 3 Red Chimney Piers
    #    X in [-9.80, -0.50], Y in [11.50, 21.12]
    # ------------------------------------------------------------------
    cx0, cx1 = -9.80, -.50
    cy0, cy1 = 11.50, 21.12
    g.block('滨湖矮楼 · 台基石裙', cx0, cx1, cy0, cy1, Z_PLINTH_N, .06, PLINTH)
    g.block('滨湖矮楼 · 室内石地', cx0 + .25, cx1 - .25, cy0 + .25, cy1 - .25, .02, .12, STONE_LIGHT)
    # Interior warm dining room shell behind large lakeside glass (kept strictly behind yw_pav!)
    yw_pav = cy1 - .44
    g.block('滨湖矮楼 · 室内后墙', cx0 + .30, cx1 - .30, cy0 + .30, cy0 + .65, .12, 3.25, '#6E452E')
    g.block('滨湖矮楼 · 室内侧墙', cx1 - .42, cx1 - .20, cy0 + .30, yw_pav - .25, .12, 3.25, INTERIOR)
    g.block('滨湖矮楼 · 室内吊顶', cx0 + .25, cx1 - .25, cy0 + .30, yw_pav - .25, 3.12, 3.30, '#D8CEBC')
    # 3 round banquet tables & chairs inside lakeside dining room (subtle realistic interior depth!)
    for tx in (-7.6, -5.0, -2.5):
        ty = 17.4
        g.pole('矮楼室内 · 餐桌布', tx, ty, .12, .78, .72, '#DDD5C5', 16)
        g.pole('矮楼室内 · 桌面转盘', tx, ty, .78, .81, .42, '#C8D0CE', 14)
        for ci in range(6):
            ca = ci * tau / 6.0
            chx, chy = tx + .92 * cos(ca), ty + .92 * sin(ca)
            g.b('矮楼室内 · 餐椅', chx, chy, .45, .40, .40, .42, '#B79348', yaw=ca)
            g.b('矮楼室内 · 椅背', chx + .17 * cos(ca), chy + .17 * sin(ca), .74, .06, .38, .48, '#A9843D', yaw=ca)

    # Structural piers & low sill wall on North lakeside elevation (Y = 20.68, recessed under 0.45m eaves!)
    g.block('滨湖矮楼 · 窗下矮墙', cx0, cx1, yw_pav - .24, yw_pav, .06, .68, WALL)
    g.block('滨湖矮楼 · 门楣过梁', cx0, cx1, yw_pav - .26, yw_pav + .04, 3.04, 3.42, WALL_DEEP)
    pier_xs = [cx0 + .24, -6.70, -3.60, cx1 - .24]
    for px in pier_xs:
        g.b('滨湖矮楼 · 砖砌柱墩', px, yw_pav - .10, 1.88, .48, .36, 3.10, WALL)
    # East solid wall of pavilion
    g.block('滨湖矮楼 · 东侧实墙', cx1 - .36, cx1, cy0, yw_pav, .06, 3.42, WALL)

    # 3 large dark-aluminum glazed pavilion window bays
    for i in range(3):
        bx0 = pier_xs[i] + .24
        bx1 = pier_xs[i + 1] - .24
        bw = bx1 - bx0
        bx = (bx0 + bx1) * .5
        g.b('滨湖矮楼 · 大窗玻璃', bx, yw_pav - .14, 1.86, bw - .06, .016, 2.30, GLASS[i % len(GLASS)])
        # Dark aluminum perimeter & internal mullions (transom at z = 2.26)
        for sx in (bx0 + .03, bx - bw * .17, bx + bw * .17, bx1 - .03):
            g.b('滨湖矮楼 · 深铝窗梃', sx, yw_pav - .10, 1.86, .048, .085, 2.34, ALUM_DARK)
        for sz in (.70, 2.26, 3.02):
            g.b('滨湖矮楼 · 深铝横梃', bx, yw_pav - .10, sz, bw, .085, .048, ALUM_DARK)

    # Iconic hollow-shroud circular exhaust fan mounted in west-side upper transom pane (crop_hotel_lower.png!)
    fx, fy, fz = -7.95, yw_pav - .06, 2.64
    g.b('滨湖矮楼 · 排风扇背板', fx, fy, fz, .62, .035, .62, '#2B3032')
    # Hollow 16-segment cylindrical outer shroud ring so fan hub & angled blades are clearly visible!
    n_seg = 16
    r_in, r_out = .215, .252
    y_a, y_b = fy + .018, fy + .145
    sh_pts, sh_faces = [], []
    for k in range(n_seg):
        a = k * tau / n_seg
        ca, sa = cos(a), sin(a)
        sh_pts.extend([
            (fx + r_out * ca, y_a, fz + r_out * sa),
            (fx + r_out * ca, y_b, fz + r_out * sa),
            (fx + r_in * ca,  y_b, fz + r_in * sa),
            (fx + r_in * ca,  y_a, fz + r_in * sa),
        ])
    for k in range(n_seg):
        o0 = k * 4
        o1 = ((k + 1) % n_seg) * 4
        for j in range(4):
            jn = (j + 1) % 4
            sh_faces.append((o0 + j, o1 + j, o1 + jn, o0 + jn))
    g.surface('滨湖矮楼 · 排风扇外圈', sh_pts, sh_faces, '#424749')
    g.tube('滨湖矮楼 · 排风扇芯轴', (fx, fy + .02, fz), (fx, fy + .12, fz), .052, STEEL, 12)
    for k in range(5):
        a = k * tau / 5.0
        g.beam('滨湖矮楼 · 排风扇叶片', (fx, fy + .075, fz),
               (fx + .20 * cos(a), fy + .095, fz + .20 * sin(a)), .058, .014, '#7E8486')
    for k in range(4):
        a = k * pi / 4.0
        g.beam('滨湖矮楼 · 排风扇护丝',
               (fx - .21 * cos(a), fy + .135, fz - .21 * sin(a)),
               (fx + .21 * cos(a), fy + .135, fz + .21 * sin(a)), .008, .008, STEEL)

    # Deep cantilevered thin dark-red concrete roof eaves (Z = 3.42 .. 3.74, overhangs to Y = 21.18!)
    g.block('滨湖矮楼 · 深挑檐底板', cx0 - .20, cx1 + .30, cy0, cy1 + .06, 3.42, 3.68, EAVE_DARK)
    g.block('滨湖矮楼 · 挑檐立边', cx0 - .22, cx1 + .32, cy1 + .02, cy1 + .08, 3.40, 3.76, WALL_DEEP)
    g.block('滨湖矮楼 · 屋面防水层', cx0, cx1, cy0, cy1 - .06, 3.68, 3.74, '#6A655E')
    # Exposed grey rainwater/conduit pipes wrapping neatly along the pavilion fascia (crop_hotel_lower.png!)
    g.tube('滨湖矮楼 · 外露灰管', (-4.20, yw_pav + .04, 3.04), (-8.45, yw_pav + .04, 3.04), .019, STEEL, 8)
    g.tube('滨湖矮楼 · 外露灰管', (-8.45, yw_pav + .04, 3.04), (-8.45, yw_pav + .04, 3.55), .019, STEEL, 8)
    g.tube('滨湖矮楼 · 外露灰管', (-3.62, yw_pav + .06, 3.04), (-3.62, yw_pav + .06, .12), .020, STEEL, 8)
    # Ashlar granite coping ledge & horizontal masonry course joints along exposed lakeside plinth
    g.block('滨湖岸线 · 勒脚石压条', -20.12, -.45, cy1 - .02, cy1 + .08, .02, .12, STONE_LIGHT)
    for j in range(4):
        zj = -.28 - j * .42
        g.b('滨湖岸线 · 砌石灰缝', -10.30, cy1 + .008, zj, 19.65, .016, .018, '#4E4A45')
    for ix in range(18):
        px_j = -19.8 + ix * 1.12
        g.b('滨湖岸线 · 砌石竖缝', px_j, cy1 + .008, -.70, .018, .016, 1.45, '#4E4A45')

    # Raised Rooftop Clerestory Monitor Box (X in [-9.25, -1.15], Y in [13.90, 19.65], z = 3.74 .. 5.14)
    mx0, mx1 = -9.25, -1.15
    my0, my1 = 13.90, 19.65
    mz0, mz1 = 3.74, 4.98
    g.block('屋顶夹层 · 底部墙裙', mx0, mx1, my0, my1, mz0, mz0 + .34, WALL)
    g.block('屋顶夹层 · 后侧实墙', mx0, mx1, my0, my0 + .30, mz0 + .34, mz1, WALL)
    g.block('屋顶夹层 · 东侧实墙', mx1 - .32, mx1, my0, my1, mz0 + .34, mz1, WALL)
    # Front (North) clerestory piers & recessed dark horizontal barred windows
    m_piers = [mx0 + .26, -6.95, -4.65, -2.65, mx1 - .26]
    for mpx in m_piers:
        g.b('屋顶夹层 · 夹层砖柱', mpx, my1 - .14, (mz0 + .34 + mz1) * .5, .44, .30, mz1 - mz0 - .34, WALL)
    for i in range(len(m_piers) - 1):
        wx0 = m_piers[i] + .22
        wx1 = m_piers[i + 1] - .22
        wx = (wx0 + wx1) * .5
        ww = wx1 - wx0
        g.b('屋顶夹层 · 暗色高窗', wx, my1 - .20, (mz0 + .34 + mz1) * .5, ww, .04, mz1 - mz0 - .36, DARK)
        for sz in (4.24, 4.46, 4.68, 4.88):
            g.b('屋顶夹层 · 高窗横条', wx, my1 - .12, sz, ww, .035, .026, ALUM_DARK)
        for sx in (wx - ww * .25, wx + ww * .25):
            g.b('屋顶夹层 · 高窗竖条', sx, my1 - .12, (mz0 + .34 + mz1) * .5, .028, .035, mz1 - mz0 - .36, ALUM_DARK)
    # West side clerestory strip (X = mx0)
    g.b('屋顶夹层 · 西侧高窗', mx0 + .18, (my0 + my1) * .5, (mz0 + .34 + mz1) * .5, .04, my1 - my0 - .70, mz1 - mz0 - .36, DARK)
    for sz in (4.24, 4.56, 4.86):
        g.b('屋顶夹层 · 西侧横条', mx0 + .10, (my0 + my1) * .5, sz, .035, my1 - my0 - .66, .026, ALUM_DARK)
    # Crisp cantilevered monitor roof slab (overhanging 0.42m all around!)
    g.block('屋顶夹层 · 出挑顶板', mx0 - .42, mx1 + .42, my0 - .36, my1 + .44, mz1, mz1 + .18, WALL_DEEP)
    g.block('屋顶夹层 · 顶板滴水', mx0 - .44, mx1 + .44, my0 - .38, my1 + .46, mz1 - .04, mz1, EAVE_DARK)
    g.block('屋顶夹层 · 屋顶砂面', mx0 - .20, mx1 + .20, my0 - .15, my1 + .20, mz1 + .18, mz1 + .22, '#6A655E')

    # Three Iconic Vertical Terracotta Chimney / Exhaust Piers behind the monitor roof!
    # Tall east chimney pier (matches tall red block left of clerestory in crop_hotel_upper.png!)
    g.block('屋顶竖墩 · 高排风烟道', -2.30, -1.15, 14.55, 15.85, mz1 + .18, 7.28, WALL)
    g.block('屋顶竖墩 · 烟道压顶', -2.35, -1.10, 14.50, 15.90, 7.28, 7.36, WALL_DEEP)
    # Two lower twin exhaust piers on the west side
    for px_lo, px_hi in ((-6.15, -5.20), (-7.55, -6.65)):
        g.block('屋顶竖墩 · 矮排风墩', px_lo, px_hi, 14.35, 15.55, mz1 + .18, 6.26, WALL)
        g.block('屋顶竖墩 · 烟道压顶', px_lo - .04, px_hi + .04, 14.31, 15.59, 6.26, 6.33, WALL_DEEP)

    # ------------------------------------------------------------------
    # 3. West 1F Mint-Green Frosted Glazed Wing (X in [-20.05, -9.80], Y in [10.65, 21.12])
    # ------------------------------------------------------------------
    wx0, wx1 = -20.05, -9.80
    wy0, wy1 = 10.65, 21.12
    g.block('滨湖西段 · 台基石裙', wx0, wx1, wy0, wy1, Z_PLINTH_N, .06, PLINTH)
    g.block('滨湖西段 · 窗下矮墙', wx0, wx1, wy1 - .42, wy1 - .14, .06, .68, WALL)
    g.block('滨湖西段 · 后侧墙体', wx0, wx1, wy0, wy0 + .36, .06, 3.42, WALL)
    g.block('滨湖西段 · 西侧山墙', wx0, wx0 + .36, wy0, wy1 - .14, .06, 3.42, WALL)
    g.block('滨湖西段 · 屋面结构', wx0 - .04, wx1, wy0, wy1 + .04, 3.42, 3.74, WALL_DEEP)
    g.block('滨湖西段 · 挑檐暗边', wx0 - .06, wx1, wy1 - .02, wy1 + .06, 3.36, 3.44, EAVE_DARK)
    g.block('滨湖西段 · 屋面防水层', wx0 + .16, wx1 - .10, wy0 + .16, wy1 - .14, 3.74, 3.80, '#6A655E')
    # 3 wide mint-green frosted glazed bays separated by terracotta piers (crop_hotel_lower.png!)
    wp_xs = [wx0 + .28, -16.65, -13.25, wx1 - .18]
    for wpx in wp_xs:
        g.b('滨湖西段 · 砖砌窗墩', wpx, wy1 - .26, 1.88, .44, .32, 3.12, WALL)
    for i in range(3):
        bx0 = wp_xs[i] + .22
        bx1 = wp_xs[i + 1] - .22
        bw = bx1 - bx0
        bx = (bx0 + bx1) * .5
        # Frosted mint-green glass panels (lower & upper) with crisp aluminum grid
        g.b('滨湖西段 · 浅绿磨砂玻', bx, wy1 - .28, 1.88, bw - .04, .022, 2.38, MINT_GLASS)
        for frac in (0.0, .33, .67, 1.0):
            g.b('滨湖西段 · 铝窗竖框', bx0 + frac * bw, wy1 - .24, 1.88, .042, .072, 2.40, ALUM)
        for sz in (.70, 2.32, 3.06):
            g.b('滨湖西段 · 铝窗横框', bx, wy1 - .24, sz, bw, .072, .044, ALUM)
    # Far-west white rooftop equipment cabinet (visible in crop_hotel_right.png!)
    g.block('滨湖西段 · 屋顶设备柜', -18.60, -17.45, 16.20, 17.30, 3.80, 5.25, '#D5D1C7')
    g.block('滨湖西段 · 设备柜顶盖', -18.64, -17.41, 16.16, 17.34, 5.25, 5.32, STEEL)


def build(m):
    m.site('center-zhuyuan-east', '竹园宾馆 · 湖畔东翼', ANCHOR, pad=PAD_ID)
    g = Local(m)
    rng = random.Random(20261219)
    build_east_grid_wing(g, rng)
    build_west_five_wing(g, rng)
    build_terrace_and_canopy(g)
    build_lakeside_front(g, rng)
