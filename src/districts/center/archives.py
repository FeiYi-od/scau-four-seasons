# SPDX-License-Identifier: MIT
"""SCAU Archives Building / Library Rear Block (华南农业大学档案馆 / 档案楼 / 49号楼, OSM way 614119183).

Pure-Python MeshCollector model (no bpy dependency).
Replaces the erroneous 5-story generic box in R74.4/R78 ('图书馆 · 后座 ｜ 614119183' + '检修层 ｜ 614119183')
with the true 3-story 2006 Archives Building verified by official gross area (Table 3-8 #111: 3,051 m2
over 937 m2 footprint -> ~3.26 floors), two UHD Wikimedia Commons photographs (West entrance + NW wing),
and zoom-19 overhead satellite imagery (rectangular atrium skylight & east rooftop pergola).

Local coordinate system anchored at footprint centroid (-465.45, 95.30),
rotated +0.202807 rad (+11.62 deg CCW from East):
  +X = ENE (East, main body [-17.52, +18.33], east central bay to +21.53)
  +Y = NNW (North, corner towers [-13.13, +13.35], recessed mid walls [-11.52, +11.21])
  +Z = Elevation above 1F finished floor level (world PAD_Z = 11.26 m; west plaza at local -0.30 m).

See archives.md for Wikimedia Commons citations, photogrammetric calibration,
and explicit boundary between photo-verified West/SW/NW/roof features and
vocabulary-inferred South/North/East bay details.
"""
from math import cos, sin

ANCHOR = (-465.45, 95.30)
ANGLE = 0.202807
PAD_ID = '614119183'
PAD_Z = 11.26

# Exact OSM way/614119183 footprint bounds in local rotated coordinates
X_WEST = -17.52
X_EAST = 18.33
X_EAST_BAY = 21.53

Y_SOUTH_TOWER = -13.13
Y_SOUTH_MID = -11.52
Y_NORTH_TOWER = 13.35
Y_NORTH_MID = 11.21

# Corner tower X boundaries matching blocks.json vertices v05..v19
SW_X1 = -11.53
SE_X0 = 11.96
NW_X1 = -10.35
NE_X0 = 11.16

# Corner open loggia inner cuts (matching SW corner photo + NW corner photo)
LOGGIA_W_X = -14.70   # West corner loggias recess east from -17.52 to -14.70 (2.82 m)
LOGGIA_E_X = 15.50    # East corner loggias recess west from +18.33 to +15.50 (2.83 m)
LOGGIA_S_Y = -10.55   # South corner loggias open from -13.13 to -10.55 (2.58 m)
LOGGIA_N_Y = 10.75    # North corner loggias open from +10.75 to +13.35 (2.60 m)
PIER_W = 0.94         # Corner brick pier square dimension (0.94 m x 0.94 m)

# West Giant Asymmetric White Portal Frame & Main Entrance (matching OSM v01..v04 & photo)
Y_PORTAL_S = -4.09
Y_PORTAL_N = 4.40
X_PORTAL_FRONT = -21.25
X_PORTAL_BACK = -20.65
X_BALCONY_FRONT = -22.76   # Exact OSM v02/v03 west extreme (1.51 m cantilever)
Y_BALCONY_S = -2.85        # Stops 1.24 m short of portal south edge
Y_BALCONY_N = 5.25         # Cantilevers +0.85 m past portal north edge (signature asymmetry!)
X_ATRIUM_GLASS = -18.10    # Recessed 2-story entrance glass curtain wall
Y_DOOR_S = -1.35
Y_DOOR_N = 1.85            # 3.20 m clear entrance opening (5 glass columns x 0.64 m)

# West SW & NW 3-story recessed dark glass bays
Y_SW_GLASS_S = -7.25
Y_SW_GLASS_N = -4.09
Y_NW_GLASS_S = 4.40
Y_NW_GLASS_N = 7.56
X_GLASS_RECESS = -17.04    # 0.48 m deep shadow-casting brick reveal

# East central bay (OSM v11..v14)
Y_EAST_BAY_S = -4.66
Y_EAST_BAY_N = 3.88

# Calibrated vertical elevations relative to 1F FFL (z = 0.00 -> world 11.26 m)
Z_FOUND = -2.20        # Foundation skirt extends to world 9.06 m (buries NE slope 9.56 m)
Z_PLAZA = -0.30        # West forecourt paved plaza (world 10.96 m)
Z_PLINTH = 0.36        # Dark charcoal granite plinth top
Z_F1 = 0.00
Z_F2 = 3.90
Z_F3 = 7.75
Z_ROOF = 11.60
Z_PARAPET = 13.90      # Main red-brick parapet wall top
Z_ROOF_RAIL = 14.62    # Perimeter rooftop 2-rail stainless safety guardrail top
Z_PORTAL_TOP = 12.50   # Giant white portal screen wall top
Z_PORTAL_RAIL = 13.06  # Rooftop stainless rail on white portal

# Rooftop rectangular atrium skylight (satellite-verified z19)
SKY_X0, SKY_X1 = -15.80, -3.50
SKY_Y0, SKY_Y1 = -4.70, 4.30

# White portal panel courses (physical 25 mm recessed dark joint grooves between panels;
# top seam at 10.90 runs right through the middle of the rectangular cutout slot, matching photo!)
PORTAL_COURSES = [
    (-0.30, 1.44),
    (1.465, 3.52),
    (3.545, 5.48),
    (5.505, 7.38),
    (7.405, 9.25),
    (9.275, 10.88),
    (10.905, 12.50),
]

# Material hex swatches (mapped to procedural Cycles materials in materials.py)
C_BRICK = '#a44c31'       # Rich Lingnan terracotta orange-red horizontal strip brick
C_BRICK_DARK = '#833923'  # Deeper terracotta shadow / recessed reveal brick
C_WHITE_PANEL = '#ebeae4' # Matte warm white composite/stone portal cladding
C_SEAM = '#2d3133'        # Recessed panel joint shadow groove
C_MOSAIC = '#e3e4df'      # Small white square mosaic tiles (balcony aprons, spandrels, bands)
C_PLINTH = '#3f4448'      # Dark charcoal-grey granite base plinth
C_STEP = '#9c7154'        # Warm brown-tan polished granite entrance steps
C_MAT = '#7e2f31'         # Deep burgundy-red entrance mat
C_CONCRETE = '#c7c5bc'    # Smooth painted/soffit concrete & balcony underside
C_ROOF = '#8d877e'        # Warm grey waterproof flat roof deck
C_GLASS_DARK = '#2c414a'  # Reflective dark charcoal-blue curtain wall glass
C_GLASS_GREEN = '#33615b' # Library-family blue-green tinted glazing
C_GLASS_DOOR = '#3a4e54'  # Clearer entrance door glazing
C_SKYLIGHT = '#7f9994'    # Translucent pale green-grey atrium skylight glass
C_FRAME_DARK = '#252a2e'  # Charcoal-black aluminum curtain wall mullions
C_FRAME_WHITE = '#e4e5e0' # White painted aluminum interior balcony doors/windows
C_SILVER = '#aeb5b8'      # Brushed silver aluminum transom & institutional plaques
C_STEEL = '#bfc5c8'       # Brushed stainless steel guardrails & door handles
C_RED_STRIPE = '#b62b26'  # Twin red crash stripes on frameless glass doors
C_INTERIOR = '#ddd7ca'    # Warm light plaster interior atrium walls & stairflights
C_FLOOR_INT = '#c9bfae'   # Warm beige interior stone lobby flooring
C_PLAQUE_INK = '#2c3236'  # Dark etched inscription bands on brushed steel plaques
C_CURB = '#8e8a82'        # Low granite lawn edging curb on west forecourt
C_TURF = '#4f6d3c'        # Planter grass bed immediately hugging SW/NW brick walls


