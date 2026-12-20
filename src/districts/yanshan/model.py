# SPDX-License-Identifier: MIT
"""Yan Shan, Wushan. Metres, X east, Y north, Z above the site's datum.

The R74.4 field datum is 3.10 m (legacy web 0.00). The dining hall uses
the 613936879 pad. Disable the previous isolated west bleacher as described
in evidence.md. No texture or external Python package is required.
"""
from math import atan2, cos, sin

# Reference positions are also used by the local geometry checks.
STAND = (-234.20, 626.657)
STORE = (-233.402, 571.855)
HALL = (-136.489, 647.3835)
PITCH_YAW = atan2(-.563, 202.762)
HALL_YAW = atan2(-.543, 128.82)
# The existing facade has 31 major window axes along the long straight wall.
BAY = 2 * (128.82 - .65) / 31
OLD_OBJECT = "六一 · 西看台"


class Local:
    """Right-handed site frame. A single yaw keeps long banding parallel."""
    def __init__(self, m, xy, angle):
        self.m = m
        self.x, self.y = xy
        self.c, self.s, self.angle = cos(angle), sin(angle), angle

    def p(self, x, y, z):
        return self.x + x*self.c - y*self.s, self.y + x*self.s + y*self.c, z

    def box(self, name, center, dims, mat):
        self.m.box(name, self.p(*center), dims, mat, yaw=self.angle)

    def beam(self, name, a, b, width, depth, mat):
        self.m.beam(name, self.p(*a), self.p(*b), width, depth, mat)

    def tube(self, name, a, b, radius, mat, sides=8):
        self.m.cylinder(name, self.p(*a), self.p(*b), radius, mat, sides=sides)

    def along_y(self, name, section, y0, y1, mat):
        # A CCW section in XZ faces -Y. Caps are convex with outward winding.
        n = len(section)
        verts = [self.p(x,y,z) for y in (y0,y1) for x,z in section]
        faces = [tuple(range(n)), tuple(range(2*n-1,n-1,-1))]
        for j in range(n):
            k = (j+1) % n
            faces.append((j,j+n,k+n,k))
        self.m.mesh(name, verts, faces, mat)

    def along_x(self, name, section_yz, x0, x1, mat):
        # A CCW section in YZ faces +X. Caps have outward winding for x0 < x1.
        n = len(section_yz)
        verts = [self.p(x, y, z) for x in (x0, x1) for y, z in section_yz]
        faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
        for j in range(n):
            k = (j + 1) % n
            faces.append((j, k, k + n, j + n))
        self.m.mesh(name, verts, faces, mat)


def _seats(f):
    # 2026-12-20 field photos (#1-#4) confirm a 6-tier rainbow east stand
    # flanked by south and north terracotta-tile utility rooms, with 4 grey
    # half-step aisles, chamfered seat caps and a wide purple top walkway deck.
    front = -2.24
    y_min, y_max = -36.0, 36.0
    kerb_w = 0.46
    kerb_top = 0.34
    tier_x0 = front + kerb_w  # -1.78
    depth, rise = 0.62, 0.36
    # 5 stepped rainbow tiers (front-to-back) rising to top purple walkway deck.
    tier_colors = ("#E07B24", "#E3B935", "#369E58", "#3190D4", "#325EB8")
    tier_caps = ("#EA8A33", "#EAC448", "#42AC64", "#409DE0", "#3F6BC6")
    rear = tier_x0 + len(tier_colors) * depth  # +1.32
    deck_back = 2.55
    deck_z = 2.38
    aisle_w = 1.44
    aisle_ys = (-25.0, -7.0, 11.0, 29.0)
    bays = []
    cur = y_min
    for ay in aisle_ys:
        bays.append((cur, ay - aisle_w * 0.5))
        cur = ay + aisle_w * 0.5
    bays.append((cur, y_max))

    for y0, y1 in bays:
        span_full = y1 - y0
        n_seg = max(2, round(span_full / 4.2))
        seg_len = span_full / n_seg
        for s_idx in range(n_seg):
            ya = y0 + s_idx * seg_len + 0.006
            yb = y0 + (s_idx + 1) * seg_len - 0.006
            cy = 0.5 * (ya + yb)
            sw = yb - ya
            # Front concrete drainage toe strip seated below datum.
            f.box("看台 · 前沿排水趾", (front + 0.03, cy, -0.07), (0.06, sw, 0.22), "#9A9890")
            # Front red-brown base kerb with expansion joints.
            f.box("看台 · 红棕基座", (front + kerb_w * 0.5, cy, 0.5 * (kerb_top - 0.18)),
                  (kerb_w - 0.004, sw, kerb_top + 0.18), "#B34B38")
            if s_idx < n_seg - 1:
                jy = y0 + (s_idx + 1) * seg_len
                f.box("看台 · 基座分缝", (front + kerb_w * 0.5, jy, 0.5 * (kerb_top - 0.10)),
                      (kerb_w + 0.004, 0.014, kerb_top + 0.08), "#8D3B2C")
            for j, (col, cap_col) in enumerate(zip(tier_colors, tier_caps)):
                x = tier_x0 + j * depth
                z = kerb_top + (j + 1) * rise
                # Solid concrete tier riser body.
                f.box("看台 · 彩虹阶体", (x + depth * 0.5, cy, 0.5 * ((z - 0.065) - 0.20)),
                      (depth - 0.004, sw, (z - 0.065) + 0.20), col)
                # Chamfered overhanging seat cap (5-point profile matching repo stand craft).
                prof = [
                    (x - 0.016, z - 0.065),
                    (x + depth - 0.004, z - 0.065),
                    (x + depth - 0.004, z),
                    (x + 0.006, z),
                    (x - 0.016, z - 0.022),
                ]
                f.along_y("看台 · 彩虹倒角坐面", prof, ya, yb, cap_col)

    # 4 grey concrete stair aisles with 12 half-steps and side stringers.
    half_steps = 12
    step_dx = (rear - (front + 0.06)) / half_steps
    for ay in aisle_ys:
        w = aisle_w - 0.044
        for side in (-1, 1):
            f.box("看台 · 踏道边收口", (0.5 * (front + rear), ay + side * (aisle_w * 0.5 - 0.012), 0.10),
                  (rear - front, 0.022, 0.42), "#686D70")
        for j in range(half_steps):
            x = front + 0.06 + (j + 0.5) * step_dx
            z = 0.18 + (j + 1) * ((2.34 - 0.18) / half_steps)
            f.box("看台 · 水泥半级踏道", (x, ay, 0.5 * ((z - 0.05) - 0.18)),
                  (step_dx - 0.004, w, (z - 0.05) + 0.18), "#7D8285")
            f.box("看台 · 混凝土踏面", (x - 0.005, ay, z - 0.025),
                  (step_dx + 0.008, w, 0.05), "#525C62")
            f.box("看台 · 防滑压条", (x - step_dx * 0.40, ay, z + 0.004),
                  (0.030, w - 0.06, 0.008), "#9CA2A4")

    # Solid slope-hugging embankment backing behind the stepped tiers (no concrete piers).
    emb_prof = [
        (rear, -0.20),
        (deck_back, -0.20),
        (deck_back, deck_z - 0.06),
        (rear, deck_z - 0.06),
    ]
    f.along_y("看台 · 坡体护坡", emb_prof, y_min, y_max, "#667258")

    # Top purple walkway deck (18 x 4 m expansion panels) with clean rear coping lip.
    panels = 18
    pw = (y_max - y_min) / panels
    for j in range(panels):
        cy = y_min + (j + 0.5) * pw
        # Stop purple walkway surface behind the rear coping edge.
        f.box("看台 · 顶部紫走道", (0.5 * (rear + (deck_back - 0.12)), cy, deck_z - 0.03),
              ((deck_back - 0.12) - rear - 0.004, pw - 0.014, 0.06), "#6D59A8")
        # Low natural edge coping so zero purple shows on the east slope side.
        f.box("看台 · 后沿收边", (deck_back - 0.06, cy, deck_z - 0.03),
              (0.12, pw - 0.016, 0.06), ("#98988E", "#94958B", "#9A9A91")[j % 3])
        if j < panels - 1:
            jy = y_min + (j + 1) * pw
            f.box("看台 · 紫走道分缝", (0.5 * (rear + (deck_back - 0.12)), jy, deck_z - 0.006),
                  ((deck_back - 0.12) - rear - 0.02, 0.014, 0.014), "#564688")

    # Recessed concrete-curbed tree wells seen on top purple walkway (130653.jpg).
    for ty in (-18.5, 21.5):
        f.box("看台 · 树池土壤", (1.92, ty, deck_z + 0.010), (0.76, 0.92, 0.022), "#5A4A3E")
        for dx, dy, w, d in ((0, -0.49, 0.92, 0.08), (0, 0.49, 0.92, 0.08),
                             (-0.42, 0, 0.08, 0.90), (0.42, 0, 0.08, 0.90)):
            f.box("看台 · 树池围沿", (1.92 + dx, ty + dy, deck_z + 0.055), (w, d, 0.11), "#9A968E")

    # Purple front fascia lip flush with the walkway surface.
    f.box("看台 · 紫走道前沿", (rear - 0.02, 0.0, 2.26), (0.04, y_max - y_min, 0.24), "#6D59A8")
    # Low kerb coping flush to the embankment carrying the green diamond-mesh fence.
    fence_x = deck_back - 0.117
    fence_z = deck_z + 0.07
    f.box("看台 · 栏下压顶", (fence_x, 0.0, deck_z + 0.035), (0.18, y_max - y_min, 0.07), "#9C9C92")
    return fence_x, fence_z, deck_z


