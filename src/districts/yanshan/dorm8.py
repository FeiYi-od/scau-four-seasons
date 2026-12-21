# SPDX-License-Identifier: MIT
"""燕山 8 栋（OSM 613936877）。九层双面阳台宿舍：南面校园超市燕山店（含立体字/雨棚/关东煮）
与铁栅商铺，西北角转角幸运咖（含立体字）与小院树木/圆凳，西山墙白框粉砖无窗及研8栋门牌，
北面双排敞开式铁皮自行车棚（含电动车、充电桩与灭火器）。见 dorm8.md。"""

import json
import math
from pathlib import Path
import random

LETTERS = json.loads(Path(__file__).with_name('dorm8_letters.json').read_text(encoding='utf-8'))

SITE = (
    'yanshan-dorm-8',
    '燕山区研究生宿舍 8 栋 · 九层双面阳台，西南角校园超市、西北角转角幸运咖与北面双排铁皮自行车棚',
    (-84.12748, 607.34882),
    '613936877',
)

# 平面：blocks.json 613936877 的矩形分解（五山绝对坐标，米）。西翼浅、主体深、东端三级退台。
WING = ('西翼', -117.48, -110.00, 598.29, 608.29)
MAIN = ('主体', -110.00, -56.85, 598.29, 616.53)
STEP1 = ('东阶一', -56.85, -55.62, 606.48, 616.53)
STEP2 = ('东阶二', -55.62, -51.62, 606.48, 614.68)
STEP3 = ('东阶三', -51.62, -49.30, 610.92, 614.68)
BLOCKS = (WING, MAIN, STEP1, STEP2, STEP3)

GF = 4.05          # 首层底商净高
FH = 3.05          # 标准层高
SLAB = 0.16        # 楼板厚
LEVELS = 9         # 一层底商 + 八层宿舍
ROOF_Z = GF + (LEVELS - 1) * FH
PARAPET = 1.05
BAL = 1.50         # 阳台进深
PIER = 0.62        # 分户砖柱宽
MARGIN = 0.90      # 立面两端实墙
RAIL_H = 1.06
LAP_Z = 0.005      # 只做竖向搭接：墙体上下各伸进楼板 5 mm，避免墙面与板面重合
PLATE = 0.010      # 楼板、地坪在平面内缩：让外墙外皮成为唯一表面，避免板边与墙面共面
WT = 0.24          # 山墙与错台侧墙厚

# 实拍校准配色（柔和陶土粉红砖 + 米白小方砖 + 浅黄屋顶梯间）
BRICK = '#bc7c6d'
BRICK_L = '#a86a5c'
WHITE = '#ebe8e0'
SLABW = '#e4e1d8'
GLASS = '#3d4c52'
SHOPG = '#364349'
DARK_INT = '#222528'
RAIL = '#efece4'
STEEL = '#b9b5ac'
GRILLE = '#2f3437'
AC = '#e6e6e0'
AC_FAN = '#3c4043'
CONC = '#c6c0b4'
PATIO = '#d8d2c4'
CREAM = '#ded08e'
ROOF = '#aaa59a'
SIGN_R = '#a82622'     # 校园超市燕山店暗红横幅
SIGN_LK = '#d4202c'    # 幸运咖品牌红
SIGN_ORG = '#c86a24'   # 关东煮暖橙副招
SIGN_PUR = '#654270'   # 天润图文快印紫带
SIGN_N = '#cfc8b8'     # 中性招牌带
PLAQUE_B = '#1c4e8a'   # 研8栋蓝底门牌
CHARCOAL = '#1d1a18'   # 关东煮深色字
AWN_R = '#c42b2b'      # 超市红白雨棚红条
AWN_W = '#ede9e0'      # 超市红白雨棚白条
WOOD = '#6e4c35'       # 幸运咖木构与户外圆凳
WARM = '#e6dac4'       # 幸运咖室内暖色背墙
BLUE_BOX = '#1f6bb8'   # 幸运咖西侧蓝色竖灯箱
SHED = '#a65e3d'       # 车棚锈棕铁皮顶
SHEDG = '#8a8984'      # 车棚横向防火半高灰隔墙
POST = '#2e302f'       # 车棚方管柱与檩条
YELLOW_LINE = '#d8b444'
FIRE_RED = '#c82626'
CHARGER_B = '#1e76c6'
UMBRELLA = '#d5ccb8'

CLOTH_COLORS = ('#e8e6df', '#2f3f58', '#6d747b', '#8fb2c9', '#c7b69e', '#495f4a', '#c99090', '#343639')
BIKE_COLORS = ('#e8e6df', '#7aa899', '#2d3136', '#6a8eb5', '#c9bfa8', '#b85a4a', '#8c9298')
LEAF_COLORS = ('#456938', '#567c44', '#39582e')
TRUNK = '#594435'