class _Builder:
    """Helper converting local building metres to Wushan campus metres."""

    def __init__(self, m):
        self.m = m
        self.c = cos(ANGLE)
        self.s = sin(ANGLE)

    def pt(self, x, y, z):
        wx = ANCHOR[0] + x * self.c - y * self.s
        wy = ANCHOR[1] + x * self.s + y * self.c
        return (wx, wy, z)

    def box(self, group, x0, x1, y0, y1, z0, z1, mat):
        if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
            return
        cx = 0.5 * (x0 + x1)
        cy = 0.5 * (y0 + y1)
        cz = 0.5 * (z0 + z1)
        self.m.box(group, self.pt(cx, cy, cz), (x1 - x0, y1 - y0, z1 - z0), mat, yaw=ANGLE)

    def beam(self, group, a, b, w, d, mat):
        self.m.beam(group, self.pt(*a), self.pt(*b), w, d, mat)

    def cyl(self, group, a, b, r, mat, sides=10):
        self.m.cylinder(group, self.pt(*a), self.pt(*b), r, mat, sides=sides)

    def prism_quad(self, group, p0, p1, p2, p3, dz, mat):
        """Extrude an arbitrary 3D quad upward by dz into a watertight closed hexahedron."""
        b = [self.pt(*p) for p in (p0, p1, p2, p3)]
        t = [self.pt(p[0], p[1], p[2] + dz) for p in (p0, p1, p2, p3)]
        verts = b + t
        faces = [
            (3, 2, 1, 0),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (1, 2, 6, 5),
            (2, 3, 7, 6),
            (3, 0, 4, 7),
        ]
        self.m.mesh(group, verts, faces, mat)

    def railing_5bar(self, group_post, group_bar, a_xy, b_xy, z_base, height=1.02, n_posts=4,
                     skip_start=False, skip_end=False):
        """5-horizontal-rail stainless steel balcony guardrail with vertical stanchions."""
        x0, y0 = a_xy
        x1, y1 = b_xy
        # Top handrail + 4 horizontal mid bars (5 bars total, matching ref_archive_full.jpg)
        for idx, frac in enumerate((0.18, 0.36, 0.54, 0.72, 1.00)):
            z = z_base + height * frac
            r = 0.024 if idx == 4 else 0.013
            self.cyl(group_bar, (x0, y0, z), (x1, y1, z), r, C_STEEL, sides=8)
        # Vertical stanchions
        n = max(2, n_posts)
        for i in range(n):
            if (skip_start and i == 0) or (skip_end and i == n - 1):
                continue
            t = i / (n - 1)
            px = x0 + (x1 - x0) * t
            py = y0 + (y1 - y0) * t
            self.cyl(group_post, (px, py, z_base), (px, py, z_base + height), 0.018, C_STEEL, sides=8)

    def roof_rail_2bar(self, group_post, group_bar, a_xy, b_xy, z_base, height=0.72, spacing=2.6,
                       skip_start=False, skip_end=False):
        """2-rail stainless steel rooftop safety guardrail along parapet coping."""
        x0, y0 = a_xy
        x1, y1 = b_xy
        dist = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5
        if dist < 0.25:
            return
        for frac, r in ((0.52, 0.014), (1.00, 0.020)):
            z = z_base + height * frac
            self.cyl(group_bar, (x0, y0, z), (x1, y1, z), r, C_STEEL, sides=8)
        n = max(2, int(round(dist / spacing)) + 1)
        for i in range(n):
            if (skip_start and i == 0) or (skip_end and i == n - 1):
                continue
            t = i / (n - 1)
            px = x0 + (x1 - x0) * t
            py = y0 + (y1 - y0) * t
            self.cyl(group_post, (px, py, z_base), (px, py, z_base + height), 0.015, C_STEEL, sides=8)

    def brick_bands_xface(self, group, x_face, sign_out, y0, y1, levels=(3.84, 7.68, 11.54), coping=True):
        """Horizontal white mosaic stringcourses & top coping on an X-facing brick wall."""
        xa = x_face if sign_out > 0 else x_face - 0.032
        xb = x_face + 0.032 if sign_out > 0 else x_face
        for za in levels:
            self.box(group, xa, xb, y0, y1, za, za + 0.16, C_MOSAIC)
        if coping:
            ca = x_face - 0.02 if sign_out > 0 else x_face - 0.045
            cb = x_face + 0.045 if sign_out > 0 else x_face + 0.02
            self.box(group, ca, cb, y0, y1, Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)

    def brick_bands_yface(self, group, y_face, sign_out, x0, x1):
        """Horizontal white mosaic stringcourses & top coping on a Y-facing brick wall."""
        ya = y_face if sign_out > 0 else y_face - 0.032
        yb = y_face + 0.032 if sign_out > 0 else y_face
        for za, zb in ((3.84, 4.00), (7.68, 7.84), (11.54, 11.70)):
            self.box(group, x0, x1, ya, yb, za, zb, C_MOSAIC)
        ca = y_face - 0.02 if sign_out > 0 else y_face - 0.045
        cb = y_face + 0.045 if sign_out > 0 else y_face + 0.02
        self.box(group, x0, x1, ca, cb, Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)

    def curtain_window_x(self, prefix, x_glass, y0, y1, z0, z1, cols, rows,
                         glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.58):
        """Dark aluminum gridded glass window on a West/East-facing plane."""
        g_t = 0.035
        f_d = 0.095
        f_w = 0.055
        # Outer perimeter frame
        self.box(prefix + ' · 铝框', x_glass - f_d * 0.5, x_glass + f_d * 0.5, y0, y0 + f_w, z0, z1, frame_mat)
        self.box(prefix + ' · 铝框', x_glass - f_d * 0.5, x_glass + f_d * 0.5, y1 - f_w, y1, z0, z1, frame_mat)
        self.box(prefix + ' · 铝框', x_glass - f_d * 0.5, x_glass + f_d * 0.5, y0 + f_w, y1 - f_w, z0, z0 + f_w, frame_mat)
        self.box(prefix + ' · 铝框', x_glass - f_d * 0.5, x_glass + f_d * 0.5, y0 + f_w, y1 - f_w, z1 - f_w, z1, frame_mat)
        # Vertical mullions
        ys = [y0 + f_w + (y1 - y0 - 2 * f_w) * i / cols for i in range(cols + 1)]
        for ym in ys[1:-1]:
            self.box(prefix + ' · 竖框', x_glass - f_d * 0.45, x_glass + f_d * 0.45,
                     ym - 0.022, ym + 0.022, z0 + f_w, z1 - f_w, frame_mat)
        # Horizontal transoms
        if rows == 2:
            zs = [z0 + f_w, z0 + (z1 - z0) * mid_frac, z1 - f_w]
        else:
            zs = [z0 + f_w + (z1 - z0 - 2 * f_w) * j / rows for j in range(rows + 1)]
        for zm in zs[1:-1]:
            for i in range(cols):
                ya = ys[i] + (0.022 if i > 0 else 0.0)
                yb = ys[i + 1] - (0.022 if i < cols - 1 else 0.0)
                self.box(prefix + ' · 横框', x_glass - f_d * 0.45, x_glass + f_d * 0.45,
                         ya, yb, zm - 0.022, zm + 0.022, frame_mat)
        # Glass panes
        for i in range(cols):
            ya = ys[i] + (0.022 if i > 0 else 0.0)
            yb = ys[i + 1] - (0.022 if i < cols - 1 else 0.0)
            for j in range(rows):
                za = zs[j] + (0.022 if j > 0 else 0.0)
                zb = zs[j + 1] - (0.022 if j < rows - 1 else 0.0)
                self.box(prefix + ' · 玻璃', x_glass - g_t * 0.5, x_glass + g_t * 0.5,
                         ya, yb, za, zb, glass_mat)

    def curtain_window_y(self, prefix, y_glass, x0, x1, z0, z1, cols, rows,
                         glass_mat=C_GLASS_GREEN, frame_mat=C_FRAME_DARK, mid_frac=0.58):
        """Recessed gridded window on a South/North-facing plane."""
        g_t = 0.035
        f_d = 0.095
        f_w = 0.055
        self.box(prefix + ' · 铝框', x0, x0 + f_w, y_glass - f_d * 0.5, y_glass + f_d * 0.5, z0, z1, frame_mat)
        self.box(prefix + ' · 铝框', x1 - f_w, x1, y_glass - f_d * 0.5, y_glass + f_d * 0.5, z0, z1, frame_mat)
        self.box(prefix + ' · 铝框', x0 + f_w, x1 - f_w, y_glass - f_d * 0.5, y_glass + f_d * 0.5, z0, z0 + f_w, frame_mat)
        self.box(prefix + ' · 铝框', x0 + f_w, x1 - f_w, y_glass - f_d * 0.5, y_glass + f_d * 0.5, z1 - f_w, z1, frame_mat)
        xs = [x0 + f_w + (x1 - x0 - 2 * f_w) * i / cols for i in range(cols + 1)]
        for xm in xs[1:-1]:
            self.box(prefix + ' · 竖框', xm - 0.022, xm + 0.022,
                     y_glass - f_d * 0.45, y_glass + f_d * 0.45, z0 + f_w, z1 - f_w, frame_mat)
        if rows == 2:
            zs = [z0 + f_w, z0 + (z1 - z0) * mid_frac, z1 - f_w]
        else:
            zs = [z0 + f_w + (z1 - z0 - 2 * f_w) * j / rows for j in range(rows + 1)]
        for zm in zs[1:-1]:
            for i in range(cols):
                xa = xs[i] + (0.022 if i > 0 else 0.0)
                xb = xs[i + 1] - (0.022 if i < cols - 1 else 0.0)
                self.box(prefix + ' · 横框', xa, xb,
                         y_glass - f_d * 0.45, y_glass + f_d * 0.45, zm - 0.022, zm + 0.022, frame_mat)
        for i in range(cols):
            xa = xs[i] + (0.022 if i > 0 else 0.0)
            xb = xs[i + 1] - (0.022 if i < cols - 1 else 0.0)
            for j in range(rows):
                za = zs[j] + (0.022 if j > 0 else 0.0)
                zb = zs[j + 1] - (0.022 if j < rows - 1 else 0.0)
                self.box(prefix + ' · 玻璃', xa, xb,
                         y_glass - g_t * 0.5, y_glass + g_t * 0.5, za, zb, glass_mat)