def _mesh_fence(f, x, top):
    # Dark green diamond chain-link barrier along the rear walkway (y in [-36, +36]).
    post_mat, link_mat = "#30705D", "#355F50"
    span, count = 4.0, 18
    y0 = -36.0
    for i in range(count + 1):
        y = y0 + i * span
        f.tube("看台 · 绿网柱", (x, y, top), (x, y, top + 1.114), 0.032, post_mat)
        f.tube("看台 · 柱帽", (x, y, top + 1.114), (x, y, top + 1.146), 0.04, "#628572")
        f.box("看台 · 柱脚", (x, y, top + 0.018), (0.138, 0.139, 0.036), "#466355")
    for z, radius in ((0.094, 0.017), (1.08, 0.032)):
        f.tube("看台 · 绿网横管", (x, y0 - 0.034, top + z), (x, -y0 + 0.034, top + z), radius, post_mat)
    for i in range(count):
        y = y0 + i * span
        for side in (1, -1):
            for j in range(-4, 16):
                a, b = max(0.025, j * 0.25), min(span - 0.025, j * 0.25 + 1.0)
                if b - a < 0.04:
                    continue
                lo, hi = a - j * 0.25, b - j * 0.25
                t, u = (0.094 + 0.986 * lo, 0.094 + 0.986 * hi) if side > 0 else (1.08 - 0.986 * lo, 1.08 - 0.986 * hi)
                f.beam("看台 · 金属菱形编网", (x + 0.006 * side, y + a, top + t),
                       (x + 0.006 * side, y + b, top + u), 0.012, 0.010, link_mat)


def _screen(f, deck, y_center=5.0):
    # Field photos (130819, 130941, 131142) show a dark charcoal unlettered LED
    # screen on twin round pillars positioned slightly north of stand centre.
    x = 1.94
    width, height, depth = 8.16, 3.87, 0.76
    bottom = deck + 2.065
    dark, inset = "#2B333B", "#2F3942"
    for s in (-1, 1):
        y = y_center + s * 2.55
        f.box("大屏 · 锚台", (x, y, deck + 0.082), (0.66, 0.72, 0.164), "#AFAAA0")
        f.tube("大屏 · 柱底板", (x, y, deck + 0.164), (x, y, deck + 0.218), 0.305, dark, 14)
        f.tube("大屏 · 圆钢柱", (x, y, deck + 0.218), (x, y, bottom - 0.096), 0.216, inset, 16)
        for sign in (-1, 1):
            f.beam("大屏 · 肋撑", (x, y + sign * 0.109, bottom - 0.57),
                   (x, y + sign * 0.548, bottom - 0.069), 0.094, 0.104, dark)
    f.box("大屏 · 底架", (x, y_center, bottom - 0.057), (0.58, width - 0.46, 0.114), dark)
    z = bottom + 0.5 * height
    f.box("大屏 · 箱体", (x, y_center, z), (depth, width, height), dark)
    # Stepped front bezel framing the recessed display face.
    for sy in (-1, 1):
        f.box("大屏 · 前框竖边", (x - 0.415, y_center + sy * (width * 0.5 - 0.06), z),
              (0.072, 0.12, height), "#3A434B")
    for sz in (-1, 1):
        f.box("大屏 · 前框横边", (x - 0.415, y_center, z + sz * (height * 0.5 - 0.06)),
              (0.072, width - 0.24, 0.12), "#3A434B")
    f.box("大屏 · 收边", (x - 0.392, y_center, z), (0.030, width - 0.20, height - 0.20), "#404850")
    f.box("大屏 · 朝场面板", (x - 0.408, y_center, z), (0.022, width - 0.28, height - 0.28), "#4D5359")
    f.box("大屏 · 顶部滴边", (x, y_center, bottom + height + 0.022), (0.875, width + 0.095, 0.044), "#464E54")
    # No source image of the reverse. Restrict inferred detailing to panel
    # seams, maintenance doors, hinges and a narrow set of ventilation slots.
    for j in range(8):
        y = y_center + (j - 3.5) * 0.984
        f.box("大屏 · 金属背板", (x + 0.398, y, z), (0.036, 0.955, height - 0.247), inset)
        for u in (-1, 1):
            f.box("大屏 · 金属背板合页", (x + 0.432, y - 0.421, z + 0.906 * u),
                  (0.032, 0.046, 0.18), "#828E92")
        for k in range(5):
            f.box("大屏 · 下散热格栅", (x + 0.426, y, bottom + 0.372 + 0.065 * k),
                  (0.026, 0.623, 0.027), "#24323A")


def _ball_finial(f, px, py, z_top, mat="#D6DBDE"):
    """Compact stacked octagonal sphere cap matching stainless railing finials."""
    f.tube("附房 · 栏柱球座", (px, py, z_top), (px, py, z_top + 0.018), 0.030, mat, 8)
    f.tube("附房 · 栏柱顶球", (px, py, z_top + 0.018), (px, py, z_top + 0.056), 0.044, mat, 8)
    f.tube("附房 · 栏柱球冠", (px, py, z_top + 0.056), (px, py, z_top + 0.078), 0.026, mat, 8)


def _rail_segment(f, x0, y0, x1, y1, z0, height=1.05, spacing=0.25,
                  post_z0=None, bot_z=None, start_post=True, end_post=True):
    """Architectural tubular stainless-steel roof railing with ball-topped posts."""
    steel = "#C5CACD"
    dx, dy = x1 - x0, y1 - y0
    length = (dx * dx + dy * dy) ** 0.5
    if length < 0.15:
        return
    pz0 = z0 if post_z0 is None else post_z0
    z_top = z0 + height
    z_bot = (z0 + 0.14) if bot_z is None else bot_z
    # Top and bottom cylindrical horizontal rails.
    f.tube("附房 · 不锈钢扶手", (x0, y0, z_top), (x1, y1, z_top), 0.024, steel, 8)
    f.tube("附房 · 不锈钢底杆", (x0, y0, z_bot), (x1, y1, z_bot), 0.017, steel, 6)
    # Main tubular posts with square base flanges and spherical ball finials.
    n_post = max(1, round(length / 2.4))
    for i in range(n_post + 1):
        if i == 0 and not start_post:
            continue
        if i == n_post and not end_post:
            continue
        t = i / n_post
        px, py = x0 + dx * t, y0 + dy * t
        f.box("附房 · 栏柱法兰", (px, py, pz0 + 0.010), (0.092, 0.092, 0.020), "#AEB4B8")
        f.tube("附房 · 不锈钢栏柱", (px, py, pz0 + 0.020), (px, py, z_top), 0.024, steel, 8)
        _ball_finial(f, px, py, z_top)
    # Dense vertical balusters.
    n_bal = max(1, int(length / spacing))
    for i in range(1, n_bal):
        t = i / n_bal
        px, py = x0 + dx * t, y0 + dy * t
        # Skip baluster overlapping a main post.
        if any(abs(t - j / n_post) * length < 0.08 for j in range(n_post + 1)):
            continue
        f.tube("附房 · 不锈钢竖栏", (px, py, z_bot), (px, py, z_top), 0.010, steel, 6)