def bx(m, name, x0, x1, y0, y1, z0, z1, color):
    """轴对齐实体：闭合流形、正体积。竖向各外扩 LAP_Z，水平面不扩。"""
    x0, x1 = min(x0, x1), max(x0, x1)
    y0, y1 = min(y0, y1), max(y0, y1)
    z0, z1 = min(z0, z1), max(z0, z1)
    if min(x1 - x0, y1 - y0, z1 - z0) <= 1e-4:
        raise ValueError((name, x0, x1, y0, y1, z0, z1))
    m.box(name, ((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5),
          (x1 - x0, y1 - y0, z1 - z0 + 2 * LAP_Z), color)


def text_line(m, group, text, origin, w, h, gap, depth, color, facing='-y'):
    """用预烘焙轮廓 JSON 生成 3D 闭合立体汉字（零贴图、零外部依赖，法线朝外正体积）。"""
    cx, cy, cz = origin
    n = len(text)
    for i, ch in enumerate(text):
        points, faces = LETTERS[ch]
        dx = (i - (n - 1) * 0.5) * (w + gap)
        if facing == '-y':
            pts = [(cx + dx + w * (a * 1e-4 - 0.5), v, cz + h * (b * 1e-4 - 0.5))
                   for v in (cy - depth, cy) for a, b in points]
        elif facing == '+y':
            pts = [(cx - dx - w * (a * 1e-4 - 0.5), v, cz + h * (b * 1e-4 - 0.5))
                   for v in (cy + depth, cy) for a, b in points]
        elif facing == '-x':
            pts = [(v, cy - dx - w * (a * 1e-4 - 0.5), cz + h * (b * 1e-4 - 0.5))
                   for v in (cx - depth, cx) for a, b in points]
        else:
            raise ValueError(facing)
        m.mesh(group, pts, faces, color)


def plaque(m, tag, x, y, z, facing):
    """蓝底白字「研8栋」门牌。"""
    if facing == '-x':
        bx(m, f'{tag}底板', x - 0.03, x, y - 0.42, y + 0.42, z - 0.19, z + 0.19, PLAQUE_B)
        text_line(m, '门牌字', '研8栋', (x - 0.026, y, z), 0.19, 0.21, 0.06, 0.022, WHITE, facing='-x')
    elif facing == '-y':
        bx(m, f'{tag}底板', x - 0.42, x + 0.42, y - 0.03, y, z - 0.19, z + 0.19, PLAQUE_B)
        text_line(m, '门牌字', '研8栋', (x, y - 0.026, z), 0.19, 0.21, 0.06, 0.022, WHITE, facing='-y')
    elif facing == '+y':
        bx(m, f'{tag}底板', x - 0.42, x + 0.42, y, y + 0.03, z - 0.19, z + 0.19, PLAQUE_B)
        text_line(m, '门牌字', '研8栋', (x, y + 0.026, z), 0.19, 0.21, 0.06, 0.022, WHITE, facing='+y')


def ebike(m, tag, x, y, yaw, color):
    """程序化轻量电动自行车（全闭合基础几何）。局部 +X 为车头。"""
    c, s = math.cos(yaw), math.sin(yaw)

    def lp(lx, ly, lz):
        return (x + lx * c - ly * s, y + lx * s + ly * c, lz)

    def lbox(name, lx, ly, lz, w, d, h, col):
        m.box(name, lp(lx, ly, lz), (w, d, h), col, yaw=yaw)

    # 前后轮胎（横向圆柱）
    for wx in (-0.48, 0.50):
        m.cylinder(f'{tag}轮', lp(wx, -0.045, 0.21), lp(wx, 0.045, 0.21), 0.21, '#222426', sides=10)
    # 踏板底盘
    lbox(f'{tag}底盘', 0.02, 0.0, 0.25, 0.58, 0.34, 0.07, '#2d3033')
    # 后车身壳体 + 坐垫
    lbox(f'{tag}车壳', -0.34, 0.0, 0.52, 0.48, 0.32, 0.30, color)
    lbox(f'{tag}坐垫', -0.28, 0.0, 0.72, 0.46, 0.24, 0.09, '#25272a')
    # 前挡板 + 转向立柱 + 车把 + 前灯
    lbox(f'{tag}前盾', 0.34, 0.0, 0.58, 0.18, 0.34, 0.50, color)
    m.cylinder(f'{tag}立柱', lp(0.38, 0.0, 0.40), lp(0.32, 0.0, 0.96), 0.028, POST, sides=6)
    m.cylinder(f'{tag}车把', lp(0.32, -0.29, 0.96), lp(0.32, 0.29, 0.96), 0.022, POST, sides=6)
    lbox(f'{tag}前灯', 0.44, 0.0, 0.76, 0.06, 0.10, 0.09, WHITE)
    # 后尾箱/车筐支架
    lbox(f'{tag}尾筐', -0.58, 0.0, 0.70, 0.18, 0.22, 0.18, '#2d3033')


def tree(m, tag, x, y, trunk_h, crown_r, rng):
    """低模乔木（闭合树干 + 分枝 + 分层树冠簇）。"""
    m.cylinder(f'{tag}干', (x, y, -0.10), (x, y, trunk_h), 0.21, TRUNK, sides=8)
    for i in range(3):
        ang = i * (2.0 * math.pi / 3.0) + rng.uniform(-0.3, 0.3)
        bx1 = x + math.cos(ang) * crown_r * 0.45
        by1 = y + math.sin(ang) * crown_r * 0.45
        m.cylinder(f'{tag}枝', (x, y, trunk_h - 0.5), (bx1, by1, trunk_h + 0.9), 0.09, TRUNK, sides=6)
    # 7 簇错落扁圆柱树冠
    clusters = (
        (0.0, 0.0, trunk_h + 1.55, crown_r * 0.78, 1.35),
        (0.42, 0.28, trunk_h + 0.95, crown_r * 0.58, 1.15),
        (-0.44, 0.24, trunk_h + 1.05, crown_r * 0.56, 1.10),
        (0.18, -0.45, trunk_h + 0.85, crown_r * 0.55, 1.05),
        (-0.32, -0.36, trunk_h + 0.92, crown_r * 0.52, 1.00),
        (0.24, 0.08, trunk_h + 2.25, crown_r * 0.50, 0.95),
        (-0.22, -0.08, trunk_h + 2.15, crown_r * 0.46, 0.90),
    )
    for idx, (ox, oy, z0, r, h) in enumerate(clusters):
        col = LEAF_COLORS[idx % len(LEAF_COLORS)]
        m.cylinder(f'{tag}冠', (x + ox * crown_r, y + oy * crown_r, z0),
                   (x + ox * crown_r, y + oy * crown_r, z0 + h), r, col, sides=8)


def shrub_row(m, tag, pts, rng):
    """低矮灌木绿篱带。"""
    for i, (sx, sy, r, h) in enumerate(pts):
        col = LEAF_COLORS[(i + rng.randint(0, 2)) % len(LEAF_COLORS)]
        m.cylinder(tag, (sx, sy, -0.05), (sx, sy, h), r, col, sides=8)


def yspan(yf, inward, d0, d1):
    a, b = yf + inward * d0, yf + inward * d1
    return (min(a, b), max(a, b))


def xspan(xf, inward, d0, d1):
    a, b = xf + inward * d0, xf + inward * d1
    return (min(a, b), max(a, b))


def grid(x0, x1, bays):
    wid = (x1 - x0) - 2.0 * MARGIN
    pitch = wid / bays
    return [x0 + MARGIN + i * pitch for i in range(bays + 1)], pitch


def plates(m):
    """首层地坪、各层楼板与屋面。"""
    for tag, x0, x1, y0, y1 in BLOCKS:
        bx(m, f'{tag}首层地坪', x0 + PLATE, x1 - PLATE, y0 + PLATE, y1 - PLATE, -1.30, 0.0, CONC)
        for k in range(1, LEVELS + 1):
            z = GF + (k - 1) * FH
            bx(m, f'{tag}楼板{k}', x0 + PLATE, x1 - PLATE, y0 + PLATE, y1 - PLATE,
               z - SLAB, z, SLABW if k < LEVELS else ROOF)
        bx(m, f'{tag}南散水', x0, x1, y0 - 0.62, y0, -0.42, 0.02, CONC)
        if tag != '西翼':
            bx(m, f'{tag}北散水', x0, x1, y1, y1 + 0.62, -0.42, 0.02, CONC)


def balcony_run(m, tag, x0, x1, yf, inward, bays, rng, floors=None):
    """带凹进阳台的立面：悬挑白砖板边、镂空竖条白栏杆、退入阳台内的空调外机与晾衣。"""
    g, _ = grid(x0, x1, bays)
    levels = range(1, LEVELS) if floors is None else floors
    p0, p1 = yspan(yf, inward, 0.0, BAL)
    for k in levels:
        z0 = GF + (k - 1) * FH
        z1 = z0 + FH - SLAB
        # 悬挑白砖阳台板边（外挑 0.14 m，不碰楼板与山墙面）
        lip0, lip1 = yspan(yf, inward, -0.14, 0.00)
        bx(m, f'{tag}板边{k}', x0 + 0.01, x1 - 0.01, lip0, lip1, z0 - SLAB - 0.02, z0 + 0.02, WHITE)
        # 首层顶板底悬挑牛腿托梁（对应 8栋正面.jpg）
        if k == 1:
            cb0, cb1 = yspan(yf, inward, -0.12, 0.55)
            for cx in g:
                bx(m, f'{tag}挑梁', cx - 0.13, cx + 0.13, cb0, cb1,
                   GF - SLAB - 0.24, GF - SLAB - 0.02, WHITE)
        # 两端实墙
        bx(m, f'{tag}端墙左{k}', x0, g[0] + PIER * 0.5, p0, p1, z0, z1, BRICK)
        bx(m, f'{tag}端墙右{k}', g[-1] - PIER * 0.5, x1, p0, p1, z0, z1, BRICK)
        # 分户砖柱（正面干净无外挂空调）+ 退入阳台内侧的叠放空调外机
        ac_y0, ac_y1 = yspan(yf, inward, 0.20, 0.88)
        fan_y0, fan_y1 = yspan(yf, inward, 0.30, 0.78)
        for i in range(1, bays):
            c = g[i]
            bx(m, f'{tag}砖柱{k}', c - PIER * 0.5, c + PIER * 0.5, p0, p1, z0, z1, BRICK)
            ax0, ax1 = c + PIER * 0.5 + 0.01, c + PIER * 0.5 + 0.31
            for dz in (0.18, 0.84):
                bx(m, f'{tag}空调{k}', ax0, ax1, ac_y0, ac_y1, z0 + dz, z0 + dz + 0.52, AC)
                bx(m, f'{tag}空调格栅{k}', ax1, ax1 + 0.015, fan_y0, fan_y1,
                   z0 + dz + 0.06, z0 + dz + 0.46, AC_FAN)
        rod_y0, rod_y1 = yspan(yf, inward, 0.36, 0.39)
        cl_y0, cl_y1 = yspan(yf, inward, 0.34, 0.41)
        for i in range(bays):
            a, b = g[i] + PIER * 0.5, g[i + 1] - PIER * 0.5
            # 镂空白色竖条金属栏杆：矮沿 + 上下横杆 + 7 根竖杆
            k0, k1 = yspan(yf, inward, 0.00, 0.10)
            bx(m, f'{tag}栏沿{k}', a + 0.005, b - 0.005, k0, k1, z0, z0 + 0.14, WHITE)
            br0, br1 = yspan(yf, inward, 0.03, 0.07)
            bx(m, f'{tag}下杆{k}', a, b, br0, br1, z0 + 0.20, z0 + 0.24, RAIL)
            hr0, hr1 = yspan(yf, inward, 0.02, 0.08)
            bx(m, f'{tag}扶手{k}', a, b, hr0, hr1, z0 + RAIL_H - 0.05, z0 + RAIL_H, RAIL)
            vr0, vr1 = yspan(yf, inward, 0.035, 0.065)
            nbars = 7
            for j in range(1, nbars + 1):
                vx = a + (b - a) * j / (nbars + 1)
                bx(m, f'{tag}竖杆{k}', vx - 0.015, vx + 0.015, vr0, vr1,
                   z0 + 0.24, z0 + RAIL_H - 0.05, RAIL)
            # 阳台晾衣杆与确定性挂衣（避开左侧空调）
            bx(m, f'{tag}晾衣杆', a + 0.12, b - 0.12, rod_y0, rod_y1, z0 + 2.16, z0 + 2.19, STEEL)
            if rng.random() < 0.72:
                ng = rng.randint(2, 4)
                x_start = a + (0.52 if i > 0 else 0.24)
                x_end = b - 0.22
                if x_end - x_start > 0.70:
                    slot = (x_end - x_start) / ng
                    for gi in range(ng):
                        gc = x_start + (gi + 0.5) * slot + rng.uniform(-0.04, 0.04)
                        gw = min(rng.uniform(0.24, 0.42), slot - 0.06)
                        gh = rng.uniform(0.42, 0.76)
                        if gw > 0.14:
                            col = rng.choice(CLOTH_COLORS)
                            bx(m, f'{tag}挂衣', gc - gw * 0.5, gc + gw * 0.5,
                               cl_y0, cl_y1, z0 + 2.16 - gh, z0 + 2.16, col)
            # 退入 1.5 m 的房间外墙面：门 + 窗
            w0, w1 = yspan(yf, inward, BAL - 0.22, BAL)
            door_w, win_w = 0.95, 0.85
            mid = (a + b) * 0.5
            dl, dr = mid - 0.55 - door_w * 0.5, mid - 0.55 + door_w * 0.5
            wl, wr = mid + 0.55, mid + 0.55 + win_w
            if wr > b - 0.05:
                wl, wr = b - 0.05 - win_w, b - 0.05
            bx(m, f'{tag}后墙左{k}', a, dl, w0, w1, z0, z1, BRICK_L)
            bx(m, f'{tag}后墙中{k}', dr, wl, w0, w1, z0, z1, BRICK_L)
            bx(m, f'{tag}后墙右{k}', wr, b, w0, w1, z0, z1, BRICK_L)
            bx(m, f'{tag}门上过梁{k}', dl, dr, w0, w1, z0 + 2.15, z1, BRICK_L)
            bx(m, f'{tag}窗上过梁{k}', wl, wr, w0, w1, z0 + 2.45, z1, BRICK_L)
            bx(m, f'{tag}窗下墙{k}', wl, wr, w0, w1, z0, z0 + 0.95, BRICK_L)
            g0, g1 = yspan(yf, inward, BAL - 0.16, BAL - 0.12)
            bx(m, f'{tag}门扇{k}', dl, dr, g0, g1, z0, z0 + 2.15, GLASS)
            bx(m, f'{tag}窗玻璃{k}', wl, wr, g0, g1, z0 + 0.95, z0 + 2.45, GLASS)


def south_ground_floor(m, x0, x1, yf, edges):
    """南面首层（对照 八栋正面.jpg & 8栋正面.jpg）：
    西 6 跨校园超市燕山店（红横幅立体字 + 红白条纹斜雨棚 + 下移露出的关东煮副招与文字），
    中 2 跨图文快印立体字及小铺，东 8 跨深色退腔与满高竖条金属防盗栅栏。"""
    inward = +1
    top = GF - SLAB
    f0, f1 = yspan(yf, inward, 0.0, 0.32)
    bx(m, '南商铺端墙左', x0, edges[0] + PIER * 0.5, f0, f1, 0.0, top, BRICK)
    bx(m, '南商铺端墙右', edges[-1] - PIER * 0.5, x1, f0, f1, 0.0, top, BRICK)
    for e in edges[1:-1]:
        bx(m, '南商铺砖柱', e - PIER * 0.5, e + PIER * 0.5, f0, f1, 0.0, top, BRICK)

    # 西 6 跨：校园超市燕山店横幅 + 立体字 + 红白条纹斜雨棚
    sx0, sx1 = x0 + 0.02, edges[6] - 0.02
    s0, s1 = yspan(yf, inward, -0.10, 0.04)
    bx(m, '南超市招牌', sx0, sx1, s0, s1, 2.75, 3.85, SIGN_R)
    text_line(m, '南超市字', '校园超市燕山店', ((sx0 + sx1) * 0.5, s0 + 0.005, 3.30),
              1.42, 0.74, 0.58, 0.045, WHITE, facing='-y')
    nstrips = 22
    sw = (sx1 - sx0) / nstrips
    for i in range(nstrips):
        cx = sx0 + (i + 0.5) * sw
        col = AWN_R if i % 2 == 0 else AWN_W
        m.beam('南超市雨棚条', (cx, yf, 2.72), (cx, yf - 1.05, 2.32), sw, 0.04, col)
        bx(m, '南超市雨棚垂沿', sx0 + i * sw, sx0 + (i + 1) * sw,
           yf - 1.07, yf - 1.03, 2.15, 2.32, col)

    # 中 2 跨：紫带快印立体字 + 中性招牌
    px0, px1 = edges[6] + 0.02, edges[7] - 0.02
    ps0, ps1 = yspan(yf, inward, -0.08, 0.04)
    bx(m, '南快印招牌', px0, px1, ps0, ps1, 2.95, 3.85, SIGN_PUR)
    text_line(m, '南快印字', '天润图文快印', ((px0 + px1) * 0.5, ps0 + 0.005, 3.40),
              0.38, 0.36, 0.08, 0.032, WHITE, facing='-y')
    bx(m, '南小铺招牌', edges[7] + 0.02, edges[8] - 0.02, ps0, ps1, 2.95, 3.85, SIGN_N)

    # 南面门牌（超市与快印分界砖柱处）
    plaque(m, '南门牌', edges[6], yf - 0.01, 2.32, facing='-y')

    # 逐跨立面填充
    g0, g1 = yspan(yf, inward, 0.26, 0.30)
    h0, h1 = yspan(yf, inward, 0.25, 0.31)
    bg0, bg1 = yspan(yf, inward, 0.55, 0.65)
    grv0, grv1 = yspan(yf, inward, 0.18, 0.22)
    grh0, grh1 = yspan(yf, inward, 0.175, 0.225)
    for i in range(len(edges) - 1):
        lo, hi = edges[i] + PIER * 0.5, edges[i + 1] - PIER * 0.5
        if i == 0:
            # 关东煮暖橙副招（下移至 z=1.62..2.14，完全露出在斜雨棚垂沿下方）
            os0, os1 = yspan(yf, inward, 0.06, 0.16)
            bx(m, '南关东煮副招', lo, hi, os0, os1, 1.62, 2.14, SIGN_ORG)
            text_line(m, '南关东煮字', '关东煮', ((lo + hi) * 0.5, os0 + 0.005, 1.88),
                      0.40, 0.34, 0.18, 0.032, CHARCOAL, facing='-y')
            bx(m, '南关东煮背墙', lo, hi, bg0, bg1, 0.0, 2.65, WARM)
        elif i < 8:
            bx(m, f'南商铺玻璃{i}', lo, hi, g0, g1, 0.10, 2.68, SHOPG)
            bx(m, f'南商铺横框{i}', lo, hi, h0, h1, 2.05, 2.11, STEEL)
            bx(m, f'南商铺下槛{i}', lo, hi, f0 + 0.04, f1 - 0.04, 0.0, 0.10, STEEL)
        else:
            bx(m, f'南栅栏背墙{i}', lo, hi, bg0, bg1, 0.0, top, DARK_INT)
            for j in range(1, 7):
                vx = lo + (hi - lo) * j / 7.0
                bx(m, f'南防盗竖杆{i}', vx - 0.0175, vx + 0.0175, grv0, grv1, 0.0, top, GRILLE)
            for hz in (0.95, 1.95, 2.95):
                bx(m, f'南防盗横杆{i}', lo, hi, grh0, grh1, hz, hz + 0.035, GRILLE)


def west_gable_and_luckin(m, rng):
    """西山墙（无窗粉红砖 + 白砖方格框 + 研8栋门牌）+ 西北角 L 形幸运咖立体字 + 小院树凳/圆桌/伞/消火栓/电动车。"""
    # 1. 西山墙（x=-117.48, y∈[598.29, 608.29]）二至九层：实心粉砖无窗 + 白砖框
    for k in range(1, LEVELS):
        z0 = GF + (k - 1) * FH
        z1 = z0 + FH - SLAB
        bx(m, f'西山墙{k}', -117.48, -117.24, 598.29, 608.29, z0, z1, BRICK)
    gf_wall(m, '西山墙首层', 598.29, 604.60, -117.48, +1, along='y')
    for tag, ya, yb, za in (
        ('西山白柱南', 598.35, 598.75, 0.0),
        ('西山白柱中', 603.10, 603.48, 0.0),
        ('西山白柱北', 607.83, 608.23, GF),
    ):
        bx(m, tag, -117.50, -117.48, ya, yb, za, ROOF_Z, WHITE)
    for k in range(1, LEVELS + 1):
        zh = GF + (k - 1) * FH
        for ya, yb in ((598.75, 603.10), (603.48, 607.83)):
            bx(m, f'西山白横带{k}', -117.50, -117.48, ya, yb, zh - SLAB, zh, WHITE)

    # 西山墙西南靠路门牌
    plaque(m, '西门牌', -117.49, 600.85, 2.65, facing='-x')

    # 2. 西北角 L 形转角幸运咖（WING 西北角 -117.48, 608.29）+ 3D 立体字
    bx(m, '幸运咖招牌北', -117.70, -110.20, 608.27, 608.55, 2.65, 3.85, SIGN_LK)
    bx(m, '幸运咖招牌西', -117.70, -117.46, 604.60, 608.27, 2.65, 3.85, SIGN_LK)
    text_line(m, '幸运咖字北', '幸运咖', (-112.40, 608.545, 3.25),
              0.82, 0.72, 0.22, 0.045, WHITE, facing='+y')
    text_line(m, '幸运咖副字北', '现磨咖啡', (-115.65, 608.545, 3.25),
              0.42, 0.40, 0.12, 0.036, WHITE, facing='+y')
    text_line(m, '幸运咖字西', '幸运咖', (-117.695, 606.43, 3.25),
              0.66, 0.64, 0.18, 0.042, WHITE, facing='-x')

    bx(m, '幸运咖背墙北', -116.40, -110.20, 607.05, 607.25, 0.0, 2.65, WARM)
    bx(m, '幸运咖背墙西', -116.40, -116.20, 604.60, 607.05, 0.0, 2.65, WARM)
    bx(m, '幸运咖顶棚', -117.46, -110.20, 607.25, 608.27, 2.58, 2.65, WOOD)
    bx(m, '幸运咖吧台北', -116.95, -110.60, 607.45, 607.95, 0.0, 1.02, WOOD)
    bx(m, '幸运咖吧台西', -117.20, -116.70, 604.90, 607.45, 0.0, 1.02, WOOD)
    for px, py in (
        (-117.46, 608.09), (-115.05, 608.09), (-112.60, 608.09),
        (-110.38, 608.09), (-117.46, 605.00),
    ):
        bx(m, '幸运咖木柱', px, px + 0.18, py, py + 0.18, 0.0, 2.58, WOOD)
    bx(m, '幸运咖蓝灯箱', -117.62, -117.48, 604.62, 605.32, 0.85, 2.45, BLUE_BOX)

    # 3. 幸运咖上方二层悬挑实心砖栏阳台 + 三至九层镂空阳台（含晾衣）
    w0, w1 = WING[1] + WT, -110.00
    bx(m, '北翼二层挑板', w0, w1, 608.29, 608.75, GF - SLAB, GF + 0.04, WHITE)
    bx(m, '北翼二层砖栏', w0, w1, 608.55, 608.73, GF + 0.04, GF + 1.05, BRICK)
    bx(m, '北翼二层压顶', w0 - 0.02, w1 + 0.02, 608.52, 608.76, GF + 1.05, GF + 1.13, WHITE)
    bx(m, '北翼二层侧栏左', w0, w0 + 0.20, 608.29, 608.55, GF + 0.04, GF + 1.05, BRICK)
    bx(m, '北翼二层侧栏右', w1 - 0.20, w1, 608.29, 608.55, GF + 0.04, GF + 1.05, BRICK)
    z0, z1 = GF, GF + FH - SLAB
    bx(m, '北翼二层后墙', w0, w1, 606.79, 607.01, z0, z1, BRICK_L)
    bx(m, '北翼二层门', -114.20, -113.25, 607.01, 607.06, z0, z0 + 2.15, GLASS)
    balcony_run(m, '北翼', w0, w1, 608.29, -1, 2, rng, floors=range(2, LEVELS))

    # 4. 主体西侧错台外墙白砖竖条 + 墙挂空调
    for ya, yb in ((608.40, 608.75), (612.20, 612.55), (616.10, 616.45)):
        bx(m, '主西白竖带', -110.02, -110.00, ya, yb, 0.0, ROOF_Z, WHITE)
    bx(m, '主西外墙空调', -110.35, -110.02, 609.00, 609.70, 3.10, 3.65, AC)

    # 5. 西北角铺砖小院 + 八角木树凳与标志性乔木 + 圆桌椅 + 折叠伞 + 消火栓 + 绿篱 + 4 辆电动车
    bx(m, '西北小院铺地', -117.50, -110.00, 608.29, 616.53, -0.30, 0.02, PATIO)
    cx, cy, r_bench = -112.40, 612.20, 0.85
    for i in range(8):
        a0 = i * math.pi / 4.0
        a1 = (i + 1) * math.pi / 4.0
        m.beam('小院木树凳',
               (cx + r_bench * math.cos(a0), cy + r_bench * math.sin(a0), 0.42),
               (cx + r_bench * math.cos(a1), cy + r_bench * math.sin(a1), 0.42),
               0.28, 0.07, WOOD)
        bx(m, '小院凳腿',
           cx + r_bench * math.cos(a0) - 0.04, cx + r_bench * math.cos(a0) + 0.04,
           cy + r_bench * math.sin(a0) - 0.04, cy + r_bench * math.sin(a0) + 0.04,
           0.02, 0.39, POST)
    tree(m, '小院树', cx, cy, 3.2, 2.05, rng)

    for tx, ty in ((-115.60, 611.60), (-115.60, 613.80)):
        m.cylinder('小院圆桌腿', (tx, ty, 0.02), (tx, ty, 0.70), 0.04, POST, sides=8)
        m.cylinder('小院圆桌面', (tx, ty, 0.70), (tx, ty, 0.75), 0.42, WOOD, sides=12)
        for ox, oy in ((-0.62, 0.0), (0.62, 0.0)):
            bx(m, '小院餐椅面', tx + ox - 0.19, tx + ox + 0.19, ty + oy - 0.19, ty + oy + 0.19, 0.42, 0.46, WOOD)
            bx(m, '小院餐椅腿', tx + ox - 0.16, tx + ox + 0.16, ty + oy - 0.16, ty + oy + 0.16, 0.02, 0.42, POST)

    # 折叠米色遮阳伞 + 红色室外消火栓 + 小院边缘绿篱
    bx(m, '小院伞座', -114.42, -113.98, 610.78, 611.22, 0.02, 0.14, POST)
    m.cylinder('小院伞杆', (-114.20, 611.00, 0.14), (-114.20, 611.00, 2.55), 0.03, POST, sides=6)
    m.cylinder('小院折叠伞', (-114.20, 611.00, 1.05), (-114.20, 611.00, 2.42), 0.16, UMBRELLA, sides=8)

    m.cylinder('小院消火栓', (-116.90, 616.00, 0.02), (-116.90, 616.00, 0.72), 0.11, FIRE_RED, sides=10)
    m.cylinder('小院消火栓帽', (-116.90, 616.00, 0.72), (-116.90, 616.00, 0.80), 0.14, FIRE_RED, sides=10)

    shrub_row(m, '小院绿篱', [
        (-117.30, 613.20, 0.42, 0.78),
        (-117.28, 614.15, 0.46, 0.86),
        (-117.30, 615.10, 0.42, 0.76),
    ], rng)

    # 小院北沿停放 4 辆电动车（避开树凳、桌椅与道路）
    for i, bx_pos in enumerate((-116.00, -115.10, -114.20, -113.25)):
        ebike(m, f'小院电动车{i}', bx_pos, 615.55,
              math.pi * 0.5 + rng.uniform(-0.18, 0.18), rng.choice(BIKE_COLORS))


def plain_face(m, tag, a0, a1, fixed, inward, along='x', windows=True):
    """实墙立面，每层开一处凹进窗。"""
    for k in range(1, LEVELS):
        z0 = GF + (k - 1) * FH
        z1 = z0 + FH - SLAB
        if not windows:
            if along == 'x':
                y0, y1 = yspan(fixed, inward, 0.0, 0.24)
                bx(m, f'{tag}墙{k}', a0, a1, y0, y1, z0, z1, BRICK)
            else:
                x0, x1 = xspan(fixed, inward, 0.0, 0.24)
                bx(m, f'{tag}墙{k}', x0, x1, a0, a1, z0, z1, BRICK)
            continue
        width = a1 - a0
        ww = min(1.60, max(0.90, width * 0.34))
        mid = (a0 + a1) * 0.5
        lo, hi = mid - ww * 0.5, mid + ww * 0.5
        if along == 'x':
            y0, y1 = yspan(fixed, inward, 0.0, 0.24)
            g0, g1 = yspan(fixed, inward, 0.10, 0.14)
            bx(m, f'{tag}窗左{k}', a0, lo, y0, y1, z0, z1, BRICK)
            bx(m, f'{tag}窗右{k}', hi, a1, y0, y1, z0, z1, BRICK)
            bx(m, f'{tag}窗下{k}', lo, hi, y0, y1, z0, z0 + 0.95, BRICK)
            bx(m, f'{tag}窗上{k}', lo, hi, y0, y1, z0 + 2.45, z1, BRICK)
            bx(m, f'{tag}玻璃{k}', lo, hi, g0, g1, z0 + 0.95, z0 + 2.45, GLASS)
        else:
            x0, x1 = xspan(fixed, inward, 0.0, 0.24)
            g0, g1 = xspan(fixed, inward, 0.10, 0.14)
            bx(m, f'{tag}窗左{k}', x0, x1, a0, lo, z0, z1, BRICK)
            bx(m, f'{tag}窗右{k}', x0, x1, hi, a1, z0, z1, BRICK)
            bx(m, f'{tag}窗下{k}', x0, x1, lo, hi, z0, z0 + 0.95, BRICK)
            bx(m, f'{tag}窗上{k}', x0, x1, lo, hi, z0 + 2.45, z1, BRICK)
            bx(m, f'{tag}玻璃{k}', g0, g1, lo, hi, z0 + 0.95, z0 + 2.45, GLASS)


def shed_wall(m, tag, a0, a1, yf, inward, doors=()):
    """车棚段与凹角处的首层实墙：顶高收至楼板底面并与上层外皮齐平，门洞做成凹进门套。"""
    y0, y1 = yspan(yf, inward, 0.0, WT)
    top = GF - SLAB
    dh = 2.20
    cur = a0
    for dc, dw in doors:
        d0, d1 = dc - dw * 0.5, dc + dw * 0.5
        bx(m, f'{tag}墙', cur, d0, y0, y1, 0.0, top, BRICK)
        bx(m, f'{tag}门过梁', d0, d1, y0, y1, dh, top, BRICK)
        dg0, dg1 = yspan(yf, inward, 0.08, 0.12)
        bx(m, f'{tag}门扇', d0, d1, dg0, dg1, 0.0, dh, SHOPG)
        cur = d1
    bx(m, f'{tag}墙', cur, a1, y0, y1, 0.0, top, BRICK)


def north_bike_sheds(m, x0, x1, rng):
    """北面双排敞开式铁皮自行车棚（对照 8栋背面.jpg）：含充电桩、红灭火器与 32 辆电动车。"""
    bx(m, '北车棚铺装', x0, x1, 617.15, 622.35, -0.30, 0.0, CONC)
    bx(m, '北车棚黄线内', x0, x1, 618.96, 619.04, 0.005, 0.02, YELLOW_LINE)
    bx(m, '北车棚黄线外', -107.0, -58.0, 620.34, 620.42, 0.005, 0.02, YELLOW_LINE)

    # 内排：靠墙高 3.22 -> 通道低 2.68
    iy0, iy1, iz0, iz1 = 616.55, 619.03, 3.22, 2.68
    span1 = x1 - x0
    m.beam('北内棚顶', ((x0 + x1) * 0.5, iy0, iz0), ((x0 + x1) * 0.5, iy1, iz1),
           span1 - 0.04, 0.05, SHED)
    for t in (0.30, 0.72):
        py = iy0 + (iy1 - iy0) * t
        pz = iz0 + (iz1 - iz0) * t - 0.03
        m.beam('北内棚檩', (x0 + 0.06, py, pz), (x1 - 0.06, py, pz), 0.06, 0.08, POST)
    n1 = max(2, round(span1 / 3.6))
    inner_walls = []
    for i in range(n1 + 1):
        px = x0 + 0.12 + (span1 - 0.24) * i / n1
        zt = iz0 + (iz1 - iz0) * ((618.92 - iy0) / (iy1 - iy0)) - 0.002
        bx(m, f'北内棚柱{i}', px - 0.045, px + 0.045, 618.875, 618.965, -0.35, zt, POST)
        if i % 2 == 0 and 0 < i < n1:
            bx(m, f'北内棚隔墙{i}', px - 0.04, px + 0.04, 616.75, 618.84, -0.05, 2.05, SHEDG)
            inner_walls.append(px)
            # 充电桩控制箱（白箱 + 蓝面板 + 线管）
            bx(m, f'北内充电桩{i}', px + 0.04, px + 0.16, 617.65, 618.00, 1.15, 1.62, WHITE)
            bx(m, f'北内充电屏{i}', px + 0.16, px + 0.18, 617.71, 617.94, 1.24, 1.54, CHARGER_B)
            m.cylinder(f'北内充电管{i}', (px + 0.10, 617.82, 1.62), (px + 0.10, 617.82, 2.86), 0.018, POST, sides=6)
            if len(inner_walls) % 2 == 1:
                m.cylinder(f'北内灭火器{i}', (px - 0.14, 618.68, 0.02), (px - 0.14, 618.68, 0.50), 0.075, FIRE_RED, sides=8)
                m.cylinder(f'北内灭火器阀{i}', (px - 0.14, 618.68, 0.50), (px - 0.14, 618.68, 0.58), 0.035, POST, sides=6)

    # 内排 18 辆电动车（避开隔墙 X）
    placed = 0
    cand_x = x0 + 1.2
    while placed < 18 and cand_x < x1 - 1.2:
        if all(abs(cand_x - wx) > 0.65 for wx in inner_walls):
            ebike(m, f'内排电动车{placed}', cand_x, 617.76 + rng.uniform(-0.10, 0.10),
                  -math.pi * 0.5 + rng.uniform(-0.14, 0.14), rng.choice(BIKE_COLORS))
            placed += 1
            cand_x += 2.65
        else:
            cand_x += 1.0

    # 外排：中间 1.35 m 通道后，靠近路边（x∈[-107.0, -58.0], y∈[620.38, 622.28]）
    ox0, ox1 = -107.0, -58.0
    oy0, oy1, oz0, oz1 = 620.38, 622.28, 2.72, 2.52
    span2 = ox1 - ox0
    m.beam('北外棚顶', ((ox0 + ox1) * 0.5, oy0, oz0), ((ox0 + ox1) * 0.5, oy1, oz1),
           span2 - 0.04, 0.05, SHED)
    for t in (0.28, 0.72):
        py = oy0 + (oy1 - oy0) * t
        pz = oz0 + (oz1 - oz0) * t - 0.03
        m.beam('北外棚檩', (ox0 + 0.06, py, pz), (ox1 - 0.06, py, pz), 0.06, 0.08, POST)
    n2 = max(2, round(span2 / 4.0))
    outer_walls = []
    for i in range(n2 + 1):
        px = ox0 + 0.12 + (span2 - 0.24) * i / n2
        for ry in (620.48, 622.18):
            zt = oz0 + (oz1 - oz0) * ((ry - oy0) / (oy1 - oy0)) - 0.002
            bx(m, f'北外棚柱{i}', px - 0.04, px + 0.04, ry - 0.04, ry + 0.04, -0.35, zt, POST)
        if i % 2 == 0 and 0 < i < n2:
            bx(m, f'北外棚隔墙{i}', px - 0.04, px + 0.04, 620.54, 622.12, -0.05, 1.85, SHEDG)
            outer_walls.append(px)
            bx(m, f'北外充电桩{i}', px + 0.04, px + 0.16, 621.15, 621.48, 1.05, 1.50, WHITE)
            bx(m, f'北外充电屏{i}', px + 0.16, px + 0.18, 621.21, 621.42, 1.13, 1.42, CHARGER_B)

    # 外排 14 辆电动车（严格留在 y < 622.30 内，不越北路缘）
    placed = 0
    cand_x = ox0 + 1.1  # 首车避让路灯，并为末端第十四辆留位
    while placed < 14 and cand_x < ox1 - 1.4:
        if all(abs(cand_x - wx) > 0.65 for wx in outer_walls):
            ebike(m, f'外排电动车{placed}', cand_x, 621.30 + rng.uniform(-0.08, 0.08),
                  math.pi * 0.5 + rng.uniform(-0.14, 0.14), rng.choice(BIKE_COLORS))
            placed += 1
            cand_x += 3.15
        else:
            cand_x += 1.0


def gf_wall(m, tag, a0, a1, fixed, inward, along='x', thick=0.24):
    """首层实墙（无窗）：与上层墙外皮及转角齐平，顶高收至楼板底面（GF - SLAB）。"""
    if along == 'x':
        y0, y1 = yspan(fixed, inward, 0.0, thick)
        bx(m, tag, a0, a1, y0, y1, 0.0, GF - SLAB, BRICK)
    else:
        x0, x1 = xspan(fixed, inward, 0.0, thick)
        bx(m, tag, x0, x1, a0, a1, 0.0, GF - SLAB, BRICK)


def roof(m):
    """女儿墙沿屋面外轮廓 + 抬高浅黄屋面楼梯间 + 生活水箱。"""
    z = ROOF_Z
    t = 0.18
    verts = (
        (-117.48, 598.29, 608.29, +1),
        (-110.00, 608.29, 616.53, +1),
        (-56.85, 598.29, 606.48, -1),
        (-51.62, 606.48, 610.92, -1),
        (-55.62, 614.68, 616.53, -1),
        (-49.30, 610.92, 614.68, -1),
    )
    for x, y0, y1, inward in verts:
        x0, x1 = xspan(x, inward, 0.0, t)
        bx(m, '竖女儿墙', x0, x1, y0, y1, z, z + PARAPET, BRICK)
        c0, c1 = xspan(x, inward, -0.06, t - 0.005)
        bx(m, '竖女儿墙压顶', c0, c1, y0 + 0.005, y1 - 0.005,
           z + PARAPET, z + PARAPET + 0.08, WHITE)
    horzs = (
        (598.29, -117.30, -57.03, +1),
        (606.48, -57.03, -51.80, +1),
        (610.92, -51.80, -49.48, +1),
        (614.68, -49.48, -55.80, -1),
        (616.53, -55.80, -109.82, -1),
        (608.29, -109.82, -117.30, -1),
    )
    for y, a, b, inward in horzs:
        y0, y1 = yspan(y, inward, 0.0, t)
        bx(m, '横女儿墙', min(a, b), max(a, b), y0, y1, z, z + PARAPET, BRICK)
        c0, c1 = yspan(y, inward, -0.06, t - 0.005)
        bx(m, '横女儿墙压顶', min(a, b) + 0.005, max(a, b) - 0.005, c0, c1,
           z + PARAPET, z + PARAPET + 0.08, WHITE)
    for tag, x0, x1, y0, y1 in (('西梯间', -107.6, -103.2, 613.0, 616.2),
                                ('东梯间', -56.6, -52.6, 607.2, 611.6)):
        bx(m, f'{tag}体块', x0, x1, y0, y1, ROOF_Z, ROOF_Z + 3.55, CREAM)
        bx(m, f'{tag}顶板', x0 - 0.10, x1 + 0.10, y0 - 0.10, y1 + 0.10,
           ROOF_Z + 3.55, ROOF_Z + 3.70, WHITE)
    for i, (x, y) in enumerate(((-95.0, 610.0), (-90.0, 610.0), (-70.0, 610.0))):
        bx(m, f'水箱架{i}', x - 0.7, x + 0.7, y - 0.7, y + 0.7, ROOF_Z, ROOF_Z + 0.45, STEEL)
        m.cylinder(f'水箱{i}', (x, y, ROOF_Z + 0.45), (x, y, ROOF_Z + 1.95), 1.15, WHITE, sides=14)


def build(m):
    rng_cloth = random.Random(80808)
    rng_props = random.Random(80809)
    m.site(SITE[0], SITE[1], SITE[2], pad=SITE[3])
    plates(m)
    s0, s1 = WING[1] + WT, -56.85 - WT
    n0, n1 = -110.00 + WT, -55.62 - WT
    balcony_run(m, '南面', s0, s1, 598.29, +1, 16, rng_cloth)
    balcony_run(m, '北面', n0, n1, 616.53, -1, 14, rng_cloth)
    # 东端二级退台与短边（已验收保持无缝闭合）
    plain_face(m, '东阶二三南', -56.85, -51.62 - WT, 606.48, +1)
    plain_face(m, '东阶三南', -51.62, -49.30 - WT, 610.92, +1)
    plain_face(m, '东阶二三北', -55.62, -49.30 - WT, 614.68, -1)
    plain_face(m, '东山墙', 610.92, 614.68, -49.30, -1, along='y')
    plain_face(m, '主体东错台', 598.29, 606.48, -56.85, -1, along='y')
    plain_face(m, '主西上错台', 608.29, 616.53, -110.00, +1, along='y', windows=False)
    plain_face(m, '东阶一东', 614.68, 616.53, -55.62, -1, along='y', windows=False)
    plain_face(m, '东阶二东', 606.48, 610.92, -51.62, -1, along='y', windows=False)
    # 首层封墙（与上层墙外皮及转角齐平）
    gf_wall(m, '东山墙首层', 610.92, 614.68, -49.30, -1, along='y')
    gf_wall(m, '主体东首层', 598.29, 606.48, -56.85, -1, along='y')
    gf_wall(m, '主西上首层', 608.29, 616.53, -110.00, +1, along='y')
    gf_wall(m, '东阶一东首层', 614.68, 616.53, -55.62, -1, along='y')
    gf_wall(m, '东阶二东首层', 606.48, 610.92, -51.62, -1, along='y')
    gf_wall(m, '东阶二三南首层', -56.85, -51.62 - WT, 606.48, +1)
    gf_wall(m, '东阶三南首层', -51.62, -49.30 - WT, 610.92, +1)
    gf_wall(m, '东阶二三北首层', -55.62, -49.30 - WT, 614.68, -1)
    # 南面首层底商 + 立体字 + 下移关东煮 + 南门牌
    g_s, _ = grid(s0, s1, 16)
    south_ground_floor(m, s0, s1, 598.29, g_s)
    # 西山墙（无窗白框粉砖 + 西门牌）+ 西北角 L 形幸运咖（立体字）+ 二层砖栏阳台 + 小院全套道具
    west_gable_and_luckin(m, rng_cloth)
    # 北面整段：实墙三门 + 北门牌 + 双排敞开式铁皮车棚（充电桩/灭火器/32 辆电动车）
    span_n = n1 - n0
    shed_wall(m, '北车棚楼墙', n0, n1, 616.53, -1,
              doors=((n0 + span_n * 0.22, 1.60),
                     (n0 + span_n * 0.50, 1.60),
                     (n0 + span_n * 0.78, 1.60)))
    plaque(m, '北门牌', n0 + span_n * 0.50 + 1.45, 616.54, 2.55, facing='+y')
    north_bike_sheds(m, n0, n1, rng_props)
    # 东北角与西南角补齐实拍可见绿化乔木与灌木绿篱（严格避开北路缘 y=622.55 与相机视线）
    tree(m, '东北角树', -54.30, 618.20, 2.85, 1.85, rng_props)
    shrub_row(m, '东北绿篱', [
        (-55.10, 615.50, 0.48, 0.88),
        (-54.20, 615.65, 0.52, 0.96),
        (-53.30, 615.40, 0.46, 0.84),
    ], rng_props)
    tree(m, '西南角树', -121.60, 601.50, 3.40, 1.95, rng_props)
    roof(m)