def _build_foundation_and_plaza(b):
    """Deep charcoal-grey stone plinth burying terrain slopes + West entrance steps & planter curbs."""
    # Main body foundation plinth (buried down to Z_FOUND = -2.20 -> world 9.06 m)
    b.box('台基 · 主体毛石基座', X_WEST, X_EAST, Y_SOUTH_MID, Y_NORTH_MID, Z_FOUND, Z_PLINTH, C_PLINTH)
    # Four corner tower plinths (full corner footprint down to Z_FOUND, eliminating ground pits!)
    b.box('台基 · 西南角塔基座', X_WEST - 0.016, SW_X1 + 0.016, Y_SOUTH_TOWER - 0.016, LOGGIA_S_Y, Z_FOUND, Z_F1, C_PLINTH)
    b.box('台基 · 东南角塔基座', SE_X0 - 0.016, X_EAST + 0.016, Y_SOUTH_TOWER - 0.016, LOGGIA_S_Y, Z_FOUND, Z_F1, C_PLINTH)
    b.box('台基 · 西北角塔基座', X_WEST - 0.016, NW_X1 + 0.016, LOGGIA_N_Y, Y_NORTH_TOWER + 0.016, Z_FOUND, Z_F1, C_PLINTH)
    b.box('台基 · 东北角塔基座', NE_X0 - 0.016, X_EAST + 0.016, LOGGIA_N_Y, Y_NORTH_TOWER + 0.016, Z_FOUND, Z_F1, C_PLINTH)
    # Solid brick sections plinth trim above Z_F1 up to Z_PLINTH (proud by 16 mm like real granite skirt)
    b.box('台基 · 西南角柱基座', X_WEST - 0.016, X_WEST + PIER_W + 0.016,
          Y_SOUTH_TOWER - 0.016, Y_SOUTH_TOWER + PIER_W + 0.016, Z_F1, Z_PLINTH, C_PLINTH)
    b.box('台基 · 东南角柱基座', X_EAST - PIER_W - 0.016, X_EAST + 0.016,
          Y_SOUTH_TOWER - 0.016, Y_SOUTH_TOWER + PIER_W + 0.016, Z_F1, Z_PLINTH, C_PLINTH)
    b.box('台基 · 西北角柱基座', X_WEST - 0.016, X_WEST + PIER_W + 0.016,
          Y_NORTH_TOWER - PIER_W - 0.016, Y_NORTH_TOWER + 0.016, Z_F1, Z_PLINTH, C_PLINTH)
    b.box('台基 · 东北角柱基座', X_EAST - PIER_W - 0.016, X_EAST + 0.016,
          Y_NORTH_TOWER - PIER_W - 0.016, Y_NORTH_TOWER + 0.016, Z_F1, Z_PLINTH, C_PLINTH)
    # West portal substructure (extends cleanly to X_GLASS_RECESS so zero gap under piers!)
    b.box('台基 · 西门框基座', X_PORTAL_FRONT, X_GLASS_RECESS + 0.04, Y_PORTAL_S, Y_PORTAL_N, Z_FOUND, Z_PLAZA, C_PLINTH)
    # East central bay substructure
    b.box('台基 · 东凸翼基座', X_EAST, X_EAST_BAY, Y_EAST_BAY_S, Y_EAST_BAY_N, Z_FOUND, Z_PLINTH, C_PLINTH)

    # West Entrance two broad polished brown-tan granite steps (matching ref_archive_full.jpg!)
    # Step 1 (lower): z = -0.30 .. -0.15, extends out to lx = -22.25
    b.box('西入口 · 花岗岩下级台阶', -22.25, X_PORTAL_FRONT, Y_PORTAL_S - 0.30, Y_PORTAL_N + 0.30,
          Z_PLAZA - 0.15, -0.15, C_STEP)
    # Step 2 (upper landing): z = -0.15 .. 0.00, extends out to lx = -21.80 and inside piers to glass door
    b.box('西入口 · 花岗岩上级平台', -21.80, X_ATRIUM_GLASS, Y_PORTAL_S - 0.05, Y_PORTAL_N + 0.05,
          -0.15, 0.00, C_STEP)
    # Deep burgundy-red recessed doormat between the two giant white piers (z = 0.00..0.012)
    b.box('西入口 · 门厅红地垫', X_PORTAL_FRONT + 0.12, X_ATRIUM_GLASS - 0.06,
          Y_DOOR_S - 0.04, Y_DOOR_N + 0.04, 0.00, 0.014, C_MAT)

    # Low granite planter edging & turf beds immediately flanking the West portal (photo-verified)
    for label, y0, y1 in (('西南花坛', Y_SOUTH_TOWER - 0.18, Y_PORTAL_S - 0.32),
                          ('西北花坛', Y_PORTAL_N + 0.32, Y_NORTH_TOWER + 0.18)):
        x_out = -19.25
        # Granite border curb
        b.box(f'西入口 · {label}石缘', x_out, x_out + 0.16, y0, y1, Z_PLAZA - 0.15, Z_PLAZA + 0.12, C_CURB)
        b.box(f'西入口 · {label}石缘', x_out + 0.16, X_WEST, y0, y0 + 0.16, Z_PLAZA - 0.15, Z_PLAZA + 0.12, C_CURB)
        b.box(f'西入口 · {label}石缘', x_out + 0.16, X_WEST, y1 - 0.16, y1, Z_PLAZA - 0.15, Z_PLAZA + 0.12, C_CURB)
        # Turf bed inside curb
        b.box(f'西入口 · {label}绿地', x_out + 0.16, X_WEST, y0 + 0.16, y1 - 0.16,
              Z_PLAZA - 0.10, Z_PLAZA + 0.08, C_TURF)