def _ac_unit(f, x, y, z0, face_x=True):
    """Detailed split-system AC outdoor unit with fan shroud, grille bars & pipe."""
    body, grille, shroud = "#D8DAD8", "#8B9194", "#2E3538"
    w, d, h = (0.34, 0.84, 0.64) if face_x else (0.84, 0.34, 0.64)
    cz = z0 + h * 0.5 + 0.06
    f.box("附房 · 空调外机", (x, y, cz), (w, d, h), body)
    f.box("附房 · 空调顶盖", (x, y, z0 + h + 0.072), (w + 0.022, d + 0.022, 0.024), "#C6CAC8")
    if face_x:
        fx = x - w * 0.5 - 0.008
        f.box("附房 · 空调风腔", (fx, y - 0.12, cz), (0.016, 0.44, 0.44), shroud)
        for k in (-0.15, -0.075, 0.0, 0.075, 0.15):
            f.box("附房 · 空调格栅", (fx - 0.010, y - 0.12, cz + k), (0.010, 0.43, 0.012), grille)
        # Side louver vents & refrigerant pipe descending to slab.
        f.box("附房 · 空调侧百叶", (x + 0.04, y + d * 0.5 + 0.006, cz), (0.18, 0.012, 0.46), "#B6BCBC")
        f.tube("附房 · 冷媒管", (x + 0.08, y + d * 0.5 + 0.05, z0 + 0.30),
               (x + 0.08, y + d * 0.5 + 0.05, z0), 0.018, "#8E9496", 6)
    else:
        fy = y - d * 0.5 - 0.008
        f.box("附房 · 空调风腔", (x - 0.12, fy, cz), (0.44, 0.016, 0.44), shroud)
        for k in (-0.15, -0.075, 0.0, 0.075, 0.15):
            f.box("附房 · 空调格栅", (x - 0.12, fy - 0.010, cz + k), (0.43, 0.010, 0.012), grille)
        f.box("附房 · 空调侧百叶", (x + w * 0.5 + 0.006, y + 0.04, cz), (0.012, 0.18, 0.46), "#B6BCBC")
        f.tube("附房 · 冷媒管", (x + w * 0.5 + 0.05, y + 0.08, z0 + 0.30),
               (x + w * 0.5 + 0.05, y + 0.08, z0), 0.018, "#8E9496", 6)
    for s in (-1, 1):
        ox, oy = (0, s * 0.28) if face_x else (s * 0.28, 0)
        f.box("附房 · 空调垫脚", (x + ox, y + oy, z0 + 0.03),
              (0.32 if face_x else 0.12, 0.12 if face_x else 0.32, 0.06), "#5A5F61")


def _cut_west_wall(f, x_w, y0, y1, z0, z1, gaps, tile, mortar):
    """Build a real 0.20 m thick tiled west wall cut open around (ya, yb, za, zb) gaps."""
    wall_t = 0.20
    wx = x_w + wall_t * 0.5

    def panel(ya, yb, za, zb):
        if yb - ya < 0.015 or zb - za < 0.015:
            return
        f.box("附房 · 橙砖面", (wx, 0.5 * (ya + yb), 0.5 * (za + zb)),
              (wall_t, yb - ya, zb - za), tile)
        # Horizontal terracotta tile courses every 0.30 m.
        k = 1
        while z0 + k * 0.30 < z1:
            zc = z0 + k * 0.30
            if za + 0.012 < zc < zb - 0.012:
                f.box("附房 · 橙砖横缝", (x_w - 0.004, 0.5 * (ya + yb), zc),
                      (0.008, yb - ya, 0.010), mortar)
            k += 1
        # Vertical terracotta tile seams every 0.60 m.
        j = 1
        while y0 + j * 0.60 < y1:
            yc = y0 + j * 0.60
            if ya + 0.012 < yc < yb - 0.012:
                f.box("附房 · 橙砖竖缝", (x_w - 0.004, yc, 0.5 * (za + zb)),
                      (0.008, 0.010, zb - za), mortar)
            j += 1

    # Gaps must be non-overlapping and sorted by ya.
    cur_y = y0
    for ya, yb, za, zb in sorted(gaps, key=lambda g: g[0]):
        panel(cur_y, ya, z0, z1)
        panel(ya, yb, z0, za)
        panel(ya, yb, zb, z1)
        cur_y = yb
    panel(cur_y, y1, z0, z1)


def _recessed_door(f, x_w, y0, y1, z0, z1, leaf_col):
    """4-sided outer frame with real 0.14 m deep recessed door leaf, kickplate & handle."""
    yc = 0.5 * (y0 + y1)
    zc = 0.5 * (z0 + z1)
    w, h = y1 - y0, z1 - z0
    ft = 0.055
    frame_mat = "#DCDAD4"
    # Outer 4-sided perimeter frame inside wall reveal.
    for sy in (-1, 1):
        f.box("附房 · 门框竖料", (x_w + 0.055, yc + sy * (w * 0.5 - ft * 0.5), zc), (0.11, ft, h), frame_mat)
    f.box("附房 · 门框上楣", (x_w + 0.055, yc, z1 - ft * 0.5), (0.11, w - 2 * ft, ft), frame_mat)
    # Stone threshold projecting slightly into apron.
    f.box("附房 · 门槛石", (x_w + 0.06, yc, z0 + 0.025), (0.28, w + 0.08, 0.05), "#A9A59B")
    # Recessed dark backing + door leaf sitting 0.11 m behind the facade.
    f.box("附房 · 门内暗面", (x_w + 0.185, yc, zc), (0.03, w - 0.04, h - 0.04), "#2B3133")
    f.box("附房 · 凹进门扇", (x_w + 0.13, yc, zc + 0.01), (0.045, w - 2 * ft - 0.01, h - ft - 0.055), leaf_col)
    # Bottom stainless kickplate & lever handle.
    f.box("附房 · 门踢脚板", (x_w + 0.104, yc, z0 + 0.18), (0.008, w - 2 * ft - 0.04, 0.24), "#9EA3A6")
    hx = x_w + 0.095
    hy = y1 - 0.18
    f.box("附房 · 门拉手座", (hx, hy, z0 + 0.98), (0.016, 0.036, 0.14), "#C5CACD")
    f.tube("附房 · 门拉手", (hx - 0.028, hy, z0 + 0.92), (hx - 0.028, hy, z0 + 1.04), 0.011, "#D6DBDE", 6)


def _recessed_window(f, x_w, y0, y1, z0, z1, panes=3):
    """Real recessed horizontal window with projecting sill, aluminum frame & dark cavity."""
    yc = 0.5 * (y0 + y1)
    zc = 0.5 * (z0 + z1)
    w, h = y1 - y0, z1 - z0
    ft = 0.045
    frame_mat = "#D5D8D6"
    # Projecting weathered concrete sill.
    f.box("附房 · 窗台板", (x_w + 0.075, yc, z0 + 0.02), (0.24, w + 0.10, 0.045), "#BDBAB0")
    # 4-sided aluminum outer frame.
    for sy in (-1, 1):
        f.box("附房 · 窗框竖料", (x_w + 0.06, yc + sy * (w * 0.5 - ft * 0.5), zc + 0.01), (0.10, ft, h - 0.02), frame_mat)
    f.box("附房 · 窗框上楣", (x_w + 0.06, yc, z1 - ft * 0.5), (0.10, w - 2 * ft, ft), frame_mat)
    # Dark interior backing + recessed blue-grey glazing.
    f.box("附房 · 窗内暗腔", (x_w + 0.185, yc, zc), (0.03, w - 0.02, h - 0.02), "#252D30")
    f.box("附房 · 凹进窗玻", (x_w + 0.135, yc, zc + 0.01), (0.024, w - 2 * ft, h - ft - 0.045), "#4A6268")
    # Mullions dividing the window into panes.
    for k in range(1, panes):
        my = y0 + w * k / panes
        f.box("附房 · 窗竖梃", (x_w + 0.105, my, zc + 0.01), (0.045, 0.036, h - ft - 0.04), frame_mat)


def _curved_awning(f, x_w, y0, y1, z_base, color="#D8D7D0"):
    """Full-width pale curved polycarbonate rain awning along south room west facade."""
    segs = 5
    proj = 0.20  # stays >= -2.22 so track margin remains safe
    for s in range(segs):
        t0, t1 = s / segs, (s + 1) / segs
        x0 = x_w - proj * t0
        x1 = x_w - proj * t1
        z0 = z_base - 0.02 - 0.12 * (t0 ** 1.5)
        z1 = z_base - 0.02 - 0.12 * (t1 ** 1.5)
        f.beam("附房 · 弧形雨棚", (x0, 0.5 * (y0 + y1), z0), (x1, 0.5 * (y0 + y1), z1),
               y1 - y0, 0.024, color)
    f.box("附房 · 雨棚前沿", (x_w - proj, 0.5 * (y0 + y1), z_base - 0.145),
          (0.026, y1 - y0, 0.036), "#9E9D96")
    n_brk = max(2, round((y1 - y0) / 1.8) + 1)
    for k in range(n_brk):
        by = y0 + 0.12 + (y1 - y0 - 0.24) * k / (n_brk - 1)
        f.beam("附房 · 雨棚支架", (x_w - 0.01, by, z_base - 0.20),
               (x_w - proj + 0.02, by, z_base - 0.13), 0.026, 0.030, "#757A7B")


