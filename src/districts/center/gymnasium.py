# SPDX-License-Identifier: MIT
"""SCAU Tianjiabing Comprehensive Training Gymnasium (田家炳体育馆 / 综合训练馆, OSM way 205485826).

Pure-Python MeshCollector model (no bpy dependency).
Local coordinate system anchored at footprint center (-93.8702, -246.9532),
rotated +0.003033 rad (+0.174 deg CCW from East):
  +X = East (+24.65 m), -X = West (-24.65 m, facing Ningyin Lake & road)
  +Y = North (+52.44 m, soaring north wing), -Y = South (-52.44 m, main road entrance)
  +Z = Elevation above 1F finished floor level (world PAD_Z = 10.873 m).

See gymnasium.md for Wikimedia Commons photo citations, measurements, estimates,
and explicit boundary between photographed facades (West, South, North) and
symmetrically inferred East facade.
"""
from math import cos, sin, atan2, hypot

ANCHOR = (-93.8702, -246.9532)
ANGLE = 0.003033
PAD_ID = '205485826'
PAD_Z = 10.873

HALF_W = 24.65   # East-West half width (total 49.30 m across 5 bays)
HALF_L = 52.44   # North-South half length (total 104.88 m across 14 bays)
EAVE_EW = 3.45   # Cantilevered translucent eaves projection on West & East
EAVE_NS = 3.75   # Cantilevered translucent eaves projection on North & South

N_BAYS_NS = 14   # 2 North 3F annex bays + 1 Glass atrium lobby bay + 11 Main hall bays
N_BAYS_EW = 5    # 5 structural bays across North & South facades

# Structural bay boundary coordinates (exact uniform column grid)
# Y ordered from South (-52.44) to North (+52.44): indices 0..14
PIER_YS = [-HALF_L + i * (2.0 * HALF_L / N_BAYS_NS) for i in range(N_BAYS_NS + 1)]
# X ordered from West (-24.65) to East (+24.65): indices 0..5
PIER_XS = [-HALF_W + i * (2.0 * HALF_W / N_BAYS_EW) for i in range(N_BAYS_EW + 1)]

# Natural cubic spline control points for the signature S-wave roof profile z_roof(y)
# (roof deck upper surface elevation relative to 1F FFL).
# Calibrated photogrammetrically from NW lakefront elevation and SW street perspective.
_ROOF_CTRL = [
    (-56.19, 15.55),  # South eaves outer tip
    (-52.44, 15.95),  # South facade wall line (Pier 0)
    (-37.46, 16.78),  # South arch rise (Pier 2)
    (-22.47, 16.92),  # South convex arch crest (Pier 4)
    (-7.49,  15.72),  # Mid-hall descending slope (Pier 6)
    (7.49,   14.22),  # Approaching concave trough (Pier 8)
    (18.00,  13.86),  # Lowest concave trough (Bay M2-M3)
    (29.97,  14.72),  # Glass lobby south pier (Pier 11)
    (37.46,  15.88),  # Glass lobby north pier (Pier 12)
    (44.95,  17.42),  # North annex mid pier (Pier 13)
    (52.44,  19.28),  # North facade wall line (Pier 14)
    (56.19,  20.48),  # Soaring north eaves outer tip
]


def _build_natural_spline(pts):
    """Precompute natural cubic spline coefficients in pure Python."""
    n = len(pts) - 1
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    h = [xs[i + 1] - xs[i] for i in range(n)]
    alpha = [0.0] * (n + 1)
    for i in range(1, n):
        alpha[i] = (3.0 / h[i]) * (ys[i + 1] - ys[i]) - (3.0 / h[i - 1]) * (ys[i] - ys[i - 1])
    l = [1.0] + [0.0] * n
    mu = [0.0] * (n + 1)
    z = [0.0] * (n + 1)
    for i in range(1, n):
        l[i] = 2.0 * (xs[i + 1] - xs[i - 1]) - h[i - 1] * mu[i - 1]
        mu[i] = h[i] / l[i]
        z[i] = (alpha[i] - h[i - 1] * z[i - 1]) / l[i]
    l[n] = 1.0
    c = [0.0] * (n + 1)
    b = [0.0] * n
    d = [0.0] * n
    for j in range(n - 1, -1, -1):
        c[j] = z[j] - mu[j] * c[j + 1]
        b[j] = (ys[j + 1] - ys[j]) / h[j] - h[j] * (c[j + 1] + 2.0 * c[j]) / 3.0
        d[j] = (c[j + 1] - c[j]) / (3.0 * h[j])
    return xs, ys, b, c, d


_SPLINE = _build_natural_spline(_ROOF_CTRL)


def roof_z(y):
    """Smooth S-wave roof upper surface Z(y) in local metres."""
    xs, ys, b, c, d = _SPLINE
    if y <= xs[0]:
        return ys[0] + b[0] * (y - xs[0])
    if y >= xs[-1]:
        i = len(b) - 1
        dx = xs[-1] - xs[i]
        slope = b[i] + 2.0 * c[i] * dx + 3.0 * d[i] * dx * dx
        return ys[-1] + slope * (y - xs[-1])
    lo, hi = 0, len(b) - 1
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if xs[mid] <= y:
            lo = mid
        else:
            hi = mid - 1
    dx = y - xs[lo]
    return ys[lo] + b[lo] * dx + c[lo] * dx * dx + d[lo] * dx * dx * dx


def roof_slope(y):
    """Derivative dz/dy of the roof wave curve."""
    eps = 0.05
    return (roof_z(y + eps) - roof_z(y - eps)) / (2.0 * eps)


# Architectural palette observed from Panoramio/Wikimedia Commons photos
WHITE_CONC = '#D9D7CE'     # Bold white painted concrete piers & beams (controlled albedo for AgX)
WHITE_TILE = '#E0DFD8'     # Floating white square ceramic tile infill panels
TILE_GROUT = '#A8ABA4'     # Recessed expansion joints between tile panels
TEAL_TILE = '#194E4F'      # Signature deep teal-green glazed ceramic base & spandrels
TEAL_DARK = '#133C3E'      # Deep shadow/recessed teal trim
LOUVER_GREEN = '#2E5245'   # Dark green anodized aluminum clerestory louvers
LOUVER_FRAME = '#164442'   # Deep teal-green clerestory mullions & perimeter frames
MINT_FROST = '#A4C5A2'     # Luminous pale celadon-green frosted glazing on 2F North Annex
GLASS_CLEAR = '#9CC0C2'    # Clear blue-green glass for West Staircase Atrium & South Doors
GLASS_CURTAIN = '#2E5258'  # Reflective dark teal-blue architectural glass (3F / North windows)
GLASS_DOOR = '#62908E'     # Clearer green-tinted entrance door glazing revealing interior foyer
ALUM_WHITE = '#DCDAD0'     # Cream-white aluminum door/window frames
ALUM_DARK = '#364042'      # Curtain wall structural mullions
STEEL_TRUSS = '#A4A8A1'    # Painted light-grey structural steel roof trusses & purlins
FASCIA_DARK = '#4A5250'    # Dark metallic roof fascia edge trim
ROOF_METAL = '#959B96'     # Standing-seam grey-silver metal roof deck
POLY_EAVE = '#D4DBCE'      # Translucent ribbed polycarbonate eaves skylight sheets
STONE_RUBBLE = '#6E685B'   # Rubble-stone sloped foundation retaining skirt
STONE_CAP = '#A6A094'      # Concrete/granite coping cap & ramp curbs
PLAQUE_STONE = '#BDB9AC'   # Brushed pale granite dedication plaque
PLAQUE_TEXT = '#42413C'    # Subtle engraved relief bands on plaque
DOOR_STRIPE = '#B8342A'    # Iconic horizontal red safety stripes on South glass doors
FOYER_WARM = '#C88E58'     # Warm interior lobby wall glow visible through West glass atrium
INTERIOR_WALL = '#C6C2B6'  # Light interior gymnasium wall & stair concrete
WOOD_FLOOR = '#B88D56'     # Subtle warm timber badminton floor glimpse inside foyer
STEEL_RAIL = '#B5BAB8'     # Brushed stainless handles & interior handrails


class Local:
    """Coordinate transform helper mapping local building coords to Wushan metres."""
    def __init__(self, m):
        self.m = m
        self.c = cos(ANGLE)
        self.s = sin(ANGLE)

    def pt(self, x, y, z):
        return (ANCHOR[0] + x * self.c - y * self.s,
                ANCHOR[1] + x * self.s + y * self.c,
                z)

    def box(self, name, x, y, z, w, d, h, mat, yaw=0.0):
        self.m.box(name, self.pt(x, y, z), (w, d, h), mat, ANGLE + yaw)

    def block(self, name, x0, x1, y0, y1, z0, z1, mat):
        self.box(name, (x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5,
                 abs(x1 - x0), abs(y1 - y0), abs(z1 - z0), mat)

    def beam(self, name, a, b, w, d, mat):
        self.m.beam(name, self.pt(*a), self.pt(*b), w, d, mat)

    def cyl(self, name, a, b, r, mat, sides=10):
        self.m.cylinder(name, self.pt(*a), self.pt(*b), r, mat, sides)

    def mesh(self, name, pts, faces, mat):
        self.m.mesh(name, [self.pt(*p) for p in pts], faces, mat)


def _closed_ribbon_solid(g, name, x_vals, y_vals, z_bot_fn, z_top_fn, mat):
    """Build a watertight, outward-oriented curved slab over grid x_vals x y_vals."""
    nx = len(x_vals)
    ny = len(y_vals)
    pts = []
    # Top grid: indices [0 .. nx*ny - 1]
    for j, y in enumerate(y_vals):
        for i, x in enumerate(x_vals):
            pts.append((x, y, z_top_fn(x, y)))
    # Bottom grid: indices [nx*ny .. 2*nx*ny - 1]
    off = nx * ny
    for j, y in enumerate(y_vals):
        for i, x in enumerate(x_vals):
            pts.append((x, y, z_bot_fn(x, y)))

    def top(i, j):
        return j * nx + i

    def bot(i, j):
        return off + j * nx + i

    faces = []
    # Top faces (+Z normal: CCW from above -> (i,j), (i+1,j), (i+1,j+1), (i,j+1))
    for j in range(ny - 1):
        for i in range(nx - 1):
            faces.append((top(i, j), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1)))
    # Bottom faces (-Z normal: reverse winding)
    for j in range(ny - 1):
        for i in range(nx - 1):
            faces.append((bot(i, j), bot(i, j + 1), bot(i + 1, j + 1), bot(i + 1, j)))
    # South rim (j = 0, -Y normal)
    for i in range(nx - 1):
        faces.append((bot(i, 0), bot(i + 1, 0), top(i + 1, 0), top(i, 0)))
    # North rim (j = ny - 1, +Y normal)
    for i in range(nx - 1):
        faces.append((top(i, ny - 1), top(i + 1, ny - 1), bot(i + 1, ny - 1), bot(i, ny - 1)))
    # West rim (i = 0, -X normal)
    for j in range(ny - 1):
        faces.append((top(0, j), top(0, j + 1), bot(0, j + 1), bot(0, j)))
    # East rim (i = nx - 1, +X normal)
    for j in range(ny - 1):
        faces.append((bot(nx - 1, j), bot(nx - 1, j + 1), top(nx - 1, j + 1), top(nx - 1, j)))

    g.mesh(name, pts, faces, mat)