def _build_giant_white_portal(b):
    """Signature asymmetric giant white portal frame, cantilevered 3F balcony, plaques & glass vestibule."""
    # 1. Two Giant White Portal Piers with physical 25 mm recessed horizontal panel seams.
    #    1F & 2F piers extend ALL the way back to X_GLASS_RECESS + 0.04 (-17.00) so they seal
    #    watertight into the SW/NW glass bay jambs with ZERO open gap!
    #    Above z = 7.38, the upper portal forms a 0.60 m thick front screen wall (lx in [-21.25, -20.65]),
    #    plus full-depth white side cheek walls on South/North up to z = 10.35 sealing the 3F loggia.
    x_pier_back = X_GLASS_RECESS + 0.04
    for za, zb in PORTAL_COURSES:
        if zb <= 7.385:
            # 1F & 2F full-depth massive piers sealed back to main glass bay line
            b.box('白门框 · 右主墩面板', X_PORTAL_FRONT, x_pier_back, Y_PORTAL_S, Y_DOOR_S, za, zb, C_WHITE_PANEL)
            b.box('白门框 · 左主墩面板', X_PORTAL_FRONT, x_pier_back, Y_DOOR_N, Y_PORTAL_N, za, zb, C_WHITE_PANEL)
        else:
            # Upper 3F/parapet free-standing white screen wall (lx in [-21.25, -20.65])
            # Cutouts:
            #   (a) 3F loggia opening: ly in [-1.35, +2.65], z in [7.75, 10.10]
            #   (b) Top rectangular aperture slot: ly in [-0.15, +1.55], z in [10.65, 11.15]
            y_lo_open, y_hi_open = -1.35, 2.65
            y_lo_slot, y_hi_slot = -0.15, 1.55
            z_cuts = sorted({za, zb} | {z for z in (7.75, 10.10, 10.65, 11.15) if za < z < zb})
            for z0, z1 in zip(z_cuts, z_cuts[1:]):
                zm = 0.5 * (z0 + z1)
                if 7.75 <= zm <= 10.10:
                    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT, X_PORTAL_BACK, Y_PORTAL_S, y_lo_open, z0, z1, C_WHITE_PANEL)
                    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT, X_PORTAL_BACK, y_hi_open, Y_PORTAL_N, z0, z1, C_WHITE_PANEL)
                elif 10.65 <= zm <= 11.15:
                    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT, X_PORTAL_BACK, Y_PORTAL_S, y_lo_slot, z0, z1, C_WHITE_PANEL)
                    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT, X_PORTAL_BACK, y_hi_slot, Y_PORTAL_N, z0, z1, C_WHITE_PANEL)
                else:
                    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT, X_PORTAL_BACK, Y_PORTAL_S, Y_PORTAL_N, z0, z1, C_WHITE_PANEL)

    # Dark recessed backing cores behind the 25 mm horizontal panel joints (eliminates see-through & z-fighting)
    for (_, z_prev), (z_next, _) in zip(PORTAL_COURSES, PORTAL_COURSES[1:]):
        if z_next <= 7.42:
            b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, x_pier_back - 0.025,
                  Y_PORTAL_S + 0.025, Y_DOOR_S - 0.025, z_prev, z_next, C_SEAM)
            b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, x_pier_back - 0.025,
                  Y_DOOR_N + 0.025, Y_PORTAL_N - 0.025, z_prev, z_next, C_SEAM)
        else:
            zm = 0.5 * (z_prev + z_next)
            if 7.75 <= zm <= 10.10:
                b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, X_PORTAL_BACK - 0.025,
                      Y_PORTAL_S + 0.025, -1.35 - 0.025, z_prev, z_next, C_SEAM)
                b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, X_PORTAL_BACK - 0.025,
                      2.65 + 0.025, Y_PORTAL_N - 0.025, z_prev, z_next, C_SEAM)
            elif 10.65 <= zm <= 11.15:
                # Seam running through mid-height of top rectangular cutout slot (exact photo match!)
                b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, X_PORTAL_BACK - 0.025,
                      Y_PORTAL_S + 0.025, -0.15 - 0.025, z_prev, z_next, C_SEAM)
                b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, X_PORTAL_BACK - 0.025,
                      1.55 + 0.025, Y_PORTAL_N - 0.025, z_prev, z_next, C_SEAM)
            else:
                b.box('白门框 · 面板暗缝', X_PORTAL_FRONT + 0.025, X_PORTAL_BACK - 0.025,
                      Y_PORTAL_S + 0.025, Y_PORTAL_N - 0.025, z_prev, z_next, C_SEAM)

    # Crisp thin projecting white lintel drip cap above the 3F loggia opening (visible in crop_arch_balcony.jpg)
    b.box('白门框 · 上部幕屏', X_PORTAL_FRONT - 0.08, X_PORTAL_BACK, -1.45, 2.75, 10.08, 10.16, C_WHITE_PANEL)

    # Top anodized metal coping flash + 2-rail stainless safety guardrail on top of white portal wall
    b.box('白门框 · 顶压条', X_PORTAL_FRONT - 0.015, X_PORTAL_BACK + 0.015,
          Y_PORTAL_S - 0.015, Y_PORTAL_N + 0.015, Z_PORTAL_TOP, Z_PORTAL_TOP + 0.05, C_STEEL)
    b.roof_rail_2bar('白门框 · 屋顶护栏立柱', '白门框 · 屋顶护栏横杆',
                     (X_PORTAL_FRONT + 0.30, Y_PORTAL_S + 0.15),
                     (X_PORTAL_FRONT + 0.30, Y_PORTAL_N - 0.15),
                     Z_PORTAL_TOP + 0.05, height=Z_PORTAL_RAIL - Z_PORTAL_TOP - 0.05, spacing=2.1)

    # 2. 3F Asymmetric Cantilevered Viewing Balcony (projects 1.51 m West + 0.85 m North past portal!)
    #    Covered loggia slab spans from brick wall lx = -17.52 all the way out to lx = -22.76!
    #    Soffit underside z = 7.38..7.52 (smooth concrete drip edge), white mosaic apron z = 7.52..8.04
    b.box('西阳台 · 悬挑底板', X_BALCONY_FRONT, X_PORTAL_BACK, Y_BALCONY_S, Y_BALCONY_N, 7.38, 7.52, C_CONCRETE)
    # Interior covered bridge slab connecting portal screen back (-20.65) to brick wall (-17.00)
    b.box('西阳台 · 露台内底板', X_PORTAL_BACK, x_pier_back, Y_PORTAL_S, Y_PORTAL_N, 7.38, 7.75, C_CONCRETE)
    # Cantilevered white square-mosaic-tiled parapet apron (front, south end, north end)
    b.box('西阳台 · 白色马赛克栏板', X_BALCONY_FRONT, X_BALCONY_FRONT + 0.16,
          Y_BALCONY_S, Y_BALCONY_N, 7.52, 8.04, C_MOSAIC)
    b.box('西阳台 · 白色马赛克栏板', X_BALCONY_FRONT + 0.16, X_PORTAL_FRONT,
          Y_BALCONY_S, Y_BALCONY_S + 0.16, 7.52, 8.04, C_MOSAIC)
    b.box('西阳台 · 白色马赛克栏板', X_BALCONY_FRONT + 0.16, X_PORTAL_BACK,
          Y_BALCONY_N - 0.16, Y_BALCONY_N, 7.52, 8.04, C_MOSAIC)
    # Balcony floor deck inside cantilevered apron (z = 7.52..7.75)
    b.box('西阳台 · 露台地面', X_BALCONY_FRONT + 0.16, X_PORTAL_BACK,
          Y_BALCONY_S + 0.16, Y_BALCONY_N - 0.16, 7.52, 7.75, C_CONCRETE)
    # 5-rail stainless steel guardrail wrapping front, south return, and north return (photo-verified!)
    rx_f = X_BALCONY_FRONT + 0.08
    ry_s = Y_BALCONY_S + 0.08
    ry_n = Y_BALCONY_N - 0.08
    b.railing_5bar('西阳台 · 不锈钢栏杆柱', '西阳台 · 不锈钢栏杆横管', (rx_f, ry_s), (rx_f, ry_n), 8.04, height=1.02, n_posts=6)
    b.railing_5bar('西阳台 · 不锈钢栏杆柱', '西阳台 · 不锈钢栏杆横管', (rx_f, ry_s), (X_PORTAL_FRONT - 0.02, ry_s), 8.04, height=1.02, n_posts=2, skip_start=True)
    b.railing_5bar('西阳台 · 不锈钢栏杆柱', '西阳台 · 不锈钢栏杆横管', (rx_f, ry_n), (X_PORTAL_BACK + 0.02, ry_n), 8.04, height=1.02, n_posts=2, skip_start=True)
    # Full-sealed white side cheek walls (stop at z=10.10) & clean roof cap (10.10..10.35, zero coplanar overlap!)
    b.box('白门框 · 露台侧壁', X_PORTAL_BACK, x_pier_back, Y_PORTAL_S, Y_PORTAL_S + 0.42, 7.75, 10.10, C_WHITE_PANEL)
    b.box('白门框 · 露台侧壁', X_PORTAL_BACK, x_pier_back, Y_PORTAL_N - 0.42, Y_PORTAL_N, 7.75, 10.10, C_WHITE_PANEL)
    b.box('白门框 · 露台顶盖', X_PORTAL_BACK, X_WEST, Y_PORTAL_S, Y_PORTAL_N, 10.10, 10.35, C_WHITE_PANEL)

    # 3. Recessed 3F Terrace Brick Wall behind Balcony + Glass Terrace Doors (visible in crop_arch_balcony.jpg!)
    #    Red brick wall across ly in [-4.09, +4.40] at lx = X_WEST (-17.52) above 3F terrace
    b.box('西立面 · 露台后红砖墙', X_WEST, X_WEST + 0.36, Y_PORTAL_S, Y_PORTAL_N, 10.05, Z_PARAPET, C_BRICK)
    b.box('西立面 · 露台后红砖墙', X_WEST, X_WEST + 0.36, Y_PORTAL_S, -1.65, 7.75, 10.05, C_BRICK)
    b.box('西立面 · 露台后红砖墙', X_WEST, X_WEST + 0.36, 2.55, Y_PORTAL_N, 7.75, 10.05, C_BRICK)
    # 3F terrace dark-framed glass doors/windows behind the balcony
    b.curtain_window_x('西阳台 · 三层露台门窗', X_WEST + 0.15, -1.65, 2.55, 7.75, 10.05, 5, 2,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.72)
    # White stringcourse & coping on recessed brick wall behind portal slot (upper roof band only, avoiding overlap)
    b.brick_bands_xface('西立面 · 白色马赛克腰线', X_WEST, -1, Y_PORTAL_S + 0.01, Y_PORTAL_N - 0.01,
                        levels=(11.54,), coping=True)

    # 4. Institutional Brushed-Metal Plaques on the Two Giant White Piers (photo-verified!)
    #    Right pier: '华南农业大学 / 档案馆' square brushed steel plaque (0.84 m x 0.78 m)
    xp = X_PORTAL_FRONT - 0.024
    b.box('西入口 · 档案馆金属挂牌', xp, X_PORTAL_FRONT, -3.14, -2.30, 1.56, 2.34, C_SILVER)
    # Refined delicate etched layout: 6 arched top character marks + 3 centered title marks + fine English rule
    for dy, dz in ((-0.26, 0.21), (-0.16, 0.27), (-0.05, 0.30), (0.05, 0.30), (0.16, 0.27), (0.26, 0.21)):
        b.box('西入口 · 挂牌刻线', xp - 0.004, xp, -2.72 + dy - 0.024, -2.72 + dy + 0.024,
              1.90 + dz - 0.022, 1.90 + dz + 0.022, C_PLAQUE_INK)
    for dy in (-0.17, 0.0, 0.17):
        b.box('西入口 · 挂牌刻线', xp - 0.004, xp, -2.72 + dy - 0.042, -2.72 + dy + 0.042,
              1.82, 1.91, C_PLAQUE_INK)
    b.box('西入口 · 挂牌刻线', xp - 0.004, xp, -3.02, -2.42, 1.66, 1.682, C_PLAQUE_INK)
    #    Left pier: 3 abutting brushed-metal plaques (3 x 0.54 m wide x 0.50 m tall)
    for k in range(3):
        py0 = 2.22 + k * 0.56
        py1 = py0 + 0.54
        pm = 0.5 * (py0 + py1)
        b.box('西入口 · 学术机构挂牌', xp, X_PORTAL_FRONT, py0, py1, 1.54, 2.04, C_SILVER)
        b.box('西入口 · 挂牌刻线', xp - 0.004, xp, pm - 0.16, pm + 0.16, 1.84, 1.865, C_PLAQUE_INK)
        b.box('西入口 · 挂牌刻线', xp - 0.004, xp, pm - 0.19, pm + 0.19, 1.71, 1.735, C_PLAQUE_INK)
        b.box('西入口 · 挂牌刻线', xp - 0.004, xp, pm - 0.17, pm + 0.17, 1.63, 1.648, C_PLAQUE_INK)

    # 5. Recessed 2-Story Entrance Glass Curtain Wall, Brushed Silver Transom & Frameless Double Doors
    #    Flanking narrow red-brick reveal strips inside the entrance portal (photo-verified!)
    b.box('西入口 · 门洞红砖侧壁', X_ATRIUM_GLASS, X_WEST, Y_DOOR_S, Y_DOOR_S + 0.14, 0.00, 7.38, C_BRICK_DARK)
    b.box('西入口 · 门洞红砖侧壁', X_ATRIUM_GLASS, X_WEST, Y_DOOR_N - 0.34, Y_DOOR_N, 0.00, 7.38, C_BRICK_DARK)
    # Small wall-mounted brushed aluminum speaker/intercom box on north brick jamb (visible in full_entrance_door.jpg)
    b.box('西入口 · 墙装设备盒', X_ATRIUM_GLASS - 0.14, X_ATRIUM_GLASS, Y_DOOR_N - 0.30, Y_DOOR_N - 0.04, 3.65, 4.18, C_SILVER)

    # Clear glass opening span: y in [Y_DOOR_S + 0.14, Y_DOOR_N - 0.34] = [-1.21, +1.51] (width 2.72 m -> 5 cols)
    gy0, gy1 = Y_DOOR_S + 0.14, Y_DOOR_N - 0.34
    # Brushed silver 3-panel transom beam at z = 2.55..2.92
    for i in range(3):
        ta = gy0 + (gy1 - gy0) * i / 3.0 + 0.008
        tb = gy0 + (gy1 - gy0) * (i + 1) / 3.0 - 0.008
        b.box('西入口 · 银铝门楣横梁', X_ATRIUM_GLASS - 0.08, X_ATRIUM_GLASS + 0.08, ta, tb, 2.55, 2.92, C_SILVER)
    # Upper 2-story dark glass curtain wall above silver transom (z = 2.92..7.38, 5 cols x 3 rows)
    b.curtain_window_x('西入口 · 通高门厅幕墙', X_ATRIUM_GLASS, gy0, gy1, 2.92, 7.38, 5, 3,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK)
    # Lower zone below silver transom (z = 0.00..2.55):
    #   North 2.5 cols (y in [0.15, 1.51]): fixed sidelight glass wall (3 cols x 2 rows)
    b.curtain_window_x('西入口 · 门侧固定玻璃', X_ATRIUM_GLASS, 0.15, gy1, 0.00, 2.55, 3, 2,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.50)
    #   South-center double frameless glass entrance doors (y in [-1.21, 0.15], 2 leaves of 0.68 m)
    y_mid_door = 0.5 * (gy0 + 0.15)
    for ya, yb in ((gy0 + 0.02, y_mid_door - 0.015), (y_mid_door + 0.015, 0.13)):
        b.box('西入口 · 玻璃门扇', X_ATRIUM_GLASS - 0.014, X_ATRIUM_GLASS + 0.014, ya, yb, 0.02, 2.52, C_GLASS_DOOR)
        # Bottom & top stainless door patch rails
        b.box('西入口 · 门扇不锈钢夹', X_ATRIUM_GLASS - 0.028, X_ATRIUM_GLASS + 0.028, ya, yb, 0.01, 0.09, C_STEEL)
        b.box('西入口 · 门扇不锈钢夹', X_ATRIUM_GLASS - 0.028, X_ATRIUM_GLASS + 0.028, ya, yb, 2.46, 2.53, C_STEEL)
        # Twin red horizontal crash warning stripes (photo-verified in full_entrance_door.jpg!)
        for zs in (1.12, 1.24):
            b.box('西入口 · 红色防撞条', X_ATRIUM_GLASS - 0.018, X_ATRIUM_GLASS + 0.018,
                  ya + 0.03, yb - 0.03, zs, zs + 0.032, C_RED_STRIPE)
    # Vertical tubular stainless U-handles on both door leaves (single continuous thru-pins)
    for hy in (y_mid_door - 0.12, y_mid_door + 0.12):
        for sx in (-0.09, 0.09):
            b.cyl('西入口 · 不锈钢门拉手', (X_ATRIUM_GLASS + sx, hy, 0.90), (X_ATRIUM_GLASS + sx, hy, 1.48), 0.016, C_STEEL, sides=8)
        for hz in (0.94, 1.44):
            b.cyl('西入口 · 不锈钢门拉手', (X_ATRIUM_GLASS - 0.09, hy, hz), (X_ATRIUM_GLASS + 0.09, hy, hz), 0.012, C_STEEL, sides=8)