def _barred_window(f, x_w, y0, y1, z0, z1):
    """Small frosted restroom window with exterior thin security grille (131144.jpg)."""
    yc = 0.5 * (y0 + y1)
    zc = 0.5 * (z0 + z1)
    w, h = y1 - y0, z1 - z0
    ft = 0.036
    frame_mat = "#D5D8D6"
    for sy in (-1, 1):
        f.box("附房 · 窗框竖料", (x_w + 0.055, yc + sy * (w * 0.5 - ft * 0.5), zc), (0.11, ft, h), frame_mat)
    for sz in (-1, 1):
        f.box("附房 · 窗框横料", (x_w + 0.055, yc, zc + sz * (h * 0.5 - ft * 0.5)), (0.11, w - 2 * ft, ft), frame_mat)
    # Recessed frosted glass backed by dark interior cavity.
    f.box("附房 · 窗内暗腔", (x_w + 0.185, yc, zc), (0.03, w - 0.02, h - 0.02), "#3A464A")
    f.box("附房 · 磨砂窗玻", (x_w + 0.13, yc, zc), (0.024, w - 2 * ft, h - 2 * ft), "#8A969A")
    # Exterior grille: 6 horizontal bars + 1 central vertical bar.
    bar_mat = "#B5B9BA"
    for k in range(6):
        bz = z0 + ft + (h - 2 * ft) * (k + 0.5) / 6.0
        f.box("附房 · 防盗横栏", (x_w + 0.025, yc, bz), (0.012, w - 2 * ft, 0.012), bar_mat)
    f.box("附房 · 防盗竖栏", (x_w + 0.020, yc, zc), (0.012, 0.012, h - 2 * ft), bar_mat)


def _toilet_vestibule(f, x_w, y0, y1, z0, z1, depth=1.50):
    """Deep open white-walled public restroom vestibule: left (north) men's, right (south) women's."""
    yc = 0.5 * (y0 + y1)
    zc = 0.5 * (z0 + z1)
    w, h = y1 - y0, z1 - z0
    plaster = "#DCDCD6"
    x_back = x_w + depth
    # Vestibule floor (seated flush with opening bottom z0), ceiling, and privacy back wall.
    f.box("附房 · 门厅地坪", (x_w + depth * 0.5, yc, z0 - 0.04), (depth + 0.06, w + 0.02, 0.08), "#8E8C84")
    f.box("附房 · 门厅内顶", (x_w + depth * 0.5, yc, z1 - 0.025), (depth, w, 0.05), plaster)
    f.box("附房 · 门厅背墙", (x_back - 0.02, yc, zc), (0.04, w, h), plaster)
    # Small framed notice board on the southern half of the privacy back wall.
    f.box("附房 · 门厅公告框", (x_back - 0.048, y0 + 0.42, 1.48), (0.016, 0.34, 0.44), "#464C4E")
    f.box("附房 · 门厅公告面", (x_back - 0.058, y0 + 0.42, 1.48), (0.008, 0.28, 0.38), "#DCDCD4")

    # Side inner doorway opening parameters (x in [d_x0, d_x1], z in [z0, d_z1]).
    d_x0, d_x1, d_z1 = x_w + 0.50, x_w + 1.30, 1.98
    d_xc, d_w, d_h = 0.5 * (d_x0 + d_x1), d_x1 - d_x0, d_z1 - z0
    d_zc = 0.5 * (z0 + d_z1)
    # North (+Y, left when facing east) = Men's (blue); South (-Y, right) = Women's (red).
    for side, y_wall, sign_col, has_sink in ((1, y1, "#264C78", True), (-1, y0, "#8F3438", False)):
        # Place plaster side walls strictly INSIDE [y0, y1] so they never Z-fight with wall flanks.
        py = y_wall - side * 0.020
        f.box("附房 · 门厅侧墙", (0.5 * (x_w + d_x0), py, zc), (d_x0 - x_w, 0.04, h), plaster)
        f.box("附房 · 门厅侧墙", (0.5 * (d_x1 + x_back), py, zc), (x_back - d_x1, 0.04, h), plaster)
        f.box("附房 · 门厅侧墙", (d_xc, py, 0.5 * (d_z1 + z1)), (d_w, 0.04, z1 - d_z1), plaster)
        # Inner doorway frame strips sitting cleanly inside the side wall reveal.
        frame_mat = "#9AA0A2"
        for fx in (d_x0 + 0.025, d_x1 - 0.025):
            f.box("附房 · 内门框", (fx, y_wall + side * 0.005, d_zc), (0.05, 0.09, d_h), frame_mat)
        f.box("附房 · 内门楣", (d_xc, y_wall + side * 0.005, d_z1 - 0.025), (d_w - 0.10, 0.09, 0.05), frame_mat)
        # Dark recessed interior cavity (0.28 m deep pocket carved in _end_room) + matching floor.
        f.box("附房 · 厕内暗地", (d_xc, y_wall + side * 0.15, z0 - 0.04), (d_w, 0.30, 0.08), "#5E605C")
        f.box("附房 · 厕内暗腔背", (d_xc, y_wall + side * 0.28, d_zc), (d_w, 0.04, d_h), "#202629")
        for fx in (d_x0, d_x1):
            f.box("附房 · 厕内暗腔侧", (fx, y_wall + side * 0.15, d_zc), (0.03, 0.26, d_h), "#262C30")
        f.box("附房 · 厕内暗腔顶", (d_xc, y_wall + side * 0.15, d_z1), (d_w, 0.26, 0.03), "#262C30")
        # Men's (blue) / Women's (red) plaque mounted cleanly on the inner plaster face.
        f.box("附房 · 男女标识牌", (d_xc, y_wall - side * 0.050, d_z1 + 0.09), (0.28, 0.020, 0.11), sign_col)
        # Subtle grey washbasin shelf glimpsed inside the left (men's) doorway in 131144.jpg.
        if has_sink:
            f.box("附房 · 洗手台面", (d_xc - 0.06, y_wall + side * 0.16, 0.84), (0.52, 0.16, 0.06), "#9E9D96")


def _downpipe(f, x, y, z0, z1, wall_top=2.25):
    pipe_mat, clamp_mat = "#B5B8B4", "#7E8380"
    f.tube("附房 · 落水管", (x, y, z0), (x, y, z1), 0.042, pipe_mat, 8)
    for z in (z0 + 0.45, z0 + 1.25, min(z1 - 0.25, wall_top - 0.20)):
        f.box("附房 · 管卡", (x + 0.028, y, z), (0.09, 0.11, 0.030), clamp_mat)


def _solid_south_stair(f, y_out, stair_end, deck_z, tile, plinth, mortar):
    """Solid terracotta-tiled two-flight south staircase with mid-landing (131052.jpg)."""
    y_land0 = -45.4  # upper flight: [-44.2 .. -45.4]
    y_land1 = -46.2  # mid-landing:  [-45.4 .. -46.2] at z = 1.18
    z_mid = 1.18
    x_w = -2.02
    x_e = -0.78
    cx = 0.5 * (x_w + x_e)
    w = x_e - x_w
    # Upper flight (5 steps from deck_z down to z_mid), mid-landing, lower flight (5 steps down to 0).
    up_n = 5
    up_dy = abs(y_land0 - y_out) / up_n
    for j in range(up_n):
        zt = deck_z - (deck_z - z_mid) * (j + 0.5) / up_n
        sy = y_out - (j + 0.5) * up_dy
        # Solid terracotta base block seated below datum (no open gap underneath).
        f.box("附房 · 楼梯实心台体", (cx, sy, 0.5 * ((zt - 0.028) - 0.18)), (w, up_dy - 0.002, (zt - 0.028) + 0.18), tile)
        f.box("附房 · 楼梯踏面", (cx + 0.04, sy, zt - 0.014), (w - 0.08, up_dy - 0.004, 0.028), "#A8A49B")

    # Flat mid-landing solid masonry block.
    l_cy = 0.5 * (y_land0 + y_land1)
    l_len = abs(y_land1 - y_land0)
    f.box("附房 · 休息平台台体", (cx, l_cy, 0.5 * ((z_mid - 0.028) - 0.18)), (w, l_len - 0.002, (z_mid - 0.028) + 0.18), tile)
    f.box("附房 · 休息平台面", (cx + 0.04, l_cy, z_mid - 0.014), (w - 0.08, l_len - 0.004, 0.028), "#A8A49B")

    lo_n = 5
    lo_dy = abs(stair_end - y_land1) / lo_n
    for j in range(lo_n):
        zt = z_mid * (1.0 - (j + 0.5) / lo_n)
        sy = y_land1 - (j + 0.5) * lo_dy
        f.box("附房 · 楼梯实心台体", (cx, sy, 0.5 * ((zt - 0.028) - 0.18)), (w, lo_dy - 0.002, (zt - 0.028) + 0.18), tile)
        f.box("附房 · 楼梯踏面", (cx + 0.04, sy, zt - 0.014), (w - 0.08, lo_dy - 0.004, 0.028), "#A8A49B")

    # Plinth band & mortar seam along the solid west side face.
    full_len = abs(stair_end - y_out)
    f.box("附房 · 楼梯勒脚", (x_w - 0.01, 0.5 * (y_out + stair_end), 0.02), (0.04, full_len, 0.36), plinth)
    for k, zc in enumerate((0.52, 0.82, 1.12)):
        ya = y_out - (full_len * (0.92 if k == 0 else 0.72 if k == 1 else 0.42))
        f.box("附房 · 楼梯砖缝", (x_w - 0.004, 0.5 * (y_out + ya), zc), (0.008, abs(y_out - ya), 0.010), mortar)

    # Stainless-steel tubular railings following upper slope -> flat landing -> lower slope.
    steel = "#C5CACD"
    h_rail = 1.05
    nodes = [
        (y_out + 0.08, deck_z),
        (y_out, deck_z),
        (y_land0, z_mid + 0.04),
        (y_land1, z_mid + 0.04),
        (stair_end, 0.04),
    ]
    for rx in (x_w + 0.06, x_e - 0.04):
        for (ya, za), (yb, zb) in zip(nodes, nodes[1:]):
            f.tube("附房 · 楼梯扶手", (rx, ya, za + h_rail), (rx, yb, zb + h_rail), 0.022, steel, 8)
            f.tube("附房 · 楼梯底杆", (rx, ya, za + 0.14), (rx, yb, zb + 0.14), 0.014, steel, 6)
            # Intermediate vertical balusters inside each segment.
            seg_len = abs(yb - ya)
            if seg_len < 0.15:
                continue
            n_b = max(2, int(seg_len / 0.25))
            for i in range(1, n_b):
                t = i / n_b
                py = ya + (yb - ya) * t
                pz = za + (zb - za) * t
                f.tube("附房 · 楼梯竖栏", (rx, py, pz + 0.14), (rx, py, pz + h_rail), 0.010, steel, 6)
        for py, pz in nodes[2:]:
            f.tube("附房 · 楼梯栏柱", (rx, py, pz), (rx, py, pz + h_rail), 0.020, steel, 8)
            _ball_finial(f, rx, py, pz + h_rail)