def _trapezoid_prism_x(g, name, x0, x1, y0, y1, z_b0, z_b1, z_t0, z_t1, mat):
    """Closed 6-face prism spanning [x0, x1] with linearly sloped bottom/top along y."""
    pts = [
        (x0, y0, z_b0), (x1, y0, z_b0), (x1, y1, z_b1), (x0, y1, z_b1),  # 0..3 bottom
        (x0, y0, z_t0), (x1, y0, z_t0), (x1, y1, z_t1), (x0, y1, z_t1),  # 4..7 top
    ]
    faces = [
        (4, 5, 6, 7),  # top (+Z)
        (0, 3, 2, 1),  # bottom (-Z)
        (0, 1, 5, 4),  # south (-Y)
        (2, 3, 7, 6),  # north (+Y)
        (0, 4, 7, 3),  # west (-X)
        (1, 2, 6, 5),  # east (+X)
    ]
    g.mesh(name, pts, faces, mat)


def _louver_window_we(g, prefix, x_face, sign_x, y0, y1, z0, z1, n_panes=4, n_blades=7, sloped_top=False):
    """Build a 3D recessed green-framed louvered clerestory window on West (sign_x=-1) or East (+1).
    If sloped_top=True, z1 is a callable z1(y) for the rising North Annex triangular clerestory."""
    out = sign_x
    z1_a = z1(y0) if sloped_top else z1
    z1_b = z1(y1) if sloped_top else z1
    if min(z1_a, z1_b) <= z0 + 0.12:
        return
    # Dark glass backing inside recess
    x_gl_a = x_face - out * 0.24
    x_gl_b = x_face - out * 0.18
    if sloped_top:
        _trapezoid_prism_x(g, prefix + ' · 高窗暗玻',
                           min(x_gl_a, x_gl_b), max(x_gl_a, x_gl_b),
                           y0 + 0.04, y1 - 0.04, z0 + 0.04, z0 + 0.04, z1_a - 0.04, z1_b - 0.04,
                           GLASS_CURTAIN)
    else:
        g.block(prefix + ' · 高窗暗玻', min(x_gl_a, x_gl_b), max(x_gl_a, x_gl_b),
                y0 + 0.04, y1 - 0.04, z0 + 0.04, z1_a - 0.04, GLASS_CURTAIN)

    # Outer teal-green perimeter frame
    xf0 = min(x_face - out * 0.20, x_face + out * 0.02)
    xf1 = max(x_face - out * 0.20, x_face + out * 0.02)
    # Bottom sill bar
    g.block(prefix + ' · 绿框窗台', xf0, xf1, y0, y1, z0, z0 + 0.085, LOUVER_FRAME)
    # Top header bar (sloped or horizontal)
    if sloped_top:
        _trapezoid_prism_x(g, prefix + ' · 绿框斜顶', xf0, xf1, y0, y1,
                           z1_a - 0.085, z1_b - 0.085, z1_a, z1_b, LOUVER_FRAME)
    else:
        g.block(prefix + ' · 绿框顶梃', xf0, xf1, y0, y1, z1_a - 0.085, z1_a, LOUVER_FRAME)

    # Vertical mullions dividing n_panes
    span = y1 - y0
    for k in range(n_panes + 1):
        ym = y0 + span * k / n_panes
        zt = (z1(ym) if sloped_top else z1_a) - 0.06
        if zt > z0 + 0.12:
            g.block(prefix + ' · 绿框竖梃', xf0, xf1, ym - 0.04, ym + 0.04, z0 + 0.07, zt, LOUVER_FRAME)

    # Angled 3D horizontal dark-green louver blades
    max_z = max(z1_a, z1_b)
    step = (max_z - z0 - 0.18) / max(1, n_blades)
    if step < 0.12:
        n_blades = max(1, int((max_z - z0 - 0.18) / 0.16))
        step = (max_z - z0 - 0.18) / max(1, n_blades)
    for b in range(n_blades):
        zb = z0 + 0.12 + (b + 0.5) * step
        # Determine valid y range below sloped top
        if sloped_top:
            ya, yb = y0 + 0.05, y1 - 0.05
            # Linear interpolation for exact cutoff where z1(y) - 0.10 == zb
            za_lim, zb_lim = z1_a - 0.10, z1_b - 0.10
            if zb >= max(za_lim, zb_lim):
                continue
            if zb > za_lim:
                t = (zb - za_lim) / max(1e-5, zb_lim - za_lim)
                ya = y0 + 0.05 + t * (y1 - y0 - 0.10)
            elif zb > zb_lim:
                t = (zb - zb_lim) / max(1e-5, za_lim - zb_lim)
                yb = y1 - 0.05 - t * (y1 - y0 - 0.10)
            if yb - ya < 0.25:
                continue
        else:
            ya, yb = y0 + 0.05, y1 - 0.05
        # Tilted louver blade (outward downward weather lip)
        x_in = x_face - out * 0.14
        x_out = x_face - out * 0.01
        dz_tilt = 0.036
        pts = [
            (x_in, ya, zb + dz_tilt), (x_out, ya, zb - dz_tilt),
            (x_out, yb, zb - dz_tilt), (x_in, yb, zb + dz_tilt),
            (x_in, ya, zb + dz_tilt + 0.018), (x_out, ya, zb - dz_tilt + 0.018),
            (x_out, yb, zb - dz_tilt + 0.018), (x_in, yb, zb + dz_tilt + 0.018),
        ]
        # Ensure outward normal orientation regardless of sign_x
        if out > 0:
            faces = [(4, 5, 6, 7), (0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 7, 6), (0, 4, 7, 3), (1, 2, 6, 5)]
        else:
            faces = [(4, 7, 6, 5), (0, 1, 2, 3), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)]
        g.mesh(prefix + ' · 绿色百叶', pts, faces, LOUVER_GREEN)


def _louver_window_ns(g, prefix, y_face, sign_y, x0, x1, z0, z1, n_panes=4, n_blades=7):
    """Build a 3D recessed green-framed louvered clerestory window on South (sign_y=-1) or North (+1)."""
    out = sign_y
    if z1 <= z0 + 0.15:
        return
    y_gl_a = y_face - out * 0.24
    y_gl_b = y_face - out * 0.18
    g.block(prefix + ' · 高窗暗玻', x0 + 0.04, x1 - 0.04,
            min(y_gl_a, y_gl_b), max(y_gl_a, y_gl_b), z0 + 0.04, z1 - 0.04, GLASS_CURTAIN)
    yf0 = min(y_face - out * 0.20, y_face + out * 0.02)
    yf1 = max(y_face - out * 0.20, y_face + out * 0.02)
    g.block(prefix + ' · 绿框窗台', x0, x1, yf0, yf1, z0, z0 + 0.085, LOUVER_FRAME)
    g.block(prefix + ' · 绿框顶梃', x0, x1, yf0, yf1, z1 - 0.085, z1, LOUVER_FRAME)
    span = x1 - x0
    for k in range(n_panes + 1):
        xm = x0 + span * k / n_panes
        g.block(prefix + ' · 绿框竖梃', xm - 0.04, xm + 0.04, yf0, yf1, z0 + 0.07, z1 - 0.07, LOUVER_FRAME)
    step = (z1 - z0 - 0.18) / max(1, n_blades)
    for b in range(n_blades):
        zb = z0 + 0.10 + (b + 0.5) * step
        y_in = y_face - out * 0.14
        y_out = y_face - out * 0.01
        dz_tilt = 0.036
        pts = [
            (x0 + 0.05, y_in, zb + dz_tilt), (x1 - 0.05, y_in, zb + dz_tilt),
            (x1 - 0.05, y_out, zb - dz_tilt), (x0 + 0.05, y_out, zb - dz_tilt),
            (x0 + 0.05, y_in, zb + dz_tilt + 0.018), (x1 - 0.05, y_in, zb + dz_tilt + 0.018),
            (x1 - 0.05, y_out, zb - dz_tilt + 0.018), (x0 + 0.05, y_out, zb - dz_tilt + 0.018),
        ]
        if out > 0:
            faces = [(4, 5, 6, 7), (0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 7, 6), (0, 4, 7, 3), (1, 2, 6, 5)]
        else:
            faces = [(4, 7, 6, 5), (0, 1, 2, 3), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)]
        g.mesh(prefix + ' · 绿色百叶', pts, faces, LOUVER_GREEN)