def _build_west_wings_and_glass_bays(b):
    """Photo-verified SW & NW 3-story recessed dark glass bays, white mosaic spandrels & brick piers."""
    # SW & NW solid brick piers between corner loggia and glass bay
    for label, y0, y1 in (('西南红砖墙', LOGGIA_S_Y, Y_SW_GLASS_S),
                          ('西北红砖墙', Y_NW_GLASS_N, LOGGIA_N_Y)):
        b.box(f'西立面 · {label}', X_WEST, X_WEST + 0.52, y0, y1, Z_PLINTH, Z_PARAPET, C_BRICK)
        b.brick_bands_xface('西立面 · 白色马赛克腰线', X_WEST, -1, y0 + 0.01, y1 - 0.01)

    # SW & NW 3-story recessed dark glass window bays (photo-verified in ref_archive_full.jpg + crop_lib_nw_bg.jpg!)
    for label, y0, y1, ext_dir in (('西南', Y_SW_GLASS_S, Y_SW_GLASS_N, -1),
                                   ('西北', Y_NW_GLASS_S, Y_NW_GLASS_N, +1)):
        # Upper red brick parapet/lintel wall above 3F window (z = 11.02..13.90), creating deep reveal shadow!
        b.box(f'西立面 · {label}窗上红砖墙', X_WEST, X_GLASS_RECESS + 0.18, y0, y1, 11.02, Z_PARAPET, C_BRICK)
        b.brick_bands_xface('西立面 · 白色马赛克腰线', X_WEST, -1, y0 + 0.01, y1 - 0.01,
                            levels=(11.54,), coping=True)
        # Recessed brick side jamb reveal (0.48 m deep)
        jy0 = y0 if ext_dir < 0 else y1 - 0.12
        jy1 = y0 + 0.12 if ext_dir < 0 else y1
        b.box(f'西立面 · {label}窗洞侧壁', X_WEST, X_GLASS_RECESS, jy0, jy1, Z_PLINTH, 11.02, C_BRICK_DARK)
        # Projecting white square-mosaic spandrel beams between 1F/2F and 2F/3F
        # Extend 0.34 m into the adjacent solid brick pier so they tie into the white stringcourses!
        sy0 = y0 - 0.34 if ext_dir < 0 else y0
        sy1 = y1 if ext_dir < 0 else y1 + 0.34
        for za, zb in ((3.45, 4.20), (7.25, 7.98)):
            b.box(f'西立面 · {label}马赛克窗间梁', X_WEST - 0.04, X_GLASS_RECESS + 0.16, sy0, sy1, za, zb, C_MOSAIC)
        # Three stacked 5x2 dark-framed reflective glass bays
        b.curtain_window_x(f'西立面 · {label}一层大窗', X_GLASS_RECESS, y0 + 0.12 if ext_dir < 0 else y0,
                           y1 if ext_dir < 0 else y1 - 0.12, 0.02, 3.45, 5, 2,
                           glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.44)
        b.curtain_window_x(f'西立面 · {label}二层大窗', X_GLASS_RECESS, y0 + 0.12 if ext_dir < 0 else y0,
                           y1 if ext_dir < 0 else y1 - 0.12, 4.20, 7.25, 5, 2,
                           glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.56)
        b.curtain_window_x(f'西立面 · {label}三层大窗', X_GLASS_RECESS, y0 + 0.12 if ext_dir < 0 else y0,
                           y1 if ext_dir < 0 else y1 - 0.12, 7.98, 11.02, 5, 2,
                           glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK, mid_frac=0.56)


def _build_four_corner_towers(b):
    """Four corner towers with open 3-story recessed corner balconies (SW & NW photo-verified; SE/NE matched)."""
    corners = [
        # (name, x_outer, x_loggia, x_tower_in, y_outer, y_loggia, y_mid_face, sx, sy)
        # sx = -1 for West corners, +1 for East corners; sy = -1 for South corners, +1 for North corners
        ('西南角塔', X_WEST, LOGGIA_W_X, SW_X1, Y_SOUTH_TOWER, LOGGIA_S_Y, Y_SOUTH_MID, -1, -1),
        ('东南角塔', X_EAST, LOGGIA_E_X, SE_X0, Y_SOUTH_TOWER, LOGGIA_S_Y, Y_SOUTH_MID, +1, -1),
        ('西北角塔', X_WEST, LOGGIA_W_X, NW_X1, Y_NORTH_TOWER, LOGGIA_N_Y, Y_NORTH_MID, -1, +1),
        ('东北角塔', X_EAST, LOGGIA_E_X, NE_X0, Y_NORTH_TOWER, LOGGIA_N_Y, Y_NORTH_MID, +1, +1),
    ]
    for cname, xo, xl, x_in, yo, yl, ym, sx, sy in corners:
        # 1. Outer square corner red-brick pier (PIER_W x PIER_W) rising full height
        px0 = xo if sx < 0 else xo - PIER_W
        px1 = xo + PIER_W if sx < 0 else xo
        py0 = yo if sy < 0 else yo - PIER_W
        py1 = yo + PIER_W if sy < 0 else yo
        b.box(f'{cname} · 转角红砖柱', px0, px1, py0, py1, Z_PLINTH, Z_PARAPET, C_BRICK)
        # White coping cap on corner pier
        b.box(f'{cname} · 顶压条', px0 - 0.03, px1 + 0.03, py0 - 0.03, py1 + 0.03,
              Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)

        # 2. Upper solid red-brick fascia bridging over 3F loggia (z = 11.40..Z_PARAPET)
        #    West/East bridge spanning between corner pier and inner loggia edge (yl)
        by0 = py1 if sy < 0 else yl
        by1 = yl if sy < 0 else py0
        b.box(f'{cname} · 顶层红砖挑檐', px0, px1, by0, by1, 11.40, Z_PARAPET, C_BRICK)
        b.box(f'{cname} · 顶压条', px0 - 0.03, px1 + 0.03, by0, by1, Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)
        #    South/North bridge spanning between corner pier and inner loggia wall (xl)
        bx0 = px1 if sx < 0 else xl
        bx1 = xl if sx < 0 else px0
        b.box(f'{cname} · 顶层红砖挑檐', bx0, bx1, py0, py1, 11.40, Z_PARAPET, C_BRICK)
        b.box(f'{cname} · 顶压条', bx0, bx1, py0 - 0.03, py1 + 0.03, Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)

        # 3. Corner tower perimeter walls inward of the open loggia (clean thin 0.48 m parapet walls above Z_ROOF!)
        tx0, tx1 = (xl, x_in) if sx < 0 else (x_in, xl)
        ty0, ty1 = (yo, yl) if sy < 0 else (yl, yo)
        # Solid wall up to Z_ROOF - 0.28 (beneath flat roof deck — zero coplanar overlap at Z_ROOF!),
        # thin 0.48 m outer parapet wall rising from Z_ROOF - 0.28 to Z_PARAPET!
        b.box(f'{cname} · 实体红砖墙', tx0, tx1, ty0, ty1, Z_PLINTH, Z_ROOF - 0.28, C_BRICK)
        py_pa0 = yo if sy < 0 else yo - 0.48
        py_pa1 = yo + 0.48 if sy < 0 else yo
        b.box(f'{cname} · 女儿墙红砖', tx0, tx1, py_pa0, py_pa1, Z_ROOF - 0.28, Z_PARAPET, C_BRICK)
        b.box(f'{cname} · 基座', tx0 - 0.016, tx1 + 0.016, ty0 - 0.016, ty1 + 0.016, Z_FOUND, Z_PLINTH, C_PLINTH)
        b.brick_bands_yface(f'{cname} · 白色马赛克腰线', yo, sy, tx0, tx1)
        # Inner return cheek wall facing the recessed middle South/North facade (between yo and ym)
        cy0, cy1 = (yo, ym) if sy < 0 else (ym, yo)
        ix0 = x_in - 0.46 if sx < 0 else x_in
        ix1 = x_in if sx < 0 else x_in + 0.46
        b.box(f'{cname} · 内折红砖侧壁', ix0, ix1, cy0, cy1, Z_PLINTH, Z_PARAPET, C_BRICK)
        b.box(f'{cname} · 顶压条', ix0 - 0.02, ix1 + 0.02, cy0, cy1, Z_PARAPET - 0.12, Z_PARAPET + 0.02, C_MOSAIC)
        # Brick framing jamb behind outer corner pier along inner loggia face Y=yl (hides interior core cleanly!)
        jy0 = yl if sy < 0 else yl - 0.46
        jy1 = yl + 0.46 if sy < 0 else yl
        jx0 = xo + 0.46 if sx < 0 else xo - PIER_W
        jx1 = xo + PIER_W if sx < 0 else xo - 0.46
        b.box(f'{cname} · 廊口红砖收边', jx0, jx1, jy0, jy1, Z_PLINTH, Z_ROOF - 0.28, C_BRICK)

        # 4. Recessed interior walls inside the open corner loggia (2 sides: X=xl and Y=yl)
        #    1F, 2F, 3F white-framed sliding doors/windows + red-brick framing piers (matching crop_arch_right.jpg!)
        lx_min, lx_max = (xo, xl) if sx < 0 else (xl, xo)
        ly_min, ly_max = (yo, yl) if sy < 0 else (yl, yo)
        # Inner floor/ceiling slabs at 2F & 3F (roof ceiling sits under roof deck at Z_ROOF - 0.28!)
        for fl_z in (Z_F2, Z_F3):
            b.box(f'{cname} · 阳台楼板', lx_min + 0.08, lx_max, ly_min + 0.08, ly_max, fl_z - 0.24, fl_z, C_CONCRETE)
        b.box(f'{cname} · 阳台楼板', lx_min + 0.08, lx_max, ly_min + 0.08, ly_max, Z_ROOF - 0.50, Z_ROOF - 0.28, C_CONCRETE)
        # White square-mosaic balcony parapets & 5-rail stainless steel guardrails on 2F & 3F!
        for fl_z in (Z_F2, Z_F3):
            z_ap_bot = fl_z - 0.24
            z_ap_top = fl_z + 0.34
            # West/East open edge of corner balcony
            ax0 = xo + 0.08 if sx < 0 else xo - 0.24
            ax1 = xo + 0.24 if sx < 0 else xo - 0.08
            b.box(f'{cname} · 马赛克阳台栏板', ax0, ax1, by0, by1, z_ap_bot, z_ap_top, C_MOSAIC)
            rx = 0.5 * (ax0 + ax1)
            b.railing_5bar(f'{cname} · 阳台不锈钢柱', f'{cname} · 阳台不锈钢管',
                           (rx, by0 + 0.04), (rx, by1 - 0.04), z_ap_top, height=0.98, n_posts=3)
            # South/North open edge of corner balcony
            ay0 = yo + 0.08 if sy < 0 else yo - 0.24
            ay1 = yo + 0.24 if sy < 0 else yo - 0.08
            b.box(f'{cname} · 马赛克阳台栏板', bx0, bx1, ay0, ay1, z_ap_bot, z_ap_top, C_MOSAIC)
            ry = 0.5 * (ay0 + ay1)
            b.railing_5bar(f'{cname} · 阳台不锈钢柱', f'{cname} · 阳台不锈钢管',
                           (bx0 + 0.04, ry), (bx1 - 0.04, ry), z_ap_top, height=0.98, n_posts=3)

        # Inner glazed loggia walls (on plane X=xl facing open corner, and on plane Y=yl facing open corner)
        for fl_idx, (za, zb) in enumerate(((0.02, 3.35), (Z_F2 + 0.02, 7.15), (Z_F3 + 0.02, 10.95))):
            fmat = C_FRAME_DARK if fl_idx == 0 else C_FRAME_WHITE
            gmat = C_GLASS_DARK if fl_idx == 0 else C_GLASS_GREEN
            # Wall on X = xl
            wy0 = by0 + 0.12 if sy < 0 else by0 + 0.12
            wy1 = by1 - 0.12
            if wy1 - wy0 > 0.6:
                b.curtain_window_x(f'{cname} · 内廊窗', xl - 0.08 * sx, wy0, wy1, za, zb, 3, 2,
                                   glass_mat=gmat, frame_mat=fmat, mid_frac=0.68)
            # Wall on Y = yl
            wx0 = bx0 + 0.12
            wx1 = bx1 - 0.12
            if wx1 - wx0 > 0.6:
                b.curtain_window_y(f'{cname} · 内廊窗', yl - 0.08 * sy, wx0, wx1, za, zb, 3, 2,
                                   glass_mat=gmat, frame_mat=fmat, mid_frac=0.68)
        # Floor of 1F corner porch (flush concrete paving slab sitting cleanly atop corner tower plinth!)
        b.box(f'{cname} · 首层廊地', lx_min, lx_max, ly_min, ly_max, Z_F1, Z_F1 + 0.04, C_CONCRETE)