def _hollow_north_stair(f, y_wall, stair_end, deck_z, tile):
    """Single-flight north restroom stair with open triangular hollow (2026-12-20 photo)."""
    x_w = -2.02
    x_e = -0.78
    cx = 0.5 * (x_w + x_e)
    w = x_e - x_w
    # Inclined terracotta waist slab extruded along X leaving dark hollow underneath.
    sec_yz = [
        (y_wall, deck_z - 0.50),
        (stair_end, -0.18),
        (stair_end, 0.24),
        (y_wall, deck_z - 0.02),
    ]
    f.along_x("附房 · 北梯斜梁", sec_yz, x_w, x_e, tile)

    # 10 concrete treads descending north from roof deck (y_wall) to ground (stair_end).
    n_steps = 10
    dy = (stair_end - y_wall) / n_steps
    for j in range(n_steps):
        t = (j + 0.5) / n_steps
        t_s = j / n_steps
        zt = deck_z * (1.0 - t)
        sy = y_wall + t * (stair_end - y_wall)
        # Check soffit at south/higher edge so neither end of the tread pokes below the waist slab.
        slab_bot_s = (deck_z - 0.50) * (1.0 - t_s) + (-0.18) * t_s
        bot = slab_bot_s + 0.04
        f.box("附房 · 楼梯踏面", (cx, sy, 0.5 * (zt + bot)), (w - 0.10, dy - 0.004, zt - bot), "#A8A49B")

    # Stainless-steel tubular balustrades meeting the north roof railing smoothly.
    steel = "#C5CACD"
    h_rail = 1.05
    y_top, z_top = y_wall - 0.08, deck_z
    y_edge = y_wall
    y_bot, z_bot = stair_end, 0.24
    y_mid, z_mid = 0.5 * (y_edge + y_bot), 0.5 * (z_top + z_bot)
    for rx in (x_w + 0.06, x_e - 0.04):
        f.tube("附房 · 楼梯扶手", (rx, y_top, z_top + h_rail), (rx, y_edge, z_top + h_rail), 0.022, steel, 8)
        f.tube("附房 · 楼梯底杆", (rx, y_top, z_top + 0.14), (rx, y_edge, z_top + 0.14), 0.014, steel, 6)
        f.tube("附房 · 楼梯扶手", (rx, y_edge, z_top + h_rail), (rx, y_bot, z_bot + h_rail), 0.022, steel, 8)
        f.tube("附房 · 楼梯底杆", (rx, y_edge, z_top + 0.14), (rx, y_bot, z_bot + 0.14), 0.014, steel, 6)
        n_b = max(2, int(abs(y_bot - y_edge) / 0.24))
        for i in range(1, n_b):
            t = i / n_b
            py = y_edge + (y_bot - y_edge) * t
            pz = z_top + (z_bot - z_top) * t
            f.tube("附房 · 楼梯竖栏", (rx, py, pz + 0.14), (rx, py, pz + h_rail), 0.010, steel, 6)
        for py, pz in ((y_mid, z_mid), (y_bot, z_bot)):
            f.tube("附房 · 楼梯栏柱", (rx, py, pz), (rx, py, pz + h_rail), 0.020, steel, 8)
            _ball_finial(f, rx, py, pz + h_rail)