def _floating_white_panel_we(g, prefix, x_wall, sign_x, y0, y1, z0, z1, with_slits=True):
    """Floating white ceramic tile panel with 5 horizontal courses, shadow reveal & side slit windows."""
    out = sign_x
    inset = 0.42  # Recessed shadow margin next to structural piers
    py0, py1 = y0 + inset, y1 - inset
    # Recessed dark backing wall behind panel & inside vertical shadow channels
    xw0 = min(x_wall - out * 0.25, x_wall)
    xw1 = max(x_wall - out * 0.25, x_wall)
    g.block(prefix + ' · 退进背墙', xw0, xw1, y0, y1, z0 - 0.12, z1 + 0.35, WHITE_CONC)

    # 5 crisp horizontal courses of projecting white tile slabs (matching crop_sw_west_facade & crop_sw_south_facade)
    n_courses = 5
    gap_z = 0.04
    course_h = (z1 - z0 - gap_z * (n_courses - 1)) / n_courses
    xp0 = min(x_wall, x_wall + out * 0.24)
    xp1 = max(x_wall, x_wall + out * 0.24)
    # Recessed dark grout core behind seams so joints read crisply
    xg0 = min(x_wall, x_wall + out * 0.17)
    xg1 = max(x_wall, x_wall + out * 0.17)
    g.block(prefix + ' · 面板暗缝衬底', xg0, xg1, py0 + 0.04, py1 - 0.04, z0 + 0.02, z1 - 0.02, TILE_GROUT)

    # Split each course horizontally into 2 clean tile sub-panels with vertical reveal seam
    ym = 0.5 * (py0 + py1)
    for k in range(n_courses):
        za = z0 + k * (course_h + gap_z)
        zb = za + course_h
        g.block(prefix + ' · 白色面砖凸板', xp0, xp1, py0, ym - 0.016, za, zb, WHITE_TILE)
        g.block(prefix + ' · 白色面砖凸板', xp0, xp1, ym + 0.016, py1, za, zb, WHITE_TILE)

    # Narrow vertical green-tinted slit accent windows nestled beside piers (observed on West bays)
    if with_slits:
        xs0 = min(x_wall - out * 0.04, x_wall + out * 0.04)
        xs1 = max(x_wall - out * 0.04, x_wall + out * 0.04)
        for sy0, sy1 in ((y0 + 0.08, py0 - 0.06), (py1 + 0.06, y1 - 0.08)):
            g.block(prefix + ' · 侧缝竖窗玻', xs0, xs1, sy0, sy1, z0 + 0.10, z1 - 0.10, LOUVER_FRAME)
            for k in range(6):
                zk = z0 + 0.10 + (z1 - z0 - 0.20) * k / 5.0
                g.block(prefix + ' · 侧缝横框',
                        min(x_wall, x_wall + out * 0.07), max(x_wall, x_wall + out * 0.07),
                        sy0 - 0.01, sy1 + 0.01, zk - 0.025, zk + 0.025, ALUM_WHITE)


def _floating_white_panel_ns(g, prefix, y_wall, sign_y, x0, x1, z0, z1, with_slits=True):
    """Floating white ceramic tile panel on South facade (5 horizontal courses x 3 columns)."""
    out = sign_y
    inset = 0.44
    px0, px1 = x0 + inset, x1 - inset
    yw0 = min(y_wall - out * 0.25, y_wall)
    yw1 = max(y_wall - out * 0.25, y_wall)
    g.block(prefix + ' · 退进背墙', x0, x1, yw0, yw1, z0 - 0.12, z1 + 0.35, WHITE_CONC)

    n_courses = 5
    gap_z = 0.04
    course_h = (z1 - z0 - gap_z * (n_courses - 1)) / n_courses
    yp0 = min(y_wall, y_wall + out * 0.24)
    yp1 = max(y_wall, y_wall + out * 0.24)
    yg0 = min(y_wall, y_wall + out * 0.17)
    yg1 = max(y_wall, y_wall + out * 0.17)
    g.block(prefix + ' · 面板暗缝衬底', px0 + 0.04, px1 - 0.04, yg0, yg1, z0 + 0.02, z1 - 0.02, TILE_GROUT)

    # 3 vertical sub-columns across the wider ~9.0m South bay (visible in crop_sw_south_facade.jpg)
    w_tot = px1 - px0
    col_x = [px0, px0 + w_tot / 3.0, px0 + 2.0 * w_tot / 3.0, px1]
    for k in range(n_courses):
        za = z0 + k * (course_h + gap_z)
        zb = za + course_h
        for c_idx in range(3):
            ca = col_x[c_idx] + (0.015 if c_idx > 0 else 0.0)
            cb = col_x[c_idx + 1] - (0.015 if c_idx < 2 else 0.0)
            g.block(prefix + ' · 白色面砖凸板', ca, cb, yp0, yp1, za, zb, WHITE_TILE)

    if with_slits:
        ys0 = min(y_wall - out * 0.04, y_wall + out * 0.04)
        ys1 = max(y_wall - out * 0.04, y_wall + out * 0.04)
        for sx0, sx1 in ((x0 + 0.08, px0 - 0.06), (px1 + 0.06, x1 - 0.08)):
            g.block(prefix + ' · 侧缝竖窗玻', sx0, sx1, ys0, ys1, z0 + 0.10, z1 - 0.10, LOUVER_FRAME)
            for k in range(6):
                zk = z0 + 0.10 + (z1 - z0 - 0.20) * k / 5.0
                g.block(prefix + ' · 侧缝横框',
                        sx0 - 0.01, sx1 + 0.01,
                        min(y_wall, y_wall + out * 0.07), max(y_wall, y_wall + out * 0.07),
                        zk - 0.025, zk + 0.025, ALUM_WHITE)


def _basement_vent_ns(g, prefix, y_face, sign_y, xc, z0=0.38, w=1.55, h=0.36):
    """Low horizontal twin-pane white-framed vent window in the teal ceramic plinth."""
    out = sign_y
    yf0 = min(y_face - out * 0.12, y_face + out * 0.04)
    yf1 = max(y_face - out * 0.12, y_face + out * 0.04)
    # Recessed dark interior pane
    g.block(prefix + ' · 底层通风窗玻', xc - w * 0.48, xc + w * 0.48,
            min(y_face - out * 0.10, y_face - out * 0.04), max(y_face - out * 0.10, y_face - out * 0.04),
            z0 + 0.05, z0 + h - 0.05, GLASS_CURTAIN)
    # White outer frame & center divider
    g.block(prefix + ' · 底层通风窗框', xc - w * 0.5, xc + w * 0.5, yf0, yf1, z0, z0 + 0.055, ALUM_WHITE)
    g.block(prefix + ' · 底层通风窗框', xc - w * 0.5, xc + w * 0.5, yf0, yf1, z0 + h - 0.055, z0 + h, ALUM_WHITE)
    for xm in (xc - w * 0.5 + 0.03, xc, xc + w * 0.5 - 0.03):
        g.block(prefix + ' · 底层通风窗框', xm - 0.03, xm + 0.03, yf0, yf1, z0 + 0.055, z0 + h - 0.055, ALUM_WHITE)


def _basement_vent_we(g, prefix, x_face, sign_x, yc, z0=0.38, w=1.75, h=0.38):
    """Low horizontal twin-pane white-framed vent window on West/East teal base."""
    out = sign_x
    xf0 = min(x_face - out * 0.12, x_face + out * 0.04)
    xf1 = max(x_face - out * 0.12, x_face + out * 0.04)
    g.block(prefix + ' · 底层通风窗玻',
            min(x_face - out * 0.10, x_face - out * 0.04), max(x_face - out * 0.10, x_face - out * 0.04),
            yc - w * 0.48, yc + w * 0.48, z0 + 0.05, z0 + h - 0.05, GLASS_CURTAIN)
    g.block(prefix + ' · 底层通风窗框', xf0, xf1, yc - w * 0.5, yc + w * 0.5, z0, z0 + 0.055, ALUM_WHITE)
    g.block(prefix + ' · 底层通风窗框', xf0, xf1, yc - w * 0.5, yc + w * 0.5, z0 + h - 0.055, z0 + h, ALUM_WHITE)
    for ym in (yc - w * 0.5 + 0.03, yc, yc + w * 0.5 - 0.03):
        g.block(prefix + ' · 底层通风窗框', xf0, xf1, ym - 0.03, ym + 0.03, z0 + 0.055, z0 + h - 0.055, ALUM_WHITE)


def build_foundation_and_piers(g):
    """Slope-adapting rubble-stone foundation plinth & perimeter bold white concrete column grid."""
    # Deep foundation plinth descending to local z = -6.40 m (world Z = 4.47 m)
    # so the NW corner (terrain Z = 4.83 m) never floats above the sloped lakeside terrain.
    # Stays strictly inside [-24.95, +24.95] x [-52.75, +52.75] (3.9 m clear of R57 bikes at y=+56.74).
    g.block('基座 · 坡地毛石勒脚', -HALF_W - 0.28, HALF_W + 0.28, -HALF_L - 0.28, HALF_L + 0.28, -6.40, -0.14, STONE_RUBBLE)
    g.block('基座 · 台基混凝土压顶', -HALF_W - 0.34, HALF_W + 0.34, -HALF_L - 0.34, HALF_L + 0.34, -0.14, 0.02, STONE_CAP)

    # Interior floor slab (provides clean floor inside South foyer & West glass lobby)
    g.block('基座 · 首层室内地坪', -HALF_W + 0.45, HALF_W - 0.45, -HALF_L + 0.45, HALF_L - 0.45, -0.10, 0.04, WOOD_FLOOR)

    # 15 pairs of bold projecting white structural piers on West (-X) and East (+X) facades
    pw = 0.84   # width along Y
    pd = 1.04   # depth along X (projects ~0.58 m proud of the recessed infill wall face)
    for i, yp in enumerate(PIER_YS):
        zt = roof_z(yp) - 1.38
        for sign_x, side_lbl in ((-1.0, '西侧'), (1.0, '东侧')):
            xc = sign_x * (HALF_W - pd * 0.5 + 0.14)
            # Main rectangular concrete pier shaft
            g.block(f'柱网 · {side_lbl}主柱墩', xc - pd * 0.5, xc + pd * 0.5, yp - pw * 0.5, yp + pw * 0.5, -0.02, zt, WHITE_CONC)
            # Subtle proud outer pilaster strip for crisp sunlight edge highlights
            x_cap0 = min(xc + sign_x * (pd * 0.5), xc + sign_x * (pd * 0.5 + 0.07))
            x_cap1 = max(xc + sign_x * (pd * 0.5), xc + sign_x * (pd * 0.5 + 0.07))
            g.block(f'柱网 · {side_lbl}柱面凸线', x_cap0, x_cap1, yp - pw * 0.38, yp + pw * 0.38, 0.02, zt - 0.04, WHITE_CONC)
            # Top bearing cap under roof steel truss
            g.block(f'柱网 · {side_lbl}柱顶垫石', xc - pd * 0.54, xc + pd * 0.54, yp - pw * 0.54, yp + pw * 0.54, zt, zt + 0.12, STONE_CAP)

    # 4 intermediate structural piers on South (-Y) and North (+Y) facades (forming 5 equal bays)
    for xp in PIER_XS[1:-1]:
        for sign_y, side_lbl, y_line in ((-1.0, '南侧', -HALF_L), (1.0, '北侧', HALF_L)):
            zt = roof_z(y_line) - 1.38
            yc = sign_y * (HALF_L - pd * 0.5 + 0.14)
            g.block(f'柱网 · {side_lbl}主柱墩', xp - pw * 0.5, xp + pw * 0.5, yc - pd * 0.5, yc + pd * 0.5, -0.02, zt, WHITE_CONC)
            y_cap0 = min(yc + sign_y * (pd * 0.5), yc + sign_y * (pd * 0.5 + 0.07))
            y_cap1 = max(yc + sign_y * (pd * 0.5), yc + sign_y * (pd * 0.5 + 0.07))
            g.block(f'柱网 · {side_lbl}柱面凸线', xp - pw * 0.38, xp + pw * 0.38, y_cap0, y_cap1, 0.02, zt - 0.04, WHITE_CONC)
            g.block(f'柱网 · {side_lbl}柱顶垫石', xp - pw * 0.54, xp + pw * 0.54, yc - pd * 0.54, yc + pd * 0.54, zt, zt + 0.12, STONE_CAP)