def _build_south_and_north_facades(b):
    """Recessed 5-bay South & North walls (massing OSM/satellite-verified; window bays Library-family inferred)."""
    for label, y_face, sy, x_start, x_end, n_bays, sill_h in (
        ('南立面', Y_SOUTH_MID, -1, SW_X1, SE_X0, 5, 0.90),
        ('北立面', Y_NORTH_MID, +1, NW_X1, NE_X0, 5, 1.15),
    ):
        span = x_end - x_start
        pier_w = 0.78
        bay_w = (span - pier_w * (n_bays + 1)) / n_bays
        y_wall_in = y_face - sy * 0.46  # 0.46 m deep recessed brick wall
        y_glass = y_face - sy * 0.34    # recessed 0.34 m behind outer brick pier face

        # Structural vertical brick piers between bays
        for i in range(n_bays + 1):
            px0 = x_start + i * (bay_w + pier_w)
            px1 = px0 + pier_w
            ya, yb = (y_face, y_wall_in) if sy < 0 else (y_wall_in, y_face)
            b.box(f'{label} · 红砖壁柱', px0, px1, ya, yb, Z_PLINTH, Z_PARAPET, C_BRICK)

        # Horizontal spandrel & parapet brick bands across bays
        ya, yb = (y_face, y_wall_in) if sy < 0 else (y_wall_in, y_face)
        # 1F sill wall
        b.box(f'{label} · 红砖窗下墙', x_start, x_end, ya, yb, Z_PLINTH, sill_h, C_BRICK)
        # 2F spandrel band (z = 3.25..Z_F2 + sill_h)
        b.box(f'{label} · 红砖窗间墙', x_start, x_end, ya, yb, 3.25, Z_F2 + sill_h, C_BRICK)
        # 3F spandrel band (z = 7.10..Z_F3 + sill_h)
        b.box(f'{label} · 红砖窗间墙', x_start, x_end, ya, yb, 7.10, Z_F3 + sill_h, C_BRICK)
        # Upper parapet wall (z = 11.00..Z_PARAPET)
        b.box(f'{label} · 红砖女儿墙', x_start, x_end, ya, yb, 11.00, Z_PARAPET, C_BRICK)

        # White mosaic horizontal stringcourses & coping
        b.brick_bands_yface(f'{label} · 白色马赛克腰线', y_face, sy, x_start, x_end)

        # Recessed Library-family wide blue-green aluminum windows in each bay (1F, 2F, 3F)
        for i in range(n_bays):
            bx0 = x_start + pier_w + i * (bay_w + pier_w)
            bx1 = bx0 + bay_w
            for fl_z, top_z in ((sill_h, 3.25), (Z_F2 + sill_h, 7.10), (Z_F3 + sill_h, 11.00)):
                # White mosaic lintel band matching Library NE corner photo
                la = y_face - 0.02 if sy < 0 else y_wall_in
                lb = y_wall_in if sy < 0 else y_face + 0.02
                b.box(f'{label} · 白马赛克过梁', bx0, bx1, la, lb, top_z - 0.22, top_z + 0.08, C_MOSAIC)
                b.curtain_window_y(f'{label} · 窗格', y_glass, bx0, bx1, fl_z, top_z - 0.22, 4, 2,
                                   glass_mat=C_GLASS_GREEN, frame_mat=C_FRAME_DARK, mid_frac=0.62)

    # South recessed ground-level green-tinted glazed canopy strip (visible in sat_archive_zoom.jpg!)
    # Projects 1.40 m south from recessed south wall (within the corner-tower recess line ly = -13.13!)
    y_can_out = Y_SOUTH_MID - 1.38
    b.box('南立面 · 玻璃雨棚框', SW_X1 + 0.30, SE_X0 - 0.30, y_can_out, y_can_out + 0.09, 3.22, 3.34, C_FRAME_DARK)
    b.box('南立面 · 玻璃雨棚板', SW_X1 + 0.30, SE_X0 - 0.30, y_can_out + 0.09, Y_SOUTH_MID, 3.25, 3.32, C_SKYLIGHT)
    for i in range(6):
        rx = SW_X1 + 0.30 + (SE_X0 - SW_X1 - 0.60) * i / 5.0
        b.box('南立面 · 雨棚钢挑梁', rx - 0.04, rx + 0.04, y_can_out, Y_SOUTH_MID, 3.16, 3.26, C_FRAME_DARK)