def _end_room(f, side, deck_z):
    # South (-1) and north (+1) orange-tile flat-roof utility rooms updated from
    # 2026-12-20 high-res photo crops (130645, 130648, 130821, 131052, 131144)
    # and north restroom stair supplement photo.
    tile, plinth, mortar = "#C7784F", "#9E5D3D", "#A9603E"
    roof_mat, canopy_mat = "#C4C0B6", "#D6D2C8"
    if side < 0:
        y_in, y_out = -36.0, -44.2
        x_e = 2.46
        stair_end = -47.4
        gaps = [(-43.64, -42.56, 0.06, 2.12), (-41.35, -39.05, 1.38, 2.08), (-37.79, -36.71, 0.06, 2.12)]
    else:
        y_in, y_out = 36.0, 42.4
        # Keep north restroom east edge <= 2.38 to preserve oblique east-wall margin.
        x_e = 2.38
        stair_end = 46.8  # Single-flight hollow-under stair on north wall.
        # Symmetric openings: south barred window, centered open vestibule, north barred window.
        gaps = [(37.05, 37.65, 1.46, 1.96), (38.45, 39.95, 0.06, 2.18), (40.75, 41.35, 1.46, 1.96)]

    x_w = -2.02
    y_min, y_max = min(y_in, y_out), max(y_in, y_out)
    cy = 0.5 * (y_in + y_out)
    length = abs(y_out - y_in)
    width = x_e - x_w
    cx = 0.5 * (x_w + x_e)
    body_h = deck_z - 0.12 if side < 0 else deck_z - 0.06

    # Solid concrete plinth & front apron seated cleanly below datum.
    if side < 0:
        f.box("附房 · 橙砖勒脚", (cx, cy, 0.02), (width + 0.06, length + 0.04, 0.40), plinth)
        f.box("附房 · 门前散水", (x_w - 0.10, cy, -0.06), (0.20, length + 0.08, 0.20), "#9A9890")
    else:
        # Leave plinth open across BOTH vestibule entry and side doorway pockets.
        for ya, yb in ((y_min - 0.02, 38.15), (40.25, y_max + 0.02)):
            f.box("附房 · 橙砖勒脚", (cx, 0.5 * (ya + yb), 0.02), (width + 0.06, yb - ya, 0.40), plinth)
        for ya, yb in ((38.15, 38.45), (39.95, 40.25)):
            yc_p, w_p = 0.5 * (ya + yb), yb - ya
            f.box("附房 · 橙砖勒脚", (0.5 * ((x_w - 0.03) + (x_w + 0.50)), yc_p, 0.02),
                  ((x_w + 0.50) - (x_w - 0.03), w_p, 0.40), plinth)
            f.box("附房 · 橙砖勒脚", (0.5 * ((x_w + 1.30) + (x_e + 0.03)), yc_p, 0.02),
                  ((x_e + 0.03) - (x_w + 1.30), w_p, 0.40), plinth)
        f.box("附房 · 橙砖勒脚", (0.5 * (-0.52 + x_e + 0.03), 39.20, 0.02), (x_e + 0.03 + 0.52, 1.50, 0.40), plinth)
        f.box("附房 · 门前散水", (x_w - 0.10, cy, -0.06), (0.20, length + 0.08, 0.20), "#9A9890")

    # Backing volume (behind the 0.20 m cut-out west wall) + end walls with horizontal tile courses.
    back_x0 = x_w + 0.20
    if side < 0:
        f.box("附房 · 内衬墙体", (0.5 * (back_x0 + x_e), cy, 0.22 + (body_h - 0.22) * 0.5),
              (x_e - back_x0, length - 0.008, body_h - 0.22), tile)
    else:
        # Split backing solids around the 1.50 m deep vestibule cavity (x in [-1.82, -0.52], y in [38.45, 39.95])
        # and 0.30 m deep side doorway pockets (x in [-1.52, -0.72], y in [38.15..38.45] & [39.95..40.25]).
        zh = body_h - 0.22
        zc_w = 0.22 + zh * 0.5
        # South & north main blocks outside doorway pockets.
        f.box("附房 · 内衬墙体", (0.5 * (back_x0 + x_e), 0.5 * (y_min + 38.15), zc_w),
              (x_e - back_x0, 38.15 - y_min, zh), tile)
        f.box("附房 · 内衬墙体", (0.5 * (back_x0 + x_e), 0.5 * (40.25 + y_max), zc_w),
              (x_e - back_x0, y_max - 40.25, zh), tile)
        # Flanks and headers around each side doorway pocket.
        for ya, yb in ((38.15, 38.45), (39.95, 40.25)):
            yc_p, w_p = 0.5 * (ya + yb), yb - ya
            f.box("附房 · 内衬墙体", (0.5 * (back_x0 + (x_w + 0.50)), yc_p, zc_w),
                  ((x_w + 0.50) - back_x0, w_p, zh), tile)
            f.box("附房 · 内衬墙体", (0.5 * ((x_w + 1.30) + x_e), yc_p, zc_w),
                  (x_e - (x_w + 1.30), w_p, zh), tile)
            f.box("附房 · 内衬墙体", (x_w + 0.90, yc_p, 0.5 * (1.98 + body_h)),
                  (0.80, w_p, body_h - 1.98), tile)
        # East core behind the vestibule back wall (x >= x_w + 1.50).
        f.box("附房 · 内衬墙体", (0.5 * ((x_w + 1.50) + x_e), 39.20, zc_w),
              (x_e - (x_w + 1.50), 1.50, zh), tile)
        # Closed header block above the vestibule ceiling (z in [2.18, body_h]).
        f.box("附房 · 内衬墙体", (0.5 * (back_x0 + (x_w + 1.50)), 39.20, 0.5 * (2.18 + body_h)),
              (1.30, 1.50, body_h - 2.18), tile)

    for k in range(1, 7):
        zc = 0.22 + k * 0.30
        if zc < body_h - 0.04:
            f.box("附房 · 侧墙砖缝", (0.5 * (x_w + x_e), y_out + side * 0.004, zc),
                  (width - 0.04, 0.008, 0.010), mortar)

    # Real 0.20 m thick cut-out terracotta west wall with tile masonry grid.
    _cut_west_wall(f, x_w, y_min, y_max, 0.22, body_h, gaps, tile, mortar)

    if side < 0:
        # Flat grey concrete terrace roof, subtle perimeter curb & pale west overhanging lip.
        f.box("附房 · 平屋面", (cx, cy, deck_z - 0.06), (width + 0.08, length + 0.06, 0.12), roof_mat)
        f.box("附房 · 西侧挑檐", (x_w - 0.10, cy, deck_z - 0.08), (0.20, length + 0.08, 0.16), canopy_mat)
    else:
        # North restroom roof sits flush with orange terracotta walls (no projecting white cornice).
        f.box("附房 · 平屋面", (cx, cy, deck_z - 0.03), (width, length, 0.06), roof_mat)
    # Concrete terrace curb under railing.
    for dx, dy, cw, cd in ((0, -side * (length * 0.5 - 0.06), width, 0.12),
                           (width * 0.5 - 0.05, 0, 0.10, length)):
        f.box("附房 · 屋面泛水", (cx + dx, cy + dy, deck_z + 0.025), (cw, cd, 0.05), "#B5B1A7")

    # Recessed openings & site-specific fixtures confirmed in photo crops.
    if side < 0:
        _recessed_door(f, x_w, -43.64, -42.56, 0.06, 2.12, "#7E746C")
        _recessed_window(f, x_w, -41.35, -39.05, 1.38, 2.08, panes=3)
        _recessed_door(f, x_w, -37.79, -36.71, 0.06, 2.12, "#5E4C42")
        # Red fire hose cabinet with white label plate & vertical conduit.
        f.box("附房 · 消防箱体", (x_w - 0.055, -38.45, 1.38), (0.11, 0.44, 0.60), "#B83B2E")
        f.box("附房 · 消防箱门牌", (x_w - 0.114, -38.45, 1.50), (0.008, 0.28, 0.11), "#ECEAE4")
        f.box("附房 · 消防箱锁扣", (x_w - 0.116, -38.60, 1.36), (0.012, 0.028, 0.06), "#D0D4D6")
        f.tube("附房 · 明装线管", (x_w - 0.02, -38.45, 1.68), (x_w - 0.02, -38.45, body_h), 0.014, "#7B8280", 6)
        # Small dark vent & electrical recess seen in crop_south_room_131052.jpg.
        f.box("附房 · 小排气口", (x_w - 0.016, -38.10, 1.85), (0.032, 0.28, 0.26), "#31373A")
        f.box("附房 · 小电箱", (x_w - 0.022, -41.80, 1.82), (0.044, 0.24, 0.26), "#7D8285")
        # Full-width pale curved polycarbonate awning across the south room west facade.
        _curved_awning(f, x_w, -44.50, -35.95, body_h - 0.02, color="#D8D7D0")
        # Corner downpipe.
        _downpipe(f, x_w - 0.05, -44.08, 0.04, body_h)
        # Relocated AC outdoor units matching 130645.jpg / 130648.jpg:
        # #1 tucked at NW corner; #2 tucked against south railing beside stair gap.
        _ac_unit(f, x_w + 0.30, -36.55, deck_z, face_x=True)
        _ac_unit(f, -0.25, y_out + 0.38, deck_z, face_x=False)
    else:
        # North public restroom matching crop_toilet_131144.jpg / 131142.jpg / 130821.jpg:
        # symmetric frosted barred windows + 1.50 m deep open vestibule (left men / right women).
        _barred_window(f, x_w, 37.05, 37.65, 1.46, 1.96)
        _toilet_vestibule(f, x_w, 38.45, 39.95, 0.06, 2.18, depth=1.50)
        _barred_window(f, x_w, 40.75, 41.35, 1.46, 1.96)
        # Small white electrical box, SW/NW dark recessed slots, tall NW vent/downpipe,
        # and waste bin beside south entrance jamb.
        f.box("附房 · 小配电盒", (x_w - 0.032, 38.05, 1.66), (0.064, 0.18, 0.24), "#E4E3DD")
        f.box("附房 · 小暗槽", (x_w - 0.014, 36.52, 1.92), (0.028, 0.18, 0.26), "#2C3235")
        f.box("附房 · 小暗槽", (x_w - 0.014, 41.82, 2.02), (0.028, 0.18, 0.24), "#2C3235")
        _downpipe(f, x_w - 0.05, 42.26, 0.04, deck_z + 1.25)
        f.box("附房 · 垃圾桶身", (x_w - 0.22, 38.22, 0.32), (0.36, 0.40, 0.62), "#7E8284")
        f.box("附房 · 垃圾桶盖", (x_w - 0.22, 38.22, 0.65), (0.39, 0.43, 0.06), "#5A5F62")

    # Roof perimeter tubular stainless-steel railings.
    y_rail_out = y_out - side * 0.08
    if side < 0:
        _rail_segment(f, x_w + 0.06, -36.18, x_w + 0.06, y_rail_out, deck_z,
                      post_z0=deck_z, bot_z=deck_z + 0.14)
        _rail_segment(f, x_e - 0.06, -36.18, x_e - 0.06, y_rail_out, deck_z,
                      post_z0=deck_z + 0.05, bot_z=deck_z + 0.14)
        # Leave stair opening at x in [-2.02, -0.78] on south edge; share SE corner post with east rail.
        _rail_segment(f, -0.82, y_rail_out, x_e - 0.06, y_rail_out, deck_z,
                      post_z0=deck_z, bot_z=deck_z + 0.14, end_post=False)
        _solid_south_stair(f, y_out, stair_end, deck_z, tile, plinth, mortar)
    else:
        _rail_segment(f, x_w + 0.06, 36.06, x_w + 0.06, y_rail_out, deck_z, spacing=0.22,
                      post_z0=deck_z, bot_z=deck_z + 0.14, start_post=False)
        # Leave stair opening at x in [-2.02, -0.78] on north edge; share NE corner post with east rail.
        _rail_segment(f, -0.82, y_rail_out, x_e - 0.06, y_rail_out, deck_z, spacing=0.22,
                      post_z0=deck_z, bot_z=deck_z + 0.14, end_post=False)
        _rail_segment(f, x_e - 0.06, 36.18, x_e - 0.06, y_rail_out, deck_z, spacing=0.22,
                      post_z0=deck_z + 0.05, bot_z=deck_z + 0.14)
        _hollow_north_stair(f, y_out, stair_end, deck_z, tile)
        # South roof edge: horizontal section east to x=+0.95 (seated on curb), then sloped down.
        _rail_segment(f, x_w + 0.06, 36.06, 0.95, 36.06, deck_z, spacing=0.22,
                      post_z0=deck_z + 0.05, bot_z=deck_z + 0.14)
        steel = "#C5CACD"
        f.tube("附房 · 过渡斜扶手", (0.95, 36.06, deck_z + 1.05), (1.42, 36.06, deck_z + 0.48), 0.022, steel, 8)
        f.tube("附房 · 过渡斜底杆", (0.95, 36.06, deck_z + 0.14), (1.42, 36.06, deck_z + 0.09), 0.015, steel, 6)
        f.box("附房 · 栏柱法兰", (1.42, 36.06, deck_z + 0.060), (0.092, 0.092, 0.020), "#AEB4B8")
        f.tube("附房 · 过渡斜栏柱", (1.42, 36.06, deck_z + 0.070), (1.42, 36.06, deck_z + 0.48), 0.020, steel, 8)
        _ball_finial(f, 1.42, 36.06, deck_z + 0.48)
        for i in range(1, 3):
            t = i / 3.0
            px = 0.95 + (1.42 - 0.95) * t
            pz_bot = deck_z + 0.14 + (0.09 - 0.14) * t
            pz_top = deck_z + 1.05 + (0.48 - 1.05) * t
            f.tube("附房 · 过渡竖栏", (px, 36.06, pz_bot), (px, 36.06, pz_top), 0.010, steel, 6)