def build_main_hall_west_and_east(g):
    """Main Sports Hall 11-bay West facade (photographed) & East facade (symmetrically inferred)."""
    # Bays 0..10 (y from -52.44 to +29.97) are the 11 main sports hall bays.
    # (Bay 11 = Glass Lobby Atrium; Bays 12..13 = North 3F Glazed Annex.)
    for sign_x, side_lbl in ((-1.0, '西立面'), (1.0, '东立面推定')):
        x_wall = sign_x * (HALF_W - 0.44)
        for bay_idx in range(11):
            ya = PIER_YS[bay_idx] + 0.42
            yb = PIER_YS[bay_idx + 1] - 0.42
            ym = 0.5 * (ya + yb)
            zr_a = roof_z(ya)
            zr_b = roof_z(yb)
            zr_m = roof_z(ym)
            # Clerestory elevation tracks the gentle wave of the roof (verified in debug_nw_grid.jpg)
            # Reserve at least 0.68 m above main clerestory so every bay including trough has an upper louver strip.
            z_truss_bot = min(zr_a, zr_b) - 1.32
            z_panel_top = 10.65 if bay_idx <= 6 else 10.10
            z_cl_bot = z_panel_top + 0.44
            z_cl_top = min(z_cl_bot + 1.78, z_truss_bot - 0.68)

            # 1F Teal ceramic glazed base (z = 0.02 .. 3.72 m)
            xb0 = min(x_wall - sign_x * 0.22, x_wall + sign_x * 0.05)
            xb1 = max(x_wall - sign_x * 0.22, x_wall + sign_x * 0.05)
            g.block(f'主场立面 · {side_lbl}墨绿瓷砖基座', xb0, xb1, ya, yb, 0.02, 3.72, TEAL_TILE)
            # Crisp white horizontal concrete belt beam above teal base
            g.block(f'主场立面 · {side_lbl}首层压顶梁',
                    min(x_wall - sign_x * 0.18, x_wall + sign_x * 0.14),
                    max(x_wall - sign_x * 0.18, x_wall + sign_x * 0.14),
                    ya, yb, 3.72, 4.02, WHITE_CONC)
            # Low twin vent window in alternate bays
            if bay_idx in (0, 2, 4, 6, 8, 10):
                _basement_vent_we(g, f'主场立面 · {side_lbl}', x_wall + sign_x * 0.05, sign_x, ym)

            # Floating 5-course white ceramic tile panel + vertical slit windows beside piers
            _floating_white_panel_we(g, f'主场立面 · {side_lbl}', x_wall, sign_x, ya, yb, 4.06, z_panel_top, with_slits=True)

            # Horizontal white spandrel beam below main clerestory
            g.block(f'主场立面 · {side_lbl}高窗下梁',
                    min(x_wall - sign_x * 0.22, x_wall + sign_x * 0.14),
                    max(x_wall - sign_x * 0.22, x_wall + sign_x * 0.14),
                    ya, yb, z_panel_top + 0.04, z_cl_bot, WHITE_CONC)

            # Lower main green horizontal louver clerestory (3 vertical panes across 6.65 m bay)
            _louver_window_we(g, f'绿百叶高窗 · {side_lbl}', x_wall + sign_x * 0.04, sign_x,
                              ya, yb, z_cl_bot, z_cl_top, n_panes=3, n_blades=8)

            # Horizontal tie beam separating main clerestory & upper narrow louver band
            z_beam_top = z_cl_top + 0.34
            g.block(f'主场立面 · {side_lbl}高窗横梁',
                    min(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                    max(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                    ya, yb, z_cl_top, z_beam_top, WHITE_CONC)

            # Upper narrow louver strip directly beneath curved roof truss (follows wave roof!)
            if z_truss_bot > z_beam_top + 0.16:
                _louver_window_we(g, f'绿百叶高窗 · {side_lbl}上条', x_wall + sign_x * 0.02, sign_x,
                                  ya, yb, z_beam_top, lambda y: roof_z(y) - 1.38,
                                  n_panes=3, n_blades=3, sloped_top=True)

            # Recessed interior acoustic wall lining behind main hall wall (visible through clerestories)
            xi0 = min(x_wall - sign_x * 0.40, x_wall - sign_x * 0.25)
            xi1 = max(x_wall - sign_x * 0.40, x_wall - sign_x * 0.25)
            g.block(f'主场立面 · {side_lbl}内衬墙', xi0, xi1, ya, yb, 0.04, z_panel_top + 0.10, INTERIOR_WALL)


def build_south_facade_and_entrance(g):
    """Photographed 5-bay South Facade with twin glass entrance doors, tie-rod canopy,
    wheelchair ramp, brushed stone dedication plaque, and open steel roof truss above."""
    y_wall = -HALF_L + 0.44
    z_truss_bot = roof_z(-HALF_L) - 1.38  # ~14.57 m

    for bay_idx in range(N_BAYS_EW):
        xa = PIER_XS[bay_idx] + 0.42
        xb = PIER_XS[bay_idx + 1] - 0.42
        xm = 0.5 * (xa + xb)

        # Floating 5-course x 3-col white tile infill panel (identical across all 5 bays)
        _floating_white_panel_ns(g, '主场立面 · 南立面', y_wall, -1.0, xa, xb, 4.06, 10.65, with_slits=True)

        # White concrete horizontal belt beam above 1F teal base
        g.block('主场立面 · 南立面首层压顶梁', xa, xb, y_wall - 0.14, y_wall + 0.18, 3.72, 4.02, WHITE_CONC)
        # White horizontal beam below clerestory
        g.block('主场立面 · 南立面高窗下梁', xa, xb, y_wall - 0.14, y_wall + 0.22, 10.69, 11.15, WHITE_CONC)
        # Main 4-pane green louvered clerestory (z = 11.15 .. 13.00 m)
        _louver_window_ns(g, '绿百叶高窗 · 南立面', y_wall - 0.04, -1.0, xa, xb, 11.15, 13.00, n_panes=4, n_blades=8)
        # Upper white tie beam + upper narrow louver strip under open steel truss
        g.block('主场立面 · 南立面高窗横梁', xa, xb, y_wall - 0.14, y_wall + 0.20, 13.00, 13.34, WHITE_CONC)
        _louver_window_ns(g, '绿百叶高窗 · 南立面上条', y_wall - 0.02, -1.0, xa, xb, 13.34, z_truss_bot - 0.04, n_panes=4, n_blades=3)

        if bay_idx != 2:
            # Non-entrance bays (S0, S1, S3, S4): solid teal ceramic tile ground base + low vents
            g.block('主场立面 · 南立面墨绿瓷砖基座', xa, xb, y_wall - 0.05, y_wall + 0.22, 0.02, 3.72, TEAL_TILE)
            if bay_idx in (0, 3):
                _basement_vent_ns(g, '主场立面 · 南立面', y_wall - 0.05, -1.0, xm - 2.30)
            if bay_idx in (1, 4):
                _basement_vent_ns(g, '主场立面 · 南立面', y_wall - 0.05, -1.0, xm + 2.30)
            continue

        # === BAY S2 (CENTER BAY): MAIN SOUTH ENTRANCE (VERIFIED IN crop_sw_doors_plaque.jpg) ===
        # Left & right teal ceramic wall segments flanking the twin entrance doors
        door_l0, door_l1 = xm - 2.65, xm - 0.45   # Left double door (2.20 m wide)
        door_r0, door_r1 = xm + 0.45, xm + 2.65   # Right double door (2.20 m wide)
        # Central cream-white pier between the two double doors
        g.block('南入口 · 门间中柱', door_l1, door_r0, y_wall - 0.10, y_wall + 0.35, 0.02, 2.95, WHITE_CONC)
        # Flanking teal tiled walls & transom teal wall above canopy
        g.block('南入口 · 两侧墨绿瓷砖墙', xa, door_l0, y_wall - 0.05, y_wall + 0.22, 0.02, 3.72, TEAL_TILE)
        g.block('南入口 · 两侧墨绿瓷砖墙', door_r1, xb, y_wall - 0.05, y_wall + 0.22, 0.02, 3.72, TEAL_TILE)
        g.block('南入口 · 门上墨绿瓷砖墙', door_l0, door_r1, y_wall - 0.05, y_wall + 0.22, 2.95, 3.72, TEAL_TILE)

        # Low twin vent windows flanking the entrance doors (compact 1.35 m width, neatly centered!)
        _basement_vent_ns(g, '南入口 · 侧通风窗', y_wall - 0.05, -1.0, 0.5 * (xa + door_l0), z0=0.40, w=1.35, h=0.34)
        _basement_vent_ns(g, '南入口 · 侧通风窗', y_wall - 0.05, -1.0, 0.5 * (door_r1 + xb), z0=0.40, w=1.35, h=0.34)

        # Brushed pale-granite dedication plaque mounted on left teal wall (observed in crop_sw_doors_plaque.jpg)
        px_c = 0.5 * (xa + door_l0)
        g.block('南入口 · 场馆石铭牌', px_c - 0.72, px_c + 0.72, y_wall - 0.11, y_wall - 0.05, 1.04, 2.08, PLAQUE_STONE)
        # Subtle engraved relief bands (no fabricated text)
        for row_i in range(5):
            zr = 1.22 + row_i * 0.155
            w_line = 1.05 if row_i < 4 else 0.66
            g.block('南入口 · 铭牌刻线示意', px_c - w_line * 0.5, px_c + w_line * 0.5,
                    y_wall - 0.122, y_wall - 0.108, zr, zr + 0.024, PLAQUE_TEXT)

        # Twin Recessed Double-Leaf Glass Doors with Cream Surrounds & Iconic Red Push-Bar Stripes
        for d0, d1 in ((door_l0, door_l1), (door_r0, door_r1)):
            dc = 0.5 * (d0 + d1)
            # Cream plaster recessed surround frame
            g.block('南入口 · 门洞浅色门套', d0, d0 + 0.16, y_wall - 0.10, y_wall + 0.28, 0.02, 2.86, ALUM_WHITE)
            g.block('南入口 · 门洞浅色门套', d1 - 0.16, d1, y_wall - 0.10, y_wall + 0.28, 0.02, 2.86, ALUM_WHITE)
            g.block('南入口 · 门洞浅色门套', d0, d1, y_wall - 0.10, y_wall + 0.28, 2.70, 2.88, ALUM_WHITE)
            # Recessed dark-green glazed double doors
            yd = y_wall + 0.12
            g.block('南入口 · 玻璃门扇', d0 + 0.18, d1 - 0.18, yd - 0.02, yd + 0.02, 0.08, 2.66, GLASS_DOOR)
            # Door aluminum stiles & rails (with clean 8 mm center leaf parting seam)
            for sx0, sx1 in (
                (d0 + 0.16, d0 + 0.24),
                (dc - 0.085, dc - 0.005),
                (dc + 0.005, dc + 0.085),
                (d1 - 0.24, d1 - 0.16),
            ):
                g.block('南入口 · 门扇铝框', sx0, sx1, yd - 0.045, yd + 0.045, 0.04, 2.68, ALUM_WHITE)
            for sz0, sz1 in ((0.04, 0.18), (2.56, 2.68)):
                g.block('南入口 · 门扇铝框', d0 + 0.24, dc - 0.085, yd - 0.045, yd + 0.045, sz0, sz1, ALUM_WHITE)
                g.block('南入口 · 门扇铝框', dc + 0.085, d1 - 0.24, yd - 0.045, yd + 0.045, sz0, sz1, ALUM_WHITE)
            # Iconic horizontal red safety stripes across both leaves (clearly seen in crop_sw_doors_plaque.jpg)
            g.block('南入口 · 门扇红色防撞条', d0 + 0.24, dc - 0.08, yd - 0.032, yd + 0.032, 1.32, 1.385, DOOR_STRIPE)
            g.block('南入口 · 门扇红色防撞条', dc + 0.08, d1 - 0.24, yd - 0.032, yd + 0.032, 1.32, 1.385, DOOR_STRIPE)
            # Vertical stainless pull handles
            for hx in (dc - 0.15, dc + 0.15):
                g.cyl('南入口 · 不锈钢拉手', (hx, yd - 0.10, 0.92), (hx, yd - 0.10, 1.68), 0.016, STEEL_RAIL, sides=8)
                for hz in (1.02, 1.58):
                    g.cyl('南入口 · 拉手支座', (hx, yd - 0.10, hz), (hx, yd - 0.02, hz), 0.012, STEEL_RAIL, sides=8)

        # Visible Interior Entrance Foyer (4.5 m deep behind doors with tiled floor & clean inner vestibule)
        g.block('南入口 · 门厅内顶板', door_l0 - 0.4, door_r1 + 0.4, y_wall + 0.28, y_wall + 4.6, 3.05, 3.24, INTERIOR_WALL)
        g.block('南入口 · 门厅内侧墙', door_l0 - 0.4, door_l0 - 0.2, y_wall + 0.28, y_wall + 4.6, 0.045, 3.05, INTERIOR_WALL)
        g.block('南入口 · 门厅内侧墙', door_r1 + 0.2, door_r1 + 0.4, y_wall + 0.28, y_wall + 4.6, 0.045, 3.05, INTERIOR_WALL)
        g.block('南入口 · 门厅内背墙', door_l0 - 0.4, door_r1 + 0.4, y_wall + 4.4, y_wall + 4.6, 0.045, 3.05, FOYER_WARM)

        # Flat Steel-Edged Entrance Canopy with Twin Diagonal Tension Tie-Rods
        can_x0, can_x1 = door_l0 - 0.45, door_r1 + 0.45
        can_y0, can_y1 = y_wall - 2.15, y_wall - 0.02
        g.block('南入口 · 悬挑雨棚板', can_x0, can_x1, can_y0, can_y1, 2.95, 3.12, STEEL_TRUSS)
        g.block('南入口 · 雨棚深灰收边', can_x0 - 0.04, can_x1 + 0.04, can_y0 - 0.04, can_y0 + 0.04, 2.93, 3.15, FASCIA_DARK)
        for tx in (can_x0 + 0.95, can_x1 - 0.95):
            # Diagonal steel tie rod up to wall bracket at z = 4.18 m
            g.cyl('南入口 · 雨棚斜拉钢杆', (tx, can_y0 + 0.35, 3.12), (tx, y_wall - 0.04, 4.18), 0.032, FASCIA_DARK, sides=8)
            g.block('南入口 · 斜拉墙锚座', tx - 0.09, tx + 0.09, y_wall - 0.14, y_wall, 4.08, 4.28, FASCIA_DARK)

        # Raised Entrance Platform (z = +0.055 m, cleanly above plinth coping z = +0.02 m -> ZERO Z-fighting!)
        plat_y0, plat_y1 = -HALF_L - 2.65, y_wall + 0.28
        g.block('南入口 · 入口花岗岩平台', door_l0 - 0.70, door_r1 + 0.35, plat_y0, plat_y1, -0.85, 0.055, STONE_CAP)
        # West low concrete edge curb flanking platform
        g.block('南入口 · 平台侧护坎', door_l0 - 0.90, door_l0 - 0.70, plat_y0 - 0.12, plat_y1 - 0.45, -0.85, 0.20, STONE_CAP)
        # Gentle wheelchair ramp descending east along South facade from x = door_r1 + 0.35 to x = xb + 1.60
        rx0, rx1 = door_r1 + 0.35, xb + 1.60
        ry0, ry1 = plat_y0, -HALF_L - 0.36
        ramp_pts = [
            (rx0, ry0, -0.85), (rx1, ry0, -0.85), (rx1, ry1, -0.85), (rx0, ry1, -0.85),
            (rx0, ry0, 0.055), (rx1, ry0, -0.26), (rx1, ry1, -0.26), (rx0, ry1, 0.055),
        ]
        ramp_faces = [(4, 5, 6, 7), (0, 3, 2, 1), (0, 1, 5, 4), (2, 3, 7, 6), (0, 4, 7, 3), (1, 2, 6, 5)]
        g.mesh('南入口 · 无障碍坡道', ramp_pts, ramp_faces, STONE_CAP)
        # Sloped front curb on the wheelchair ramp
        curb_pts = [
            (rx0, ry0 - 0.14, -0.85), (rx1, ry0 - 0.14, -0.85), (rx1, ry0, -0.85), (rx0, ry0, -0.85),
            (rx0, ry0 - 0.14, 0.16),  (rx1, ry0 - 0.14, -0.16), (rx1, ry0, -0.16), (rx0, ry0, 0.16),
        ]
        g.mesh('南入口 · 坡道前护坎', curb_pts, ramp_faces, STONE_CAP)


def build_west_glass_lobby_atrium(g):
    """Photographed Full-Height Glass Curtain-Wall Staircase Atrium (West Bay 11, y in [+29.97, +37.46]).
    Includes visible interior switchback concrete stairs, landings, handrails, and 1F entrance canopy."""
    ya = PIER_YS[11] + 0.42   # +30.39 m
    yb = PIER_YS[12] - 0.42   # +37.04 m
    ym = 0.5 * (ya + yb)
    x_gl = -HALF_W + 0.42     # Recessed neatly between the two white structural piers
    z_top_a = roof_z(ya) - 1.38
    z_top_b = roof_z(yb) - 1.38
    z_curt_top = min(z_top_a, z_top_b) - 0.06  # ~13.38 m

    # Full-height clear architectural curtain wall glazing (reveals white switchback stairs inside!)
    g.block('玻璃楼梯厅 · 通高幕墙玻璃', x_gl - 0.025, x_gl + 0.025, ya + 0.04, yb - 0.04, 0.04, z_curt_top, GLASS_CLEAR)

    # Curtain wall 5-column x 11-row dark aluminum mullion & transom grid (counted in crop_nw_north_lobby.jpg)
    n_cols = 5
    for k in range(n_cols + 1):
        yc = ya + (yb - ya) * k / n_cols
        g.block('玻璃楼梯厅 · 幕墙竖框', x_gl - 0.09, x_gl + 0.07, yc - 0.04, yc + 0.04, 0.04, z_curt_top + 0.04, ALUM_DARK)
    n_rows = 11
    for r in range(n_rows + 1):
        zr = 0.04 + (z_curt_top - 0.04) * r / n_rows
        g.block('玻璃楼梯厅 · 幕墙横框', x_gl - 0.08, x_gl + 0.06, ya, yb, zr - 0.035, zr + 0.035, ALUM_DARK)

    # Sloped triangular transom glass above curtain wall top up to curved roof beam
    _trapezoid_prism_x(g, '玻璃楼梯厅 · 顶斜幕墙玻', x_gl - 0.025, x_gl + 0.025,
                       ya + 0.04, yb - 0.04, z_curt_top + 0.04, z_curt_top + 0.04, z_top_a - 0.06, z_top_b - 0.06,
                       GLASS_CLEAR)
    _trapezoid_prism_x(g, '玻璃楼梯厅 · 顶斜收边梁', x_gl - 0.10, x_gl + 0.08,
                       ya, yb, z_top_a - 0.14, z_top_b - 0.14, z_top_a, z_top_b, ALUM_DARK)

    # 1F West Lobby Entrance Canopy (thin silver-white canopy extending across lobby + Bay N2)
    g.block('玻璃楼梯厅 · 西门悬挑雨棚', -HALF_W - 2.10, x_gl + 0.05, ya - 0.45, yb + 0.45, 3.05, 3.24, STEEL_TRUSS)
    g.block('玻璃楼梯厅 · 西门雨棚封边', -HALF_W - 2.15, -HALF_W - 2.04, ya - 0.48, yb + 0.48, 3.03, 3.26, FASCIA_DARK)
    # Warm lobby foyer wall visible at 1F behind glass (matches warm amber glow in crop_nw_north_lobby.jpg!)
    g.block('玻璃楼梯厅 · 首层暖色内墙', x_gl + 2.8, x_gl + 3.1, ya + 0.1, yb - 0.1, 0.04, 3.45, FOYER_WARM)
    g.block('玻璃楼梯厅 · 门厅侧墙', x_gl + 0.1, x_gl + 4.8, ya - 0.15, ya + 0.10, 0.04, z_curt_top, INTERIOR_WALL)
    g.block('玻璃楼梯厅 · 门厅侧墙', x_gl + 0.1, x_gl + 4.8, yb - 0.10, yb + 0.15, 0.04, z_curt_top, INTERIOR_WALL)
    g.block('玻璃楼梯厅 · 楼梯间背墙', x_gl + 4.6, x_gl + 4.9, ya - 0.15, yb + 0.15, 0.04, z_curt_top, INTERIOR_WALL)

    # Exposed White Concrete Switchback Staircase Inside the Glass Atrium (clearly visible in crop_nw_north_lobby.jpg!)
    # 3 floor levels: F1=0.04, F2=4.20, F3=8.35, F4=12.20
    levels = (0.04, 4.20, 8.35, 12.20)
    for lv_i in range(len(levels) - 1):
        z_lo, z_hi = levels[lv_i], levels[lv_i + 1]
        z_mid = 0.5 * (z_lo + z_hi)
        # Main floor landing on North half of atrium
        if lv_i > 0:
            g.block('玻璃楼梯厅 · 楼层平台板', x_gl + 0.35, x_gl + 4.6, ya + 0.25, yb - 0.25, z_lo - 0.18, z_lo, WHITE_CONC)
        # Intermediate half-landing on South side near glass
        g.block('玻璃楼梯厅 · 中间休息平台', x_gl + 0.35, x_gl + 2.35, ya + 0.25, ym - 0.25, z_mid - 0.16, z_mid, WHITE_CONC)
        # Diagonal lower flight rising South -> North along inner side
        g.beam('玻璃楼梯厅 · 折返楼梯斜跑',
               (x_gl + 1.35, ym + 0.10, z_lo), (x_gl + 1.35, ya + 1.65, z_mid), 1.55, 0.22, WHITE_CONC)
        # Diagonal upper flight rising North -> South closer to glass curtain wall
        g.beam('玻璃楼梯厅 · 折返楼梯斜跑',
               (x_gl + 1.15, ya + 1.85, z_mid), (x_gl + 1.15, yb - 0.55, z_hi), 1.45, 0.22, WHITE_CONC)
        # Crisp tubular steel handrails along landings & stairs
        g.cyl('玻璃楼梯厅 · 楼梯栏杆扶手',
              (x_gl + 0.45, ya + 1.85, z_mid + 0.95), (x_gl + 0.45, yb - 0.55, z_hi + 0.95), 0.025, STEEL_RAIL, sides=8)
        g.cyl('玻璃楼梯厅 · 平台栏杆',
              (x_gl + 0.45, ya + 0.35, z_mid + 0.95), (x_gl + 0.45, ym - 0.30, z_mid + 0.95), 0.025, STEEL_RAIL, sides=8)

    # Interior slender white structural columns framing stair core
    for sy in (ya + 1.2, yb - 1.2):
        g.block('玻璃楼梯厅 · 内柱', x_gl + 2.35, x_gl + 2.75, sy - 0.20, sy + 0.20, 0.04, z_curt_top, WHITE_CONC)

    # East-side counterpart of Bay 11 (symmetrically inferred main-hall bay; East has no verified glass tower)
    xe_wall = HALF_W - 0.44
    g.block('主场立面 · 东立面推定墨绿瓷砖基座', xe_wall - 0.22, xe_wall + 0.05, ya, yb, 0.02, 3.72, TEAL_TILE)
    g.block('主场立面 · 东立面推定首层压顶梁', xe_wall - 0.18, xe_wall + 0.14, ya, yb, 3.72, 4.02, WHITE_CONC)
    _floating_white_panel_we(g, '主场立面 · 东立面推定', xe_wall, 1.0, ya, yb, 4.06, 10.25, with_slits=True)
    g.block('主场立面 · 东立面推定高窗下梁', xe_wall - 0.22, xe_wall + 0.14, ya, yb, 10.29, 10.75, WHITE_CONC)
    _louver_window_we(g, '绿百叶高窗 · 东立面推定', xe_wall + 0.04, 1.0, ya, yb, 10.75, 12.60, n_panes=3, n_blades=8)
    g.block('主场立面 · 东立面推定高窗横梁', xe_wall - 0.20, xe_wall + 0.14, ya, yb, 12.60, 12.94, WHITE_CONC)
    _louver_window_we(g, '绿百叶高窗 · 东立面推定上条', xe_wall + 0.02, 1.0, ya, yb, 12.94,
                      lambda y: roof_z(y) - 1.38, n_panes=3, n_blades=3, sloped_top=True)


def build_north_three_story_annex(g):
    """Photographed North 3-Story Glazed Wing: West Bays 12 & 13 + ALL 5 North Facade Bays,
    with teal spandrel bands, luminous pale-mint frosted 2F glazing, 3F panoramic glazing with
    safety railings, angled open awning sashes on North facade, and rising sloped louver gables."""
    # === A. WEST BAYS 12 & 13 (Photographed directly in crop_nw_north_lobby.jpg) ===
    # Also symmetrically applied to East Bays 12 & 13 (documented as inferred in gymnasium.md).
    for sign_x, side_lbl in ((-1.0, '西侧'), (1.0, '东侧推定')):
        x_wall = sign_x * (HALF_W - 0.42)
        for bay_idx in (12, 13):
            ya = PIER_YS[bay_idx] + 0.42
            yb = PIER_YS[bay_idx + 1] - 0.42
            ym = 0.5 * (ya + yb)
            # 1F Teal ceramic tile base with wide high horizontal white-framed ribbon window (verified in photo)
            xb0 = min(x_wall - sign_x * 0.22, x_wall + sign_x * 0.06)
            xb1 = max(x_wall - sign_x * 0.22, x_wall + sign_x * 0.06)
            g.block(f'北翼三层 · {side_lbl}首层墨绿墙', xb0, xb1, ya, yb, 0.02, 3.62, TEAL_TILE)
            _basement_vent_we(g, f'北翼三层 · {side_lbl}首层高窗', x_wall + sign_x * 0.06, sign_x, ym,
                              z0=2.82, w=(yb - ya) - 0.90, h=0.44)

            # 2F Teal ceramic spandrel band + crisp white concrete stringcourses (z = 3.62 .. 4.46 m)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 3.62, 3.78, WHITE_CONC)
            g.block(f'北翼三层 · {side_lbl}墨绿窗裙', xb0, xb1, ya, yb, 3.78, 4.34, TEAL_TILE)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 4.34, 4.48, WHITE_CONC)

            # 2F Iconic Luminous Pale-Mint Frosted Multi-Pane Window Wall (z = 4.48 .. 8.05 m)
            xg0 = min(x_wall - sign_x * 0.16, x_wall - sign_x * 0.08)
            xg1 = max(x_wall - sign_x * 0.16, x_wall - sign_x * 0.08)
            g.block(f'北翼三层 · {side_lbl}二层浅绿磨砂玻', xg0, xg1, ya + 0.04, yb - 0.04, 4.48, 8.05, MINT_FROST)
            # Crisp 6-column x 3-row white aluminum mullion grid on 2F glazing
            xf0 = min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.03)
            xf1 = max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.03)
            for k in range(7):
                yk = ya + (yb - ya) * k / 6.0
                g.block(f'北翼三层 · {side_lbl}二层窗白框', xf0, xf1, yk - 0.032, yk + 0.032, 4.48, 8.05, ALUM_WHITE)
            for zh in (4.52, 6.25, 7.18, 8.01):
                g.block(f'北翼三层 · {side_lbl}二层窗白框', xf0, xf1, ya, yb, zh - 0.035, zh + 0.035, ALUM_WHITE)

            # 3F Teal spandrel band (z = 8.05 .. 8.92 m)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 8.05, 8.20, WHITE_CONC)
            g.block(f'北翼三层 · {side_lbl}墨绿窗裙', xb0, xb1, ya, yb, 8.20, 8.78, TEAL_TILE)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 8.78, 8.92, WHITE_CONC)

            # 3F Clear Panoramic Window Strip with Interior Safety Guardrail (z = 8.92 .. 11.70 m)
            g.block(f'北翼三层 · {side_lbl}三层通透窗玻', xg0, xg1, ya + 0.04, yb - 0.04, 8.92, 11.70, GLASS_CURTAIN)
            for k in range(7):
                yk = ya + (yb - ya) * k / 6.0
                g.block(f'北翼三层 · {side_lbl}三层窗白框', xf0, xf1, yk - 0.032, yk + 0.032, 8.92, 11.70, ALUM_WHITE)
            for zh in (8.96, 10.65, 11.66):
                g.block(f'北翼三层 · {side_lbl}三层窗白框', xf0, xf1, ya, yb, zh - 0.035, zh + 0.035, ALUM_WHITE)
            # Visible interior white horizontal guardrail & subtle light wall depth behind 3F glass
            g.cyl(f'北翼三层 · {side_lbl}三层内护栏',
                  (x_wall - sign_x * 0.26, ya + 0.12, 9.85), (x_wall - sign_x * 0.26, yb - 0.12, 9.85),
                  0.025, ALUM_WHITE, sides=8)
            g.block(f'北翼三层 · {side_lbl}内衬地板',
                    min(x_wall - sign_x * 2.5, x_wall - sign_x * 0.22),
                    max(x_wall - sign_x * 2.5, x_wall - sign_x * 0.22),
                    ya, yb, 8.65, 8.88, INTERIOR_WALL)

            # 4F Teal spandrel band above 3F (z = 11.70 .. 12.56 m)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 11.70, 11.84, WHITE_CONC)
            g.block(f'北翼三层 · {side_lbl}墨绿窗裙', xb0, xb1, ya, yb, 11.84, 12.42, TEAL_TILE)
            g.block(f'北翼三层 · {side_lbl}白色腰线', min(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12),
                    max(x_wall - sign_x * 0.14, x_wall + sign_x * 0.12), ya, yb, 12.42, 12.56, WHITE_CONC)

            # 4F Clerestory Green Louver Band + Dramatic Sloped Triangular Clerestory under Rising Wave Roof!
            if bay_idx == 13:
                # Northernmost bay (tallest): 2.15 m main louver band + tall triangular sloped louver above!
                _louver_window_we(g, f'绿百叶高窗 · 北翼{side_lbl}', x_wall + sign_x * 0.04, sign_x,
                                  ya, yb, 12.56, 14.72, n_panes=4, n_blades=9)
                g.block(f'北翼三层 · {side_lbl}高窗横梁',
                        min(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                        max(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                        ya, yb, 14.72, 15.10, WHITE_CONC)
                _louver_window_we(g, f'绿百叶高窗 · 北翼{side_lbl}斜三角', x_wall + sign_x * 0.02, sign_x,
                                  ya, yb, 15.10, lambda y: roof_z(y) - 1.38,
                                  n_panes=4, n_blades=7, sloped_top=True)
            else:
                # Bay 12 (adjacent to Glass Lobby): 1.05 m horizontal louver band + smaller sloped triangle above!
                _louver_window_we(g, f'绿百叶高窗 · 北翼{side_lbl}', x_wall + sign_x * 0.04, sign_x,
                                  ya, yb, 12.56, 13.62, n_panes=4, n_blades=5)
                g.block(f'北翼三层 · {side_lbl}高窗横梁',
                        min(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                        max(x_wall - sign_x * 0.20, x_wall + sign_x * 0.14),
                        ya, yb, 13.62, 13.96, WHITE_CONC)
                _louver_window_we(g, f'绿百叶高窗 · 北翼{side_lbl}斜三角', x_wall + sign_x * 0.02, sign_x,
                                  ya, yb, 13.96, lambda y: roof_z(y) - 1.38,
                                  n_panes=4, n_blades=5, sloped_top=True)

            # Extension of thin West ground-floor canopy along Bay 12 connecting to Glass Lobby
            if sign_x < 0 and bay_idx == 12:
                g.block('北翼三层 · 首层连廊雨棚', -HALF_W - 1.70, x_wall + 0.02, ya - 0.45, yb - 0.80, 3.05, 3.22, STEEL_TRUSS)

    # === B. NORTH FACADE (ALL 5 BAYS PHOTOGRAPHED IN crop_nw_north_lobby.jpg!) ===
    y_wall = HALF_L - 0.42
    z_truss_bot = roof_z(HALF_L) - 1.38  # ~17.90 m
    for bay_idx in range(N_BAYS_EW):
        xa = PIER_XS[bay_idx] + 0.42
        xb = PIER_XS[bay_idx + 1] - 0.42

        # 1F Glazed/Teal Base (z = 0.02 .. 3.62 m)
        g.block('北翼三层 · 北立面首层墨绿墙', xa, xb, y_wall - 0.22, y_wall + 0.06, 0.02, 1.45, TEAL_TILE)
        g.block('北翼三层 · 北立面首层窗玻', xa + 0.05, xb - 0.05, y_wall - 0.16, y_wall - 0.08, 1.45, 3.62, GLASS_CURTAIN)
        for k in range(5):
            xk = xa + (xb - xa) * k / 4.0
            g.block('北翼三层 · 北立面窗白框', xk - 0.035, xk + 0.035, y_wall - 0.14, y_wall + 0.03, 1.45, 3.62, ALUM_WHITE)

        # 2F & 3F Teal Spandrel Bands + Multi-Pane Windows with Open Awning Sashes (clearly seen on left of photo!)
        for f_idx, (z_sp0, z_sp1, z_w0, z_w1) in enumerate((
            (3.62, 4.48, 4.48, 8.05),
            (8.05, 8.92, 8.92, 11.70),
        )):
            g.block('北翼三层 · 北立面白色腰线', xa, xb, y_wall - 0.14, y_wall + 0.12, z_sp0, z_sp0 + 0.15, WHITE_CONC)
            g.block('北翼三层 · 北立面墨绿窗裙', xa, xb, y_wall - 0.22, y_wall + 0.06, z_sp0 + 0.15, z_sp1 - 0.14, TEAL_TILE)
            g.block('北翼三层 · 北立面白色腰线', xa, xb, y_wall - 0.14, y_wall + 0.12, z_sp1 - 0.14, z_sp1, WHITE_CONC)
            # Window glazing
            g.block('北翼三层 · 北立面窗玻', xa + 0.05, xb - 0.05, y_wall - 0.16, y_wall - 0.08, z_w0, z_w1, GLASS_CURTAIN)
            n_sub = 4
            for k in range(n_sub + 1):
                xk = xa + (xb - xa) * k / n_sub
                g.block('北翼三层 · 北立面窗白框', xk - 0.035, xk + 0.035, y_wall - 0.14, y_wall + 0.03, z_w0, z_w1, ALUM_WHITE)
            for zh in (z_w0 + 0.04, z_w0 + (z_w1 - z_w0) * 0.36, z_w0 + (z_w1 - z_w0) * 0.72, z_w1 - 0.04):
                g.block('北翼三层 · 北立面窗白框', xa, xb, y_wall - 0.14, y_wall + 0.03, zh - 0.032, zh + 0.032, ALUM_WHITE)
            # Signature outward-tilted bottom awning sashes on 2F (hollow slim white frame + tilted glass pane!)
            if f_idx == 0:
                za_top = z_w0 + (z_w1 - z_w0) * 0.36
                za_bot = z_w0 + 0.08
                for k in range(n_sub):
                    sx0 = xa + (xb - xa) * k / n_sub + 0.08
                    sx1 = xa + (xb - xa) * (k + 1) / n_sub - 0.08
                    y_hinge = y_wall + 0.03
                    y_tip = y_wall + 0.44
                    # Tilted reflective glass pane inside awning frame
                    g_pts = [
                        (sx0 + 0.05, y_hinge, za_top - 0.05), (sx1 - 0.05, y_hinge, za_top - 0.05),
                        (sx1 - 0.05, y_tip, za_bot + 0.05), (sx0 + 0.05, y_tip, za_bot + 0.05),
                        (sx0 + 0.05, y_hinge - 0.02, za_top - 0.05), (sx1 - 0.05, y_hinge - 0.02, za_top - 0.05),
                        (sx1 - 0.05, y_tip - 0.02, za_bot + 0.05), (sx0 + 0.05, y_tip - 0.02, za_bot + 0.05),
                    ]
                    g_faces = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)]
                    g.mesh('北翼三层 · 外推气窗玻', g_pts, g_faces, GLASS_CLEAR)
                    # 4 slim white aluminum perimeter bars around tilted awning pane
                    g.beam('北翼三层 · 外推气窗扇', (sx0, y_hinge, za_top), (sx1, y_hinge, za_top), 0.055, 0.055, ALUM_WHITE)
                    g.beam('北翼三层 · 外推气窗扇', (sx0, y_tip, za_bot), (sx1, y_tip, za_bot), 0.055, 0.055, ALUM_WHITE)
                    g.beam('北翼三层 · 外推气窗扇', (sx0, y_hinge, za_top), (sx0, y_tip, za_bot), 0.055, 0.055, ALUM_WHITE)
                    g.beam('北翼三层 · 外推气窗扇', (sx1, y_hinge, za_top), (sx1, y_tip, za_bot), 0.055, 0.055, ALUM_WHITE)

        # 4F Teal spandrel band + tall double-tier green louvers beneath soaring North roof truss!
        g.block('北翼三层 · 北立面白色腰线', xa, xb, y_wall - 0.14, y_wall + 0.12, 11.70, 11.84, WHITE_CONC)
        g.block('北翼三层 · 北立面墨绿窗裙', xa, xb, y_wall - 0.22, y_wall + 0.06, 11.84, 12.42, TEAL_TILE)
        g.block('北翼三层 · 北立面白色腰线', xa, xb, y_wall - 0.14, y_wall + 0.12, 12.42, 12.56, WHITE_CONC)
        _louver_window_ns(g, '绿百叶高窗 · 北立面下段', y_wall + 0.04, 1.0, xa, xb, 12.56, 15.10, n_panes=4, n_blades=10)
        g.block('北翼三层 · 北立面高窗横梁', xa, xb, y_wall - 0.20, y_wall + 0.14, 15.10, 15.46, WHITE_CONC)
        _louver_window_ns(g, '绿百叶高窗 · 北立面上段', y_wall + 0.02, 1.0, xa, xb, 15.46, z_truss_bot - 0.04, n_panes=4, n_blades=8)


def build_wave_roof_and_steel_trusses(g):
    """Signature S-wave large-span standing-seam metal roof, 4-sided cantilevered translucent
    polycarbonate skylight eaves, open Warren steel trusses, and V-outrigger struts."""
    y_eave_s = -HALF_L - EAVE_NS   # -56.19 m
    y_eave_n = HALF_L + EAVE_NS    # +56.19 m
    x_eave_w = -HALF_W - EAVE_EW   # -28.10 m
    x_eave_e = HALF_W + EAVE_EW    # +28.10 m

    # Dense longitudinal stations along the S-wave curve for silky smoothness
    n_y_main = 56
    y_main = [-HALF_L + i * (2.0 * HALF_L / n_y_main) for i in range(n_y_main + 1)]
    y_all = [y_eave_s, -HALF_L - 1.85] + y_main + [HALF_L + 1.85, y_eave_n]
    x_main = [-HALF_W, -16.4, -8.2, 0.0, 8.2, 16.4, HALF_W]

    # 1. Main Standing-Seam Metal Roof Deck over building interior (solid watertight manifold)
    _closed_ribbon_solid(
        g, '钢桁架屋盖 · 波浪金属屋面',
        x_main, y_main,
        lambda x, y: roof_z(y) - 0.32,
        lambda x, y: roof_z(y),
        ROOF_METAL,
    )
    # Curved longitudinal standing-seam ribs following the S-wave roof surface cleanly (11 lines across width)
    for k in range(11):
        xr = -HALF_W + 0.40 + k * ((2.0 * HALF_W - 0.80) / 10.0)
        _closed_ribbon_solid(
            g, '钢桁架屋盖 · 金属屋面立边肋',
            [xr - 0.045, xr + 0.045], y_main,
            lambda x, y: roof_z(y) + 0.005,
            lambda x, y: roof_z(y) + 0.11,
            STEEL_TRUSS,
        )

    # 2. Four-Sided Cantilevered Translucent Polycarbonate Skylight Eaves (watertight closed shells)
    # Clean 15 mm expansion gaps at roof/eave joints so adjacent shells share zero coincident faces.
    x_eave_ns = [-HALF_W + 0.015, -16.4, -8.2, 0.0, 8.2, 16.4, HALF_W - 0.015]
    # West translucent eave: x in [x_eave_w, -HALF_W - 0.015], y in [y_eave_s + 0.04, y_eave_n - 0.04]
    y_eave_we = [y_eave_s + 0.04, -HALF_L - 1.85] + y_main + [HALF_L + 1.85, y_eave_n - 0.04]
    _closed_ribbon_solid(
        g, '透光挑檐 · 西侧半透明阳光板',
        [x_eave_w + 0.04, -HALF_W - 1.75, -HALF_W - 0.015], y_eave_we,
        lambda x, y: roof_z(y) - 0.14,
        lambda x, y: roof_z(y) - 0.03,
        POLY_EAVE,
    )
    # East translucent eave: x in [+HALF_W + 0.015, x_eave_e - 0.04]
    _closed_ribbon_solid(
        g, '透光挑檐 · 东侧半透明阳光板',
        [HALF_W + 0.015, HALF_W + 1.75, x_eave_e - 0.04], y_eave_we,
        lambda x, y: roof_z(y) - 0.14,
        lambda x, y: roof_z(y) - 0.03,
        POLY_EAVE,
    )
    # South translucent eave: x in [-HALF_W + 0.015, +HALF_W - 0.015], y in [y_eave_s + 0.04, -HALF_L - 0.015]
    _closed_ribbon_solid(
        g, '透光挑檐 · 南侧半透明阳光板',
        x_eave_ns, [y_eave_s + 0.04, -HALF_L - 1.85, -HALF_L - 0.015],
        lambda x, y: roof_z(y) - 0.14,
        lambda x, y: roof_z(y) - 0.03,
        POLY_EAVE,
    )
    # North translucent eave: x in [-HALF_W + 0.015, +HALF_W - 0.015], y in [+HALF_L + 0.015, y_eave_n - 0.04]
    _closed_ribbon_solid(
        g, '透光挑檐 · 北侧半透明阳光板',
        x_eave_ns, [HALF_L + 0.015, HALF_L + 1.85, y_eave_n - 0.04],
        lambda x, y: roof_z(y) - 0.14,
        lambda x, y: roof_z(y) - 0.03,
        POLY_EAVE,
    )

    # 3. Bold Curved Perimeter Dark-Grey Aluminum Fascia Beam wrapping all 4 outer eaves edges (mitered clean!)
    for sign_x, lbl in ((-1.0, '西檐'), (1.0, '东檐')):
        xf = x_eave_w if sign_x < 0 else x_eave_e
        x_pair = [xf - 0.16, xf + 0.04] if sign_x < 0 else [xf - 0.04, xf + 0.16]
        _closed_ribbon_solid(
            g, f'钢桁架屋盖 · {lbl}暗灰封边',
            x_pair, y_eave_we,
            lambda x, y: roof_z(y) - 0.38,
            lambda x, y: roof_z(y) + 0.05,
            FASCIA_DARK,
        )
    for sign_y, lbl, yf in ((-1.0, '南檐', y_eave_s), (1.0, '北檐', y_eave_n)):
        y_pair = [yf - 0.16, yf + 0.04] if sign_y < 0 else [yf - 0.04, yf + 0.16]
        _closed_ribbon_solid(
            g, f'钢桁架屋盖 · {lbl}暗灰封边',
            [x_eave_w - 0.16, 0.0, x_eave_e + 0.16], y_pair,
            lambda x, y: roof_z(y) - 0.38,
            lambda x, y: roof_z(y) + 0.05,
            FASCIA_DARK,
        )

    # 4. Longitudinal Curved Steel Purlins under West & East Translucent Eaves (3 parallel lines each side)
    for sign_x in (-1.0, 1.0):
        for dx_off in (0.95, 2.15, 3.25):
            xp = sign_x * (HALF_W + dx_off)
            for j in range(len(y_all) - 1):
                y0, y1 = y_all[j], y_all[j + 1]
                g.beam('透光挑檐 · 纵向钢檩条',
                       (xp, y0, roof_z(y0) - 0.22), (xp, y1, roof_z(y1) - 0.22),
                       0.09, 0.12, STEEL_TRUSS)

    # Transverse Steel Purlins under South & North Translucent Eaves (3 parallel lines each end)
    for sign_y, y_base in ((-1.0, -HALF_L), (1.0, HALF_L)):
        for dy_off in (1.05, 2.30, 3.55):
            yp = y_base + sign_y * dy_off
            zp = roof_z(yp) - 0.22
            g.beam('透光挑檐 · 端向钢檩条', (x_eave_w + 0.08, yp, zp), (x_eave_e - 0.08, yp, zp),
                   0.11, 0.14, STEEL_TRUSS)

    # 5. Exposed Cantilevered Steel Rafters & Diagonal Outrigger V-Struts at EVERY West/East Pier (15 pairs!)
    for i, yp in enumerate(PIER_YS):
        zr = roof_z(yp)
        z_pier = zr - 1.32
        for sign_x in (-1.0, 1.0):
            x_in = sign_x * (HALF_W - 0.25)
            x_out = sign_x * (HALF_W + EAVE_EW - 0.12)
            # Top cantilever rafter beam supporting polycarbonate sheet
            g.beam('钢桁架屋盖 · 挑檐钢挑梁',
                   (x_in, yp, zr - 0.22), (x_out, yp, zr - 0.22), 0.12, 0.16, STEEL_TRUSS)
            # Signature angled diagonal steel outrigger strut from pier cap up to outer eave tip!
            g.beam('钢桁架屋盖 · 挑檐钢斜撑',
                   (x_in, yp, z_pier), (x_out - sign_x * 0.20, yp, zr - 0.26), 0.10, 0.10, STEEL_TRUSS)
            # Secondary short vertical/diagonal web strut midway out along cantilever
            x_mid = sign_x * (HALF_W + 1.45)
            z_mid_strut = z_pier + (zr - 0.26 - z_pier) * 0.48
            g.beam('钢桁架屋盖 · 挑檐副撑杆',
                   (x_mid, yp, z_mid_strut), (x_mid, yp, zr - 0.22), 0.07, 0.07, STEEL_TRUSS)
            # Mid-bay intermediate cantilever sub-rafter (between piers, visible in debug_sw_piers.jpg)
            if i < N_BAYS_NS:
                ym = 0.5 * (yp + PIER_YS[i + 1])
                zrm = roof_z(ym)
                g.beam('透光挑檐 · 跨中钢次梁',
                       (x_in, ym, zrm - 0.20), (x_out, ym, zrm - 0.20), 0.075, 0.10, STEEL_TRUSS)

    # 6. Signature Open Warren Steel Lattice Trusses spanning South & North Facades (visible in crop_sw_south_facade.jpg!)
    for sign_y, y_wall, y_tip in ((-1.0, -HALF_L, y_eave_s + 0.12), (1.0, HALF_L, y_eave_n - 0.12)):
        z_top = roof_z(y_wall) - 0.26
        z_bot = roof_z(y_wall) - 1.34
        z_tip = roof_z(y_tip) - 0.24
        y_tr = y_wall + sign_y * 0.10
        # Top & bottom horizontal truss chords across full 49.3 m width + cantilevers
        g.beam('钢桁架屋盖 · 端面桁架上弦', (x_eave_w + 0.12, y_tr, z_top), (x_eave_e - 0.12, y_tr, z_top), 0.14, 0.16, STEEL_TRUSS)
        g.beam('钢桁架屋盖 · 端面桁架下弦', (-HALF_W - 0.35, y_tr, z_bot), (HALF_W + 0.35, y_tr, z_bot), 0.14, 0.16, STEEL_TRUSS)
        # Diagonal Warren web members & vertical posts across all 5 bays (4 sub-panels per bay = 20 panels!)
        for bay_idx in range(N_BAYS_EW):
            xa, xb = PIER_XS[bay_idx], PIER_XS[bay_idx + 1]
            n_sub = 4
            for k in range(n_sub):
                x0 = xa + (xb - xa) * k / n_sub
                x1 = xa + (xb - xa) * (k + 1) / n_sub
                # Vertical post
                g.beam('钢桁架屋盖 · 桁架竖腹杆', (x0, y_tr, z_bot), (x0, y_tr, z_top), 0.08, 0.08, STEEL_TRUSS)
                # Alternating Warren diagonal
                if k % 2 == 0:
                    g.beam('钢桁架屋盖 · 桁架斜腹杆', (x0, y_tr, z_bot), (x1, y_tr, z_top), 0.08, 0.08, STEEL_TRUSS)
                else:
                    g.beam('钢桁架屋盖 · 桁架斜腹杆', (x0, y_tr, z_top), (x1, y_tr, z_bot), 0.08, 0.08, STEEL_TRUSS)
        # North & South cantilevered rafter outriggers at all 6 main columns + mid-bay sub-rafters
        for idx_x, xp in enumerate(PIER_XS):
            g.beam('钢桁架屋盖 · 端面悬挑钢梁', (xp, y_wall - sign_y * 0.25, z_top), (xp, y_tip, z_tip), 0.12, 0.16, STEEL_TRUSS)
            g.beam('钢桁架屋盖 · 端面悬挑斜撑', (xp, y_wall, z_bot), (xp, y_tip - sign_y * 0.25, z_tip - 0.04), 0.10, 0.10, STEEL_TRUSS)
            if idx_x < N_BAYS_EW:
                xm = 0.5 * (xp + PIER_XS[idx_x + 1])
                g.beam('透光挑檐 · 端面跨中次梁', (xm, y_wall, z_top), (xm, y_tip, z_tip), 0.08, 0.10, STEEL_TRUSS)

    # 7. Longitudinal Top Steel Chord along West & East Wall Lines (ties all 15 piers into the truss)
    for sign_x in (-1.0, 1.0):
        xt = sign_x * (HALF_W - 0.12)
        for i in range(N_BAYS_NS):
            y0, y1 = PIER_YS[i], PIER_YS[i + 1]
            z0_b, z1_b = roof_z(y0) - 1.34, roof_z(y1) - 1.34
            z0_t, z1_t = roof_z(y0) - 0.28, roof_z(y1) - 0.28
            g.beam('钢桁架屋盖 · 侧檐桁架下弦', (xt, y0, z0_b), (xt, y1, z1_b), 0.13, 0.14, STEEL_TRUSS)
            g.beam('钢桁架屋盖 · 侧檐桁架上弦', (xt, y0, z0_t), (xt, y1, z1_t), 0.13, 0.14, STEEL_TRUSS)
            ym = 0.5 * (y0 + y1)
            zm_t = roof_z(ym) - 0.28
            g.beam('钢桁架屋盖 · 侧檐桁架斜杆', (xt, y0, z0_b), (xt, ym, zm_t), 0.075, 0.075, STEEL_TRUSS)
            g.beam('钢桁架屋盖 · 侧檐桁架斜杆', (xt, ym, zm_t), (xt, y1, z1_b), 0.075, 0.075, STEEL_TRUSS)


def build(m):
    """Build Tianjiabing Comprehensive Training Gymnasium into MeshCollector m."""
    m.site('center-tianjiabing', '田家炳体育馆（综合训练馆）', ANCHOR, pad=PAD_ID)
    g = Local(m)
    build_foundation_and_piers(g)
    build_main_hall_west_and_east(g)
    build_south_facade_and_entrance(g)
    build_west_glass_lobby_atrium(g)
    build_north_three_story_annex(g)
    build_wave_roof_and_steel_trusses(g)