def _build_east_facade_and_pergola(b):
    """East facade (OSM central projection + satellite-verified rooftop pergola trellis; elevation inferred)."""
    # Solid brick wings flanking the East central projecting bay (ly in [-10.55, -4.66] and [+3.88, +10.75])
    for label, y0, y1 in (('东南侧墙', LOGGIA_S_Y, Y_EAST_BAY_S),
                          ('东北侧墙', Y_EAST_BAY_N, LOGGIA_N_Y)):
        # Pier + 1-bay window on each flanking wing (vocabulary-inferred, matching west/south language)
        mid = 0.5 * (y0 + y1)
        w_win = 2.80
        wy0, wy1 = mid - 0.5 * w_win, mid + 0.5 * w_win
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, y0, wy0, Z_PLINTH, Z_PARAPET, C_BRICK)
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, wy1, y1, Z_PLINTH, Z_PARAPET, C_BRICK)
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, wy0, wy1, Z_PLINTH, 1.05, C_BRICK)
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, wy0, wy1, 3.35, Z_F2 + 1.05, C_BRICK)
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, wy0, wy1, 7.20, Z_F3 + 1.05, C_BRICK)
        b.box(f'东立面 · {label}红砖', X_EAST - 0.46, X_EAST, wy0, wy1, 11.00, Z_PARAPET, C_BRICK)
        b.brick_bands_xface('东立面 · 白色马赛克腰线', X_EAST, +1, y0, y1)
        for za, zb in ((1.05, 3.35), (Z_F2 + 1.05, 7.20), (Z_F3 + 1.05, 11.00)):
            b.curtain_window_x('东立面 · 侧翼窗格', X_EAST - 0.30, wy0, wy1, za, zb, 3, 2,
                               glass_mat=C_GLASS_GREEN, frame_mat=C_FRAME_DARK)

    # East projecting central stair/service bay (OSM v11..v14: lx in [18.33, 21.53], ly in [-4.66, +3.88])
    # Solid brick north/south side walls + recessed vertical stair glazing on East face (no fabricated door)
    b.box('东凸翼 · 侧红砖墙', X_EAST, X_EAST_BAY, Y_EAST_BAY_S, Y_EAST_BAY_S + 0.46, Z_PLINTH, Z_PARAPET - 0.30, C_BRICK)
    b.box('东凸翼 · 侧红砖墙', X_EAST, X_EAST_BAY, Y_EAST_BAY_N - 0.46, Y_EAST_BAY_N, Z_PLINTH, Z_PARAPET - 0.30, C_BRICK)
    # East face flanking piers & upper parapet
    ey_w0, ey_w1 = -2.20, 1.42
    b.box('东凸翼 · 东立面红砖', X_EAST_BAY - 0.46, X_EAST_BAY, Y_EAST_BAY_S + 0.46, ey_w0, Z_PLINTH, Z_PARAPET - 0.30, C_BRICK)
    b.box('东凸翼 · 东立面红砖', X_EAST_BAY - 0.46, X_EAST_BAY, ey_w1, Y_EAST_BAY_N - 0.46, Z_PLINTH, Z_PARAPET - 0.30, C_BRICK)
    b.box('东凸翼 · 东立面红砖', X_EAST_BAY - 0.46, X_EAST_BAY, ey_w0, ey_w1, Z_PLINTH, 1.10, C_BRICK)
    b.box('东凸翼 · 东立面红砖', X_EAST_BAY - 0.46, X_EAST_BAY, ey_w0, ey_w1, 10.90, Z_PARAPET - 0.30, C_BRICK)
    # White mosaic bands & coping on East projection
    for za, zb in ((3.84, 4.00), (7.68, 7.84), (11.54, 11.70)):
        b.box('东凸翼 · 白色马赛克腰线', X_EAST_BAY, X_EAST_BAY + 0.032, Y_EAST_BAY_S, Y_EAST_BAY_N, za, zb, C_MOSAIC)
        b.box('东凸翼 · 白色马赛克腰线', X_EAST, X_EAST_BAY, Y_EAST_BAY_S - 0.032, Y_EAST_BAY_S, za, zb, C_MOSAIC)
        b.box('东凸翼 · 白色马赛克腰线', X_EAST, X_EAST_BAY, Y_EAST_BAY_N, Y_EAST_BAY_N + 0.032, za, zb, C_MOSAIC)
    b.box('东凸翼 · 顶压条', X_EAST, X_EAST_BAY + 0.04, Y_EAST_BAY_S - 0.04, Y_EAST_BAY_N + 0.04,
          Z_PARAPET - 0.42, Z_PARAPET - 0.28, C_MOSAIC)
    b.box('东凸翼 · 屋面', X_EAST, X_EAST_BAY - 0.20, Y_EAST_BAY_S + 0.20, Y_EAST_BAY_N - 0.20,
          Z_ROOF - 0.24, Z_ROOF, C_ROOF)
    # Recessed vertical dark glass staircase curtain strip on East central bay
    for za, zb in ((3.45, 4.15), (7.25, 7.95)):
        b.box('东凸翼 · 窗间梁', X_EAST_BAY - 0.42, X_EAST_BAY + 0.02, ey_w0, ey_w1, za, zb, C_MOSAIC)
    b.curtain_window_x('东凸翼 · 梯间大窗', X_EAST_BAY - 0.30, ey_w0, ey_w1, 1.10, 3.45, 4, 2,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK)
    b.curtain_window_x('东凸翼 · 梯间大窗', X_EAST_BAY - 0.30, ey_w0, ey_w1, 4.15, 7.25, 4, 2,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK)
    b.curtain_window_x('东凸翼 · 梯间大窗', X_EAST_BAY - 0.30, ey_w0, ey_w1, 7.95, 10.90, 4, 2,
                       glass_mat=C_GLASS_DARK, frame_mat=C_FRAME_DARK)

    # Signature East Rooftop Pergola / Trellis Bars (clearly visible in z19 satellite sat_archive_zoom.jpg!)
    # 7 rhythmic transverse beams spanning between east inner roof beam (lx = 16.0) and east parapet (lx = 18.20)
    b.box('屋面 · 东檐花架纵梁', 15.95, 16.25, Y_SOUTH_TOWER + 0.40, Y_NORTH_TOWER - 0.40,
          Z_PARAPET - 0.40, Z_PARAPET - 0.05, C_BRICK)
    for i in range(8):
        by = -11.20 + i * (22.40 / 7.0)
        b.box('屋面 · 东檐花架横梁', 16.25, X_EAST - 0.15, by - 0.14, by + 0.14,
              Z_PARAPET - 0.38, Z_PARAPET - 0.06, C_BRICK)


def _build_interior_atrium_and_stairs(b):
    """Visible 3-story sunlit entrance atrium & SW/NW switchback staircases behind dark glass bays."""
    # Main opaque interior core shell (clipped well clear of ALL FOUR open corner loggias!)
    b.box('室内 · 东段建筑内核', -3.40, LOGGIA_E_X - 0.12, Y_SOUTH_MID + 0.55, Y_NORTH_MID - 0.55,
          Z_F1, Z_ROOF - 0.25, C_INTERIOR)
    # East wing inner backing core between SE & NE corner loggias (keeps East side windows & East bay opaque!)
    b.box('室内 · 东段建筑内核', LOGGIA_E_X - 0.12, X_EAST - 0.52, LOGGIA_S_Y + 0.12, LOGGIA_N_Y - 0.12,
          Z_F1, Z_ROOF - 0.25, C_INTERIOR)
    # East central bay interior staircase landings & backing wall (prevents sky see-through in East bay windows!)
    b.box('室内 · 东凸翼梯间内核', X_EAST - 0.52, X_EAST_BAY - 0.65, Y_EAST_BAY_S + 0.52, Y_EAST_BAY_N - 0.52,
          Z_F1, Z_ROOF - 0.25, C_INTERIOR)
    # Interior floor slabs in the West atrium zone (cut open around central skylight well lx in [-15.2, -4.0], ly in [-3.8, +3.6])
    # 1F lobby stone floor spanning entire West half
    b.box('室内 · 首层中庭地面', X_ATRIUM_GLASS, -3.40, Y_SOUTH_MID + 0.50, Y_NORTH_MID - 0.50,
          -0.18, 0.00, C_FLOOR_INT)
    # 2F & 3F atrium gallery slabs wrapping around central open skylight lightwell
    for fl_z in (Z_F2, Z_F3):
        # South gallery slab (behind SW glass bay & stair landing)
        b.box('室内 · 中庭回廊楼板', X_WEST + 0.45, -3.40, Y_SOUTH_MID + 0.50, -3.80, fl_z - 0.26, fl_z, C_INTERIOR)
        # North gallery slab (behind NW glass bay)
        b.box('室内 · 中庭回廊楼板', X_WEST + 0.45, -3.40, 3.60, Y_NORTH_MID - 0.50, fl_z - 0.26, fl_z, C_INTERIOR)
        # West bridge gallery slab right inside the entrance glass wall (visible through entrance glass!)
        b.box('室内 · 中庭回廊楼板', X_WEST + 0.45, -14.80, -3.80, 3.60, fl_z - 0.26, fl_z, C_INTERIOR)
        # Atrium gallery stainless handrails facing central lightwell (visible through entrance & SW glass!)
        b.railing_5bar('室内 · 中庭护栏柱', '室内 · 中庭护栏管', (-14.70, -3.72), (-3.50, -3.72), fl_z, height=1.02, n_posts=5)
        b.railing_5bar('室内 · 中庭护栏柱', '室内 · 中庭护栏管', (-14.70, 3.52), (-3.50, 3.52), fl_z, height=1.02, n_posts=5)
        b.railing_5bar('室内 · 中庭护栏柱', '室内 · 中庭护栏管', (-14.72, -3.72), (-14.72, 3.52), fl_z, height=1.02, n_posts=4,
                       skip_start=True, skip_end=True)

    # Interior atrium structural columns (visible through 2-story entrance glass curtain wall!)
    for cx_col in (-14.90, -10.00, -5.20):
        for cy_col in (-3.95, 3.75):
            b.box('室内 · 中庭方柱', cx_col - 0.28, cx_col + 0.28, cy_col - 0.28, cy_col + 0.28,
                  Z_F1, Z_ROOF - 0.25, C_INTERIOR)

    # Visible SW Interior Atrium Switchback Staircase right behind SW 3-story glass bay (verified in full_glass_bay.jpg!)
    # Flights run along X between lx = -16.40 and lx = -12.60 inside ly in [-6.80, -4.30]
    for z_base, z_top in ((Z_F1, Z_F2), (Z_F2, Z_F3)):
        z_mid = 0.5 * (z_base + z_top)
        # Half-landing against east side of stairwell
        b.box('室内 · 折返楼梯平台', -13.10, -11.90, -6.70, -4.35, z_mid - 0.18, z_mid, C_INTERIOR)
        # Lower flight (south run, ascending East from -16.20 to -13.10)
        b.prism_quad('室内 · 折返楼梯斜跑',
                     (-16.20, -6.65, z_base), (-13.10, -6.65, z_mid),
                     (-13.10, -5.60, z_mid), (-16.20, -5.60, z_base), 0.18, C_INTERIOR)
        # Sloped handrail along lower flight
        b.cyl('室内 · 楼梯不锈钢扶手', (-16.10, -5.65, z_base + 0.98), (-13.10, -5.65, z_mid + 0.98), 0.022, C_STEEL, sides=8)
        for frac in (0.15, 0.50, 0.85):
            px = -16.10 + 3.00 * frac
            pz = z_base + (z_mid - z_base) * frac
            b.cyl('室内 · 楼梯扶手立柱', (px, -5.65, pz + 0.12), (px, -5.65, pz + 0.98), 0.014, C_STEEL, sides=8)
        # Upper flight (north run, ascending West from -13.10 to -16.20)
        b.prism_quad('室内 · 折返楼梯斜跑',
                     (-13.10, -5.40, z_mid), (-16.20, -5.40, z_top),
                     (-16.20, -4.35, z_top), (-13.10, -4.35, z_mid), 0.18, C_INTERIOR)
        b.cyl('室内 · 楼梯不锈钢扶手', (-13.10, -5.35, z_mid + 0.98), (-16.10, -5.35, z_top + 0.98), 0.022, C_STEEL, sides=8)
        for frac in (0.15, 0.50, 0.85):
            px = -13.10 - 3.00 * frac
            pz = z_mid + (z_top - z_mid) * frac
            b.cyl('室内 · 楼梯扶手立柱', (px, -5.35, pz + 0.12), (px, -5.35, pz + 0.98), 0.014, C_STEEL, sides=8)

    # Interior lobby welcome directory wall (slightly set back behind entrance doors, visible in full_entrance_door.jpg)
    b.box('室内 · 门厅导览背墙', -13.60, -13.20, -2.40, 2.20, 0.00, 3.60, C_INTERIOR)