def _green_container(f):
    """South-end green corrugated steel container equipment room (yanshan-store)."""
    # Shifted from STAND frame by (dx=-0.95, dy=+54.8) so world coords match PR #36.
    x0, x1 = -1.40, 1.40
    y0, y1 = -3.00, 3.00
    z0, z1 = 0.04, 2.66
    cx, cy, cz = 0.5 * (x0 + x1), 0.5 * (y0 + y1), 0.5 * (z0 + z1)
    w, l, h = x1 - x0, y1 - y0, z1 - z0
    blue, wall, rib = "#2C64AA", "#357768", "#2D685B"

    # Concrete apron extending 0.90 m north in front of the entry door.
    f.box("铁皮房 · 混凝土地坪", (0.5 * (-1.55 + 1.50), 0.5 * (-3.15 + 3.90), -0.05),
          (1.55 + 1.50, 3.15 + 3.90, 0.18), "#B5B2A8")

    # Main corrugated green body.
    f.box("铁皮房 · 绿箱主体", (cx, cy, cz), (w - 0.04, l - 0.04, h - 0.04), wall)
    # Blue corner posts, perimeter rails, and lifting corner castings.
    for px in (x0 + 0.055, x1 - 0.055):
        for py in (y0 + 0.055, y1 - 0.055):
            f.box("铁皮房 · 蓝钢立柱", (px, py, cz), (0.11, 0.11, h), blue)
            for pz in (z0 + 0.06, z1 - 0.06):
                f.box("铁皮房 · 蓝角件", (px, py, pz), (0.135, 0.135, 0.12), "#245694")
    for pz in (z0 + 0.055, z1 - 0.055):
        for py in (y0 + 0.055, y1 - 0.055):
            f.box("铁皮房 · 蓝钢横梁", (cx, py, pz), (w, 0.11, 0.11), blue)
        for px in (x0 + 0.055, x1 - 0.055):
            f.box("铁皮房 · 蓝钢纵梁", (px, cy, pz), (0.11, l, 0.11), blue)

    # Vertical corrugation ribs along west, east, south, and north faces.
    ny = int((l - 0.36) / 0.30)
    for j in range(ny + 1):
        ry = y0 + 0.18 + (l - 0.36) * j / ny
        for side_x, rx in ((-1, x0 + 0.015), (1, x1 - 0.015)):
            f.box("铁皮房 · 瓦楞竖肋", (rx, ry, cz), (0.026, 0.045, h - 0.24), rib)
    nx = int((w - 0.36) / 0.30)
    for i in range(nx + 1):
        rx = x0 + 0.18 + (w - 0.36) * i / nx
        f.box("铁皮房 · 瓦楞竖肋", (rx, y0 + 0.015, cz), (0.045, 0.026, h - 0.24), rib)
        # Skip north wall ribs overlapping window [-1.13, -0.13] or door [0.27, 1.09].
        if (-1.17 <= rx <= -0.09) or (0.23 <= rx <= 1.13):
            continue
        f.box("铁皮房 · 瓦楞竖肋", (rx, y1 - 0.015, cz), (0.045, 0.026, h - 0.24), rib)

    # Pale flat steel roof with central weathered rust patch (130645.jpg).
    f.box("铁皮房 · 浅白屋顶", (cx, cy, z1 + 0.018), (w - 0.08, l - 0.08, 0.036), "#CECBC2")
    f.box("铁皮房 · 屋顶锈斑", (cx + 0.08, cy + 0.15, z1 + 0.040), (1.35, 3.40, 0.010), "#9B7860")

    # North facade (y = y1 = +3.00, facing south stair):
    ny_f = y1 - 0.012
    # East entry door: x in [0.27, 1.09], z in [0.10, 2.10].
    dx0, dx1, dz0, dz1 = 0.27, 1.09, 0.10, 2.10
    dxc, dzc, dw, dh = 0.5 * (dx0 + dx1), 0.5 * (dz0 + dz1), dx1 - dx0, dz1 - dz0
    f.box("铁皮房 · 门框", (dxc, ny_f + 0.012, dzc), (dw + 0.08, 0.055, dh + 0.06), "#E2E4E0")
    f.box("铁皮房 · 铁门扇", (dxc, ny_f + 0.026, dzc), (dw - 0.02, 0.032, dh - 0.02), "#9BA1A3")
    f.box("铁皮房 · 门中横档", (dxc, ny_f + 0.046, 1.06), (dw - 0.04, 0.018, 0.06), "#7E8587")
    f.box("铁皮房 · 门把手", (dx0 + 0.10, ny_f + 0.056, 1.02), (0.04, 0.030, 0.08), "#5A6062")
    f.box("铁皮房 · 门上横楣", (dxc, ny_f + 0.016, 2.28), (dw + 0.04, 0.032, 0.24), "#275B4F")
    # Small electrical box between window and door.
    f.box("铁皮房 · 小电箱", (0.01, ny_f + 0.032, 1.48), (0.18, 0.064, 0.24), "#D2D5D0")

    # West sliding window with exterior white grille: x in [-1.13, -0.13], z in [0.95, 2.02].
    wx0, wx1, wz0, wz1 = -1.13, -0.13, 0.95, 2.02
    wxc, wzc, ww, wh = 0.5 * (wx0 + wx1), 0.5 * (wz0 + wz1), wx1 - wx0, wz1 - wz0
    f.box("铁皮房 · 窗框", (wxc, ny_f + 0.014, wzc), (ww + 0.06, 0.055, wh + 0.06), "#E2E4E0")
    f.box("铁皮房 · 窗内暗腔", (wxc, ny_f + 0.020, wzc), (ww - 0.06, 0.024, wh - 0.06), "#232B2E")
    f.box("铁皮房 · 推拉窗玻", (wxc, ny_f + 0.028, wzc), (ww - 0.08, 0.016, wh - 0.08), "#586E74")
    f.box("铁皮房 · 窗中竖梃", (wxc, ny_f + 0.038, wzc), (0.036, 0.020, wh - 0.06), "#E2E4E0")
    for i in range(5):
        gx = wx0 + 0.12 + (ww - 0.24) * i / 4.0
        f.box("铁皮房 · 窗护竖栏", (gx, ny_f + 0.054, wzc), (0.014, 0.014, wh - 0.04), "#E4E6E2")
    for k in range(3):
        gz = wz0 + 0.22 + (wh - 0.44) * k / 2.0
        f.box("铁皮房 · 窗护横栏", (wxc, ny_f + 0.054, gz), (ww - 0.04, 0.014, 0.014), "#E4E6E2")

    # Grey lidded waste bin on the south-west exterior corner (131052.jpg).
    f.box("铁皮房 · 垃圾桶身", (-1.05, -3.38, 0.34), (0.42, 0.44, 0.64), "#505456")
    f.box("铁皮房 · 垃圾桶盖", (-1.05, -3.38, 0.68), (0.46, 0.48, 0.06), "#3C4042")


def _stand(m):
    m.site("yanshan-liuyi","六一运动场东看台与显示屏",STAND,pad="liuyi")
    f = Local(m,STAND,PITCH_YAW)
    fence_x, fence_z, deck_z = _seats(f)
    _mesh_fence(f, fence_x, fence_z)
    _screen(f, deck_z, y_center=5.0)
    _end_room(f, -1, deck_z)
    _end_room(f, 1, deck_z)


def _store(m):
    m.site("yanshan-store","六一运动场东南角器材室",STORE,pad="liuyi")
    f = Local(m,STORE,PITCH_YAW)
    _green_container(f)


def _porch(f):
    # Follow the long south facade, including the original door axis. The
    # centre is the low part of the current grade, so the steps stop there.
    span = 7*BAY
    floor = .656
    # The west edge of the legacy terrain falls 0.42 m below this datum.
    f.box("莘园 · 廊下台基",(0,-1.842,-.0115),(span+.775,2.707,1.217),"#C0BFB5")
    f.box("莘园 · 浅色铺面",(0,-1.846,.6265),(span+.791,2.715,.059),"#DBD8CC")
    for i in range(29):
        x = (i-14)*BAY/4
        f.box("莘园 · 铺面分缝",(x,-1.846,floor+.002),(.014,2.696,.004),"#ABAFAA")
    for j in range(3):
        z = floor-.179*(j+1)
        y = -3.2035-.367*(j+.5)
        f.box("莘园 · 入口三级台阶",(0,y,(z-.284)*.5),
              (BAY-.678, .366, z+.284),"#CEC9BC")
        for i in range(3):
            f.box("莘园 · 三槽防滑条",(0,y-.145+.028*i,z+.0025),
                  (BAY-.724,.013,.005),"#8F9593")
    # Shallow threshold apron raised only in the narrow existing stair cut.
    f.box("莘园 · 台阶收口",(0,-4.593,-.096),(BAY-.68,.57,.254),"#BCB8AB")
    for i in range(8):
        x = (i-3.5)*BAY
        f.tube("莘园 · 白瓷圆柱",(x,-2.782,floor),(x,-2.782,4.548),
               .323,"#E1E0D7",20)
        f.tube("莘园 · 圆柱脚",(x,-2.782,floor),(x,-2.782,floor+.112),
               .342,"#B9B8AF",20)
        f.box("莘园 · 廊内横梁",(x,-1.795,3.881),(.388,2.516,.335),"#DCDCD1")
        # A restrained indication of tile joints on the street side.
        for j in range(1,12):
            f.tube("莘园 · 柱面水平灰缝",(x,-2.782,.69+.26*j),(x,-2.782,.699+.26*j),
                   .326,"#C9C9BF",20)
    f.box("莘园 · 檐下结构底面",(0,-1.79,4.189),(span+.72,2.98,.321),"#E7E6DE")
    f.box("莘园 · 白瓷贴面过梁",(0,-3.018,4.196),(span+.74,.333,.644),"#D8D8CE")
    for i in range(-3,4):
        cx = BAY*i
        for j in range(3):
            f.box("莘园 · 廊内扁梁",(cx+(j-1)*BAY/3,-1.795,3.955),
                  (.187,2.213,.156),"#DADBD2")
        # Behind the arcade the old central door and its canopy remain.
        # The thin aluminium shopfront returns around it rather than putting
        # a second entrance in front of that axis.
        if i:
            for j in range(6):
                x = cx+(j-2.5)*BAY/6
                f.box("莘园 · 首层落地窗玻璃",(x,-.768,2.29),
                      (BAY/6-.036,.055,3.233),
                      ("#678183","#7B8E8B","#738984","#7E908D")[(j+i)%4])
                f.box("莘园 · 首层窗下衬板",(x,-.806,.954),
                      (BAY/6-.058,.044,.531),"#BDAF94")
                f.box("莘园 · 首层铝框竖梃",(x-BAY/12,-.831,2.32),
                      (.066,.106,3.319),"#A9B0AC")
            for z in (.712,1.233,2.797,3.414,3.913):
                f.box("莘园 · 首层铝框横梃",(cx,-.838,z),(BAY-.02,.137,.066),"#B2B6AE")
        else:
            for sign in (-1,1):
                x = sign*3.478
                f.box("莘园 · 门旁玻璃",(x,-.763,2.255),(1.265,.05,3.182),"#6C8384")
                for side in (-1,1):
                    f.box("莘园 · 门旁立框",(x+side*.62,-.817,2.28),
                          (.065,.109,3.242),"#ADB6AD")
                for z in (.735,1.235,2.796,3.405):
                    f.box("莘园 · 门旁横框",(x,-.829,z),(1.23,.126,.066),"#B3B6AD")


def _awning_window(f,x,y,z,w,h):
    # Top-hung open transom with a fixed hinge. The glass and frame have
    # actual thickness; four dark returns expose the opening in side view.
    low = y-.236
    high = y-.054
    for s in (-1,1):
        u = x+s*(w/2-.022)
        f.beam("莘园 · 上悬窗扇",(u,low,z),(u,high,z+h),.055,.053,"#CED2CA")
        f.beam("莘园 · 窗撑",(u,low,z+.056),(u,y+.012,z+.301),.026,.021,"#818B89")
    for dy,dz in ((low,0),(high,h)):
        f.box("莘园 · 悬窗横档",(x,dy,z+dz),(w,.061,.053),"#D0D2CA")
    f.beam("莘园 · 外开玻璃",(x,low,z+.023),(x,high,z+h-.023),
           w-.07,.031,"#8FA6A8")


def _bay_windows(f):
    span = BAY*7
    # Foreground glass bays are carried on the round pier line. Avoid a new
    # roof volume: the canopy ends just below the existing parapet.
    for i in range(-3,4):
        cx = i*BAY
        width = BAY-.674
        n = 6
        mod = width/n
        for s in (-1,1):
            x = cx+s*(width/2-.024)
            f.box("莘园 · 飘窗收侧",(x,-1.916,6.619),(.081,2.482,4.202),"#CECEC4")
        for j in range(3):
            x = cx+(j-1)*2*mod
            f.box("莘园 · 分段挑窗底座",(x,-3.295,4.608),
                  (2*mod-.021,.605,.183),"#EBEAE1")
            f.box("莘园 · 窗台滴水",(x,-3.589,4.531),
                  (2*mod-.015,.064,.073),"#ADB4B2")
        for j in range(n):
            x = cx+mod*(j-(n-1)/2)
            # Window module from sill to lintel. Each band is independently
            # framed. The slightly open panels remain distinguishable in profile.
            base = ("#798E92","#8DA09D","#738991","#899D9B","#778989")[(3*i+j)%5]
            f.box("莘园 · 二层下窗玻璃",(x,-3.327,5.065),(mod-.036,.049,.737),base)
            f.box("莘园 · 二层上窗玻璃",(x,-3.327,7.564),(mod-.036,.049,1.989),base)
            if (i,j) in {(-3,3),(-2,1),(-1,4),(0,2),(1,1),(1,4),(2,5),(3,2)}:
                f.box("莘园 · 悬窗内阴",(x,-3.198,5.999),(mod-.03,.039,1.124),"#46575A")
                _awning_window(f,x,-3.385,5.492,mod-.086,1.031)
            else:
                f.box("莘园 · 二层中窗玻璃",(x,-3.327,6.00),(mod-.036,.049,1.102),
                      ("#72898A","#657B80","#8E9F9D","#758C91")[(i+2*j)%4])
        for j in range(n+1):
            x = cx+mod*(j-n/2)
            size = .079 if j%2 else .123
            f.box("莘园 · 二层铝框竖梃",(x,-3.374,6.627),(size,.149,3.911),"#C7CCC8")
            if j%2==0:
                f.box("莘园 · 竖梃压盖",(x,-3.467,6.62),(.058,.046,3.867),"#E0E1D9")
        for z in (4.739,5.447,6.566,7.704,8.555):
            f.box("莘园 · 二层铝框横梃",(cx,-3.381,z),(width+.073,.127,.071),"#C8CECC")
        # Light narrow protective rails visible in front of selected bays.
        # The survey gives no full inventory. Do not repeat on every window.
        if i in (-2,0,2):
            x = cx-mod
            f.tube("莘园 · 窗前栏杆",(x-mod,-3.52,5.632),(x+mod,-3.52,5.632),
                   .027,"#D2D2C5")
            for j in range(13):
                xx = x+(j/6-1)*mod
                f.tube("莘园 · 窗前栏杆",(xx,-3.52,4.692),(xx,-3.52,5.632),
                       .013,"#DAD9CF",6)
    for j in range(8):
        x = (j-3.5)*BAY
        f.box("莘园 · 二层瓷砖柱带",(x,-3.075,6.64),(.605,.582,4.242),"#E2E2DB")
    # Roof extension and regularly spaced exposed beams seen in the
    # January 2025 outdoor event photo.
    f.box("莘园 · 二层檐底",(0,-2.103,8.698),(span+.776,3.415,.226),"#DCDCD4")
    f.box("莘园 · 遮阳外沿",(0,-4.461,8.792),(span+.837,.168,.257),"#E4E4DD")
    for j in range(43):
        x = (j-21)*BAY/6
        f.box("莘园 · 出檐挑梁",(x,-3.988,8.724),(.107,1.001,.181),"#D1D2CD")
        if j<42:
            f.box("莘园 · 遮阳板",(x+BAY/12,-4.08,8.844),
                  (BAY/6-.043,.779,.065),"#C3CEC8")


def _canteen(m):
    m.site("yanshan-shenyuan","莘园饭堂南面",HALL,pad="613936879")
    f = Local(m,HALL,HALL_YAW)
    _porch(f)
    _bay_windows(f)


def build(m):
    _stand(m)
    _store(m)
    _canteen(m)