def _build_roof_and_skylight(b):
    """Satellite-verified flat roof deck, giant white-framed rectangular atrium skylight, vents & perimeter rail."""
    # Main flat roof slab cut cleanly around the open atrium skylight shaft (SKY_X0..SKY_X1 x SKY_Y0..SKY_Y1)
    z_deck_bot = Z_ROOF - 0.28
    # West roof strip (between X_WEST and SKY_X0)
    b.box('屋面 · 平屋面隔热层', X_WEST + 0.36, SKY_X0, Y_SOUTH_MID + 0.36, Y_NORTH_MID - 0.36, z_deck_bot, Z_ROOF, C_ROOF)
    # East roof field (between SKY_X1 and X_EAST)
    b.box('屋面 · 平屋面隔热层', SKY_X1, X_EAST - 0.36, Y_SOUTH_MID + 0.36, Y_NORTH_MID - 0.36, z_deck_bot, Z_ROOF, C_ROOF)
    # South roof strip beside skylight
    b.box('屋面 · 平屋面隔热层', SKY_X0, SKY_X1, Y_SOUTH_MID + 0.36, SKY_Y0, z_deck_bot, Z_ROOF, C_ROOF)
    # North roof strip beside skylight
    b.box('屋面 · 平屋面隔热层', SKY_X0, SKY_X1, SKY_Y1, Y_NORTH_MID - 0.36, z_deck_bot, Z_ROOF, C_ROOF)
    # Corner tower roof decks (cleanly filling inside the thin 0.48 m corner parapets!)
    b.box('屋面 · 平屋面隔热层', X_WEST + 0.48, SW_X1 - 0.46, Y_SOUTH_TOWER + 0.48, Y_SOUTH_MID + 0.36, z_deck_bot, Z_ROOF, C_ROOF)
    b.box('屋面 · 平屋面隔热层', SE_X0 + 0.46, X_EAST - 0.48, Y_SOUTH_TOWER + 0.48, Y_SOUTH_MID + 0.36, z_deck_bot, Z_ROOF, C_ROOF)
    b.box('屋面 · 平屋面隔热层', X_WEST + 0.48, NW_X1 - 0.46, Y_NORTH_MID - 0.36, Y_NORTH_TOWER - 0.48, z_deck_bot, Z_ROOF, C_ROOF)
    b.box('屋面 · 平屋面隔热层', NE_X0 + 0.46, X_EAST - 0.48, Y_NORTH_MID - 0.36, Y_NORTH_TOWER - 0.48, z_deck_bot, Z_ROOF, C_ROOF)

    # Giant Raised White-Framed Rectangular Atrium Skylight (12.3 m x 9.0 m, satellite-verified!)
    cw = 0.68  # Bright white perimeter curb width (matches sat_archive_zoom.jpg!)
    z_curb_top = Z_ROOF + 0.92
    b.box('天窗 · 白色边框底座', SKY_X0, SKY_X0 + cw, SKY_Y0, SKY_Y1, Z_ROOF, z_curb_top, C_WHITE_PANEL)
    b.box('天窗 · 白色边框底座', SKY_X1 - cw, SKY_X1, SKY_Y0, SKY_Y1, Z_ROOF, z_curb_top, C_WHITE_PANEL)
    b.box('天窗 · 白色边框底座', SKY_X0 + cw, SKY_X1 - cw, SKY_Y0, SKY_Y0 + cw, Z_ROOF, z_curb_top, C_WHITE_PANEL)
    b.box('天窗 · 白色边框底座', SKY_X0 + cw, SKY_X1 - cw, SKY_Y1 - cw, SKY_Y1, Z_ROOF, z_curb_top, C_WHITE_PANEL)
    # Low-pitched translucent skylight glazing & crisp white aluminum mullion grid (8 x 5 bays)
    gx0, gx1 = SKY_X0 + cw, SKY_X1 - cw
    gy0, gy1 = SKY_Y0 + cw, SKY_Y1 - cw
    gy_mid = 0.5 * (gy0 + gy1)
    z_ridge = z_curb_top + 0.42
    # Two sloped skylight glass planes forming a clean low hip/gable (20 mm ridge clearance inside ridge beam!)
    b.prism_quad('天窗 · 采光玻璃顶',
                 (gx0, gy0, z_curb_top - 0.04), (gx1, gy0, z_curb_top - 0.04),
                 (gx1, gy_mid - 0.02, z_ridge - 0.04), (gx0, gy_mid - 0.02, z_ridge - 0.04), 0.045, C_SKYLIGHT)
    b.prism_quad('天窗 · 采光玻璃顶',
                 (gx0, gy_mid + 0.02, z_ridge - 0.04), (gx1, gy_mid + 0.02, z_ridge - 0.04),
                 (gx1, gy1, z_curb_top - 0.04), (gx0, gy1, z_curb_top - 0.04), 0.045, C_SKYLIGHT)
    # Skylight ridge beam + 9 transverse aluminum ribs + 2 longitudinal purlins per slope
    b.box('天窗 · 铝格构主脊', gx0, gx1, gy_mid - 0.06, gy_mid + 0.06, z_ridge - 0.06, z_ridge + 0.06, C_WHITE_PANEL)
    for i in range(9):
        rx = gx0 + (gx1 - gx0) * i / 8.0
        b.beam('天窗 · 铝格构次肋', (rx, gy0, z_curb_top + 0.01), (rx, gy_mid, z_ridge + 0.01), 0.06, 0.07, C_WHITE_PANEL)
        b.beam('天窗 · 铝格构次肋', (rx, gy1, z_curb_top + 0.01), (rx, gy_mid, z_ridge + 0.01), 0.06, 0.07, C_WHITE_PANEL)
    for frac in (0.33, 0.67):
        ys_s = gy0 + (gy_mid - gy0) * frac
        ys_n = gy1 - (gy1 - gy_mid) * frac
        zp = z_curb_top + (z_ridge - z_curb_top) * frac + 0.01
        b.box('天窗 · 铝格构檩条', gx0, gx1, ys_s - 0.03, ys_s + 0.03, zp - 0.03, zp + 0.03, C_WHITE_PANEL)
        b.box('天窗 · 铝格构檩条', gx0, gx1, ys_n - 0.03, ys_n + 0.03, zp - 0.03, zp + 0.03, C_WHITE_PANEL)
    # Vertical triangle end-gables closing the East & West ends of skylight ridge
    for ex in (gx0, gx1 - 0.08):
        b.box('天窗 · 端封板', ex, ex + 0.08, gy0, gy1, z_curb_top - 0.06, z_curb_top + 0.16, C_WHITE_PANEL)

    # Compact rooftop vents / AC equipment boxes near NE corner & north parapet (matching sat_archive_zoom.jpg)
    b.box('屋面 · 设备风箱', 11.40, 14.20, 7.80, 9.60, Z_ROOF, Z_ROOF + 1.05, C_CONCRETE)
    b.box('屋面 · 设备风箱', 9.20, 10.60, 8.10, 9.50, Z_ROOF, Z_ROOF + 0.85, C_SILVER)
    b.box('屋面 · 排风帽', -6.80, -5.80, 8.80, 9.70, Z_ROOF, Z_ROOF + 0.65, C_SILVER)
    b.box('屋面 · 排风帽', -4.20, -3.30, -8.90, -8.10, Z_ROOF, Z_ROOF + 0.60, C_SILVER)

    # Full-Perimeter 2-Rail Stainless Steel Rooftop Safety Guardrail (clearly visible in ref_archive_full.jpg!)
    z_rb = Z_PARAPET + 0.02
    rh = Z_ROOF_RAIL - z_rb
    # West edge (SW corner to NW corner)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (X_WEST + 0.22, Y_SOUTH_TOWER + 0.22), (X_WEST + 0.22, Y_NORTH_TOWER - 0.22), z_rb, rh, 2.4)
    # South edge (SW tower -> mid -> SE tower)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (X_WEST + 0.22, Y_SOUTH_TOWER + 0.22), (SW_X1 - 0.22, Y_SOUTH_TOWER + 0.22), z_rb, rh, 2.4, skip_start=True)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (SW_X1 - 0.22, Y_SOUTH_MID + 0.22), (SE_X0 + 0.22, Y_SOUTH_MID + 0.22), z_rb, rh, 2.6)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (SE_X0 + 0.22, Y_SOUTH_TOWER + 0.22), (X_EAST - 0.22, Y_SOUTH_TOWER + 0.22), z_rb, rh, 2.4, skip_end=True)
    # North edge (NW tower -> mid -> NE tower)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (X_WEST + 0.22, Y_NORTH_TOWER - 0.22), (NW_X1 - 0.22, Y_NORTH_TOWER - 0.22), z_rb, rh, 2.4, skip_start=True)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (NW_X1 - 0.22, Y_NORTH_MID - 0.22), (NE_X0 + 0.22, Y_NORTH_MID - 0.22), z_rb, rh, 2.6)
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (NE_X0 + 0.22, Y_NORTH_TOWER - 0.22), (X_EAST - 0.22, Y_NORTH_TOWER - 0.22), z_rb, rh, 2.4, skip_end=True)
    # East edge
    b.roof_rail_2bar('屋面 · 不锈钢护栏立柱', '屋面 · 不锈钢护栏横杆',
                     (X_EAST - 0.22, Y_SOUTH_TOWER + 0.22), (X_EAST - 0.22, Y_NORTH_TOWER - 0.22), z_rb, rh, 2.6)


def build(m):
    """Build SCAU Archives Building (center-archives) into MeshCollector."""
    m.site('center-archives', '华南农业大学档案馆（档案楼 · 49号楼）', ANCHOR, pad=PAD_ID)
    b = _Builder(m)
    _build_foundation_and_plaza(b)
    _build_giant_white_portal(b)
    _build_west_wings_and_glass_bays(b)
    _build_four_corner_towers(b)
    _build_south_and_north_facades(b)
    _build_east_facade_and_pergola(b)
    _build_interior_atrium_and_stairs(b)
    _build_roof_and_skylight(b)
    return m
