# SPDX-License-Identifier: MIT
"""泰山一路与泰山公寓一路之间的架空层、院落和沿街立面。依据见 evidence.md。"""
from math import cos, sin, pi, tau, sqrt
import json
from pathlib import Path

# 西端 x=0。y 正向为北侧阳台。入口处 z=0，最后加上对应地坪到门槛的高度。
# 编号，轮廓，西东向中心，南北向中心，长度，宽度，旋角，门槛相对地坪高度，长边分组
DORMS = (
    (3, "205381524", 852.132, -540.438, 45.650, 21.640, 0.0, 4.70, 6),
    (4, "205381525", 852.598, -505.0975, 44.426, 19.738, -.01497, 5.08, 6),
    (7, "205502536", 918.098, -541.703, 53.389, 21.085, -.01710, 1.87, 7),
    (8, "205502535", 917.540, -504.973, 52.756, 20.459, .01888, .72, 7),
)
NAMES = {3: "泰山 3 栋 · 西侧橙门与东阶", 4: "泰山 4 栋 · 学生社区服务中心",
         7: "泰山 7 栋 · 西入口与通廊", 8: "泰山 8 栋 · 北侧工作室与架空层"}
IVORY = "#E5E4DE"
EDGE = "#C9C9C5"
BAND = "#9FA6A6"
BLUE = "#4FA7BC"
DARK = "#314347"
ALU = "#CED3D0"
METAL = "#BFC1BF"
STONE = "#C4BDAE"
PIPE = "#AC3835"
GLASS = "#466064"
OCHRE = "#C58B37"
FLOOR, PITCH = 3.72, 3.07
ROOF = FLOOR + 6 * PITCH
SIDES = (-1, 1)


class Frame:
    """Local dorm axes. Keep the same origin and yaw for every editable detail."""

    def __init__(self, m, info):
        n, pad, x, y, w, d, yaw, sill, bays = info
        self.m, self.n, self.w, self.h, self.yaw = m, n, w, d / 2, yaw
        self.c, self.s = cos(yaw), sin(yaw)
        self.x, self.y = x - w * self.c / 2, y - w * self.s / 2
        self.sill, self.bays = sill, bays
        self.step = (w - 3.80) / bays
        m.site(f"ts-dorm-{n:02}", NAMES[n], (x, y), pad=pad)

    @classmethod
    def parking(cls, m):
        b = cls.__new__(cls)
        b.m, b.x, b.y, b.yaw, b.sill, b.c, b.s = m, 891.64, -523.20, 0, .815, 1., 0.
        m.site("ts-park-78", "泰山 7、8 栋之间 · 双列车棚", (914.86, b.y), pad="205502535")
        return b

    def p(self, x, y, z):
        return self.x + x * self.c - y * self.s, self.y + x * self.s + y * self.c, z + self.sill

    def box(self, label, x, y, z, w, d, h, color):
        self.m.box(label, self.p(x, y, z), (w, d, h), color, yaw=self.yaw)

    def mesh(self, label, pts, faces, color):
        # Aprons share buried corners. Keep only the vertices actually used by faces.
        indices = sorted({i for face in faces for i in face})
        remap = {old: new for new, old in enumerate(indices)}
        self.m.mesh(label, [self.p(*pts[i]) for i in indices],
                    [tuple(remap[i] for i in face) for face in faces], color)

    def beam(self, label, a, b, width, depth, color):
        self.m.beam(label, self.p(*a), self.p(*b), width, depth, color)

    def pipe(self, label, a, b, radius, color, sides=8):
        self.m.cylinder(label, self.p(*a), self.p(*b), radius, color, sides=sides)

    def bay_x(self, j):
        return 1.90 + self.step * j



def fan_face(b, cx, d, z, sign, case):
    """A round pressed surround and removable grating above the fan hub."""
    n = 20
    pts = [(cx+r*cos(a*tau/n), sign*(d+dy), z+r*sin(a*tau/n))
           for r, dy in ((.258, -.012), (.252, .016), (.226, .025)) for a in range(n)]
    faces = []
    for j in range(2):
        for a in range(n):
            c, q = j*n+a, j*n+(a+1)%n
            faces.append((c, c+n, q+n, q))
    b.mesh("室外机圆形钢压圈", pts, faces if sign > 0 else [f[::-1] for f in faces], case)
    b.pipe("室外机风栅", (cx, sign*(d-.017), z), (cx, sign*(d+.002), z), .236, "#384747", 16)
    b.pipe("风机电机壳", (cx, sign*d, z), (cx, sign*(d+.026), z), .067, "#90928A", 10)
    for i in range(-4, 5):
        zz = i*.046
        b.box("出风钢格栅", cx, sign*(d+.024), z+zz,
              2*sqrt(.232**2-zz**2), .016, .013, "#939C99")
    for t in SIDES:
        b.box("风栅纵撑", cx+.107*t, sign*(d+.033), z, .012, .013, .425, "#899390")


def air_pair(b, sign, x, z):
    """Paired compressor units on a shared steel shelf, with return lines into the pier."""
    h = b.h
    b.box("空调双机架", x, sign*(h+.23), z+.48, 2.10, .49, .064, DARK)
    for k in SIDES:
        cx = x+k*.522
        case = ("#D4D5CC", "#C9D0CE", "#DADBD3")[int(x+2*z+k)%3]
        b.box("冷凝机箱", cx, sign*(h+.223), z+.841, .854, .37, .654, case)
        b.box("机箱钢顶盖", cx, sign*(h+.223), z+1.167, .872, .391, .031, case)
        fx = cx-.074*k
        fan_face(b, fx, h+.417, z+.837, sign, case)
        b.box("外机检修面板", cx+.307*k, sign*(h+.414), z+.838, .154, .026, .484, "#B7BBB7")
        for i in range(4):
            b.box("检修短压槽", cx+.303*k, sign*(h+.426), z+.927+.028*i, .104, .016, .011, "#777F80")
        b.box("外机侧铭牌", cx+.306*k, sign*(h+.431), z+.743, .088, .011, .036, "#54878C")
        b.beam("机架斜撑", (x+k*.86, sign*h, z+.12),
               (x+k*.86, sign*(h+.42), z+.475), .047, .047, DARK)
        b.box("外机托架钢脚", x+k*.86, sign*h, z+.31, .073, .07, .441, DARK)
        path = [(cx+k*.41, sign*(h+.136), z+.711), (cx+k*.486, sign*(h+.153), z+.7),
                (cx+k*.572, sign*(h+.109), z+.562), (cx+k*.588, sign*(h-.036), z+.513)]
        for a, c in zip(path, path[1:]):
            b.pipe("外机保温软管", a, c, .027, "#BCBFB1", 6)

def service_core(b, x, sign):
    """Two genuine recessed high lights, a narrow divider and a continuous return."""
    h = b.h
    b.box("竖带内墙", x, sign*(h-.829), (ROOF+FLOOR)/2,
          2.60, 1.492, ROOF-FLOOR, IVORY)
    end = 0
    for i in range(6):
        z = i*PITCH+2.24
        lower = z-.230
        b.box("竖带窗间白砖", x, sign*(h-.021), FLOOR+(end+lower)/2, 2.60, .154, lower-end, IVORY)
        for k in SIDES:
            b.box("高窗洞口边墙", x+k*1.194, sign*(h-.021), FLOOR+z, .212, .154, .46, IVORY)
            cx = x+.67*k
            b.box("高窗玻璃", cx, sign*(h-.054), FLOOR+z, .841, .036, .431, GLASS)
            b.box("高窗推拉扇", cx+k*.089, sign*(h-.016), FLOOR+z, .037, .057, .455, ALU)
            for t in SIDES:
                b.box("高窗推拉槽", cx, sign*(h-.005), FLOOR+z+t*.201, .864, .097, .051, ALU)
                b.box("高窗竖铝框", cx+.402*t, sign*(h-.011), FLOOR+z, .044, .085, .422, ALU)
            b.box("高窗灰石窗台", cx, sign*(h+.029), FLOOR+lower, .947, .209, .057, EDGE)
            b.box("高窗下口暗线", cx, sign*(h+.056), FLOOR+lower-.047, .917, .047, .016, BAND)

        b.box("高窗洞口边墙", x, sign*(h-.021), FLOOR+z, .51, .154, .46, IVORY)
        end = z+.230
    b.box("竖带窗间白砖", x, sign*(h-.021), (FLOOR+end+ROOF)/2, 2.60, .154, ROOF-FLOOR-end, IVORY)
    # End-on views show alternating horizontal courses interrupted by high windows.
    for i in range(6):
        for l in range(14):
            if l in (9, 10, 11):
                continue
            b.box("浅色竖带砖缝", x, sign*(h+.054), FLOOR+i*PITCH+(l+.37)*PITCH/14,
                  2.594, .005, .008, "#CCC9C3")


def balcony_life(b, sign, i, j, x, z):
    # Only the filmed court sides and Zijing Road. Arrangement and colours are illustrative.
    if (b.n == 7 and sign > 0) or b.n == 8:
        key = (i*11 + j*13 + b.n*7 + sign) % 19
        if key < 9:
            k = 1 if key%2 else -1
            cx = x+k*1.13
            y = sign*(b.h-.591)
            b.box("晾衣杆", cx, y, z+2.711, 1.993, .042, .041, ALU)
            for r in (1, -1):
                b.box("晾衣杆吊架", cx+r*.759, y, z+2.858, .028, .03, .32, ALU)
            palette = ("#E3D2BD", "#516B7A", "#9BA697", "#E6DED3", "#5A5659", "#B8C4C5")
            for r in range(1+key%3):
                height = .647 + ((key+r+j)%5)*.11
                xx, zz = cx+(r-1)*.49, z+2.711
                tint = palette[(key+r)%6]
                drape(b, xx, y+.014*(r-1), zz, height, tint, key+r)

def drape(b, x, y, z, height, tint, key):
    # A gently pleated hanging textile with independently curled free edges.
    for k in SIDES:
        b.pipe("衣架钢丝", (x, y, z-.025), (x+k*.195, y, z-.132), .009, ALU, 6)
    b.pipe("衣架底杆", (x-.194, y, z-.132), (x+.194, y, z-.132), .011, BAND, 6)
    pts, faces = [], []
    for i in range(10):
        t = i/9.-.5
        for j in range(6):
            h = j/5
            pts.append((x+t*(.37+h*.052)-.043*h*h*cos(key),
                        y+.028*sin(i*1.69+.38*h+key)+.012*h*sin(j+key),
                        z-.109-h*height-.029*abs(t)-.017*sin(i+key)*h))
            if i and j:
                m = 6*i+j
                faces += [(m-7, m-1, m), (m, m-6, m-7)]
    b.mesh("阳台晾晒织物", pts, faces, tint)


def balcony_door(b, sign, x, z, i, j):
    face = b.h-1.54
    span = b.step*.5-1.308
    b.box("阳台门上梁", x, sign*(face-.124), z+2.914, 2*span, .355, .282, EDGE)
    b.box("阳台门中柱", x, sign*(face-.093), z+1.491, .166, .417, 2.784, IVORY)
    for k in SIDES:
        open_sash = (j*7+i*11+b.n*3+k+sign)%5 == 1
        shade = ("#3C5157", "#445357", "#547073", "#31464D")[(i+j+k+sign)%4]
        cx, w = x+k*(span+.078)*.5, span-.084
        b.box("阳台玻璃后衬", cx, sign*(face-.277), z+1.475, w, .038, 2.668, shade)
        b.box("阳台门洞返墙", cx+k*(w*.5-.093), sign*(face-.087),
              z+1.493, .188, .412, 2.756, EDGE)
        cx -= k*.09
        w -= .184
        for t in SIDES:
            b.box("阳台门框铝边", cx+t*(w*.5-.021), sign*face, z+1.481, .054, .116, 2.681, ALU)
        for h in (.199, 2.326, 2.774):
            b.box("阳台气窗横梃", cx, sign*face, z+h, w, .143, .066, ALU)
        for t in SIDES:
            shift = .265 if open_sash and t == 1 else 0.
            xx, plane = cx+w*t*.25-shift, sign*(face+t*.024)
            b.box("阳台推拉玻璃", xx, plane, z+1.255, w*.5-.034, .021, 2.074, shade)
            b.box("阳台推拉门竖框", cx+t*.023-shift, plane, z+1.256, .048, .081, 2.107, ALU)
            if shift:
                b.box("推扇外侧铝边", cx+w*.5-shift, plane, z+1.256, .056, .074, 2.106, ALU)
        b.box("推拉门内扣", cx-.019, sign*(face+.044), z+1.353, .048, .031, .117, DARK)
        if (b.n+i+k+j*3)%4:
            b.box("阳台上亮窗玻", cx, sign*(face-.017), z+2.555, w-.042, .035, .377, shade)
        else:
            a, c = sign*face, sign*(face+.149)
            b.beam("阳台微开气窗", (cx, a, z+2.741), (cx, c, z+2.399), w-.043, .034, shade)
            for t in SIDES:
                b.beam("气窗铝边", (cx+t*(w*.5-.033), a, z+2.749),
                       (cx+t*(w*.5-.033), c, z+2.393), .033, .045, ALU)
            b.box("气窗下铝框", cx, c, z+2.397, w-.033, .062, .046, ALU)


def end_sash(b, x, y, z, end, opened):
    """West and east return. Open sashes have separate glass, rail and stay geometry."""
    front = x+end*.043
    b.box("窄窗洞口暗线", x+end*.004, y, z, .031, .527, 1.349, "#2F4346")
    b.box("山墙背窗玻璃", front, y, z, .028, .46, 1.301, "#526A6C")
    for k in SIDES:
        b.box("山墙钢窗框", front, y+k*.232, z, .159, .046, 1.335, DARK)
        b.box("窄窗铝横框", front, y, z+k*.648, .138, .494, .054, DARK)
    b.box("窄窗灰石窗台", x+end*.082, y, z-.707, .217, .634, .079, BAND)
    if not opened:
        return
    a, c = x+end*.106, x+end*.342
    b.beam("山墙微开气窗", (a, y, z+.631), (c, y, z-.549), .444, .024, "#465559")
    for k in SIDES:
        b.beam("山墙外推窗扇", (a, y+k*.227, z+.66), (c, y+k*.227, z-.544), .046, .048, DARK)
        b.beam("外推窗铝支撑", (a, y+k*.219, z-.469), (c-end*.027, y+k*.219, z-.349),
               .021, .02, ALU)
    b.box("外推窗下框", c, y, z-.554, .049, .49, .062, DARK)


def side_bays(b, sign):
    h, w, step = b.h, b.w, b.step
    # Solid wings behind the actual balcony recesses, stopping short of the open spine.
    deep = h - 1.54
    b.box("南北两翼", w/2, sign*(deep-.291+3.32)/2, (ROOF+FLOOR)/2,
          w, deep-.291-3.32, ROOF-FLOOR, "#DDDCD6")
    b.box("女儿墙内屋面", w/2, sign*(h+2.07)/2, ROOF+.061,
          w+.035, h-2.07, .145, "#A9ADAA")
    b.box("蓝带顶压边", w/2, sign*(h-.09), ROOF+.405, w, .18, .59, IVORY)
    b.box("内院顶压边", w/2, sign*2.16, ROOF+.395, w, .17, .57, IVORY)
    # Integral tiled piers. Slightly proud of the blue balcony fronts in the footage.
    for j in range(b.bays+1):
        x = b.bay_x(j)
        end = j == 0 or j == b.bays
        b.box("架空层白砖柱", x, sign*(h-.93), FLOOR/2, .62, .66, FLOOR, IVORY)
        b.box("架空柱灰石勒脚", x, sign*(h-.93), .17, .674, .687, .341, "#A7A59F")
        tile_end(b, x-.31, *sorted((sign*(h-1.26), sign*(h-.60))), .339, 3.337, -1)
        side_joints(b, x-.309, x+.309, sign*(h-.6), .339, 3.337, sign)
        if end:
            px = 1.60 if j == 0 else w-1.60
            b.box("外墙白砖竖带", px, sign*(h-.742), (ROOF+FLOOR)/2,
                  3.20, 1.595, ROOF-FLOOR, IVORY)
            side_joints(b, px-1.6, px+1.6, sign*(h+.0555), FLOOR, ROOF, sign)
            b.box("边翼窗侧抹灰", px, sign*(h-1.671), (ROOF+FLOOR)/2,
                  3.201, .339, ROOF-FLOOR, IVORY)
        else:
            service_core(b, x, sign)
        if b.n in (7, 8) and j%2 == 1:
            for k in (0, 1):
                b.pipe("架空层排水立管", (x+.445+k*.177, sign*(h-.731), .007),
                       (x+.445+k*.177, sign*(h-.731), FLOOR+.044), .063,
                       (IVORY, "#91A9AA")[k])
    for j in range(b.bays):
        x = b.bay_x(j+.5)
        b.box("阳台中隔墙", x, sign*(h-.839), (ROOF+FLOOR)/2,
              .18, 1.417, ROOF-FLOOR, EDGE)

        for i in range(6):
            z = FLOOR+i*PITCH
            b.box("内凹阳台楼板", x, sign*(h-.936), z+.06,
                  step-2.588, 1.846, .19, EDGE)
            b.box("蓝砖阳台栏板", x, sign*(h-.094), z+.711,
                  step-2.59, .184, 1.134, BLUE)
            air_pair(b, sign, x, z)
            balcony_life(b, sign, i, j, x, z)
            balcony_door(b, sign, x, z, i, j)
            b.box("蓝砖压顶", x, sign*(h-.079), z+1.277, step-2.59, .248, .069, "#87B5B8")
            b.box("栏板下口滴水", x, sign*(h-.011), z+.105, step-2.592, .055, .021, "#8BA2A5")
            for jh in range(5):
                b.box("栏板蓝砖横缝", x, sign*(h-.0025), z+.274+jh*.2,
                      step-2.597, .005, .008, "#5EA1B1")

    b.box("架空层外檐梁", w/2, sign*(h-.92), FLOOR-.18, w, .69, .39, EDGE)


def spine(b):
    """Open-to-sky corridor with cross galleries and short recessed parapet returns."""
    w = b.w
    for sign in SIDES:
        for x in (1.36, w-1.36):
            b.box("内廊端部收口", x, sign*3.23, (ROOF+FLOOR)/2, 2.72, .21, ROOF-FLOOR, IVORY)
        for i in range(6):
            z = FLOOR+i*PITCH
            b.box("天井层板", w/2, sign*2.70, z+.015, w-5.16, 1.42, .205, EDGE)
            b.box("天井内廊矮墙", w/2, sign*2.09, z+.686, w-8.98, .17, 1.15, IVORY)
            for j in range(b.bays):
                x = b.bay_x(j+.5)
                b.box("内廊门洞", x, sign*3.294, z+1.346, 1.154, .079, 2.467, GLASS)
                b.box("内廊气窗横梃", x, sign*3.243, z+2.246, 1.176, .044, .069, IVORY)
                b.box("内廊高窗", x+1.88, sign*3.302, z+2.201, 1.148, .054, .547, DARK)
            for x in (1.32, w-1.32):
                b.box("端廊折返栏板", x, sign*3.114, z+.636, 2.64, .158, 1.29, IVORY)
        b.box("天井地层通梁", w/2, sign*3.38, FLOOR-.169, w-.02, .48, .38, EDGE)
        for j in range(b.bays+1):
            b.box("通廊内柱", b.bay_x(j), sign*3.386, FLOOR/2, .43, .46, FLOOR, IVORY)
    for end in SIDES:
        x = 3.54 if end < 0 else w-3.54
        for i in range(7):
            z = FLOOR+i*PITCH
            b.box("东西端跨廊", x, 0, z+.016, 1.966, 6.57, .229, EDGE)
            tile_end(b, x+end*1.0255, -3.142, 3.142, z+.137, z+(1.267 if i < 6 else 1.163), end)
            b.box("跨廊石压顶", x+end*.936, 0, z+(1.292 if i < 6 else 1.208), .225, 6.314, .06, EDGE)
            b.box("端廊凹口白栏", x+end*.934, 0, z+.642,
                  .183, 6.285, 1.262 if i < 6 else 1.08, IVORY)
    # Two thin ceramic bands occur together every other storey on the end walls.
    for end in SIDES:
        x = .0 if end < 0 else w
        for sign in SIDES:
            y = sign*(3.32+b.h)/2
            for i in (0, 2, 4, 6):
                for j in (-1, 1):
                    b.box("山墙双灰线", x+end*.014, y, FLOOR+i*PITCH+.31+j*.181,
                          .052, b.h-3.32, .112, BAND)
            for i in range(6):
                end_sash(b, x, sign*(b.h-1.23), FLOOR+i*PITCH+1.86, end,
                         end < 0 and (i+b.n+sign)%3)

            b.box("山墙雨水管", x+end*.104, sign*(b.h-1.57), (FLOOR+ROOF)/2,
                  .117, .112, ROOF-FLOOR+.38, EDGE)
            tile_end(b, x, *sorted((sign*3.32, sign*b.h)), FLOOR, ROOF+.314, end)
    if b.n == 4:
        # The northern stair enclosure rises above the roofline in the west approach.
        h = b.h
        b.box("北梯屋出顶", 2.16, (h+3.32)/2, ROOF+1.541, 4.32, h-3.32, 3.08, IVORY)
        b.box("梯屋压顶", 2.16, (h+3.32)/2, ROOF+3.15, 4.43, h-3.22, .155, BAND)
        tile_end(b, 0., 3.32, h, ROOF+.315, ROOF+3.07, -1)
        side_joints(b, 0., 4.32, h, ROOF+.14, ROOF+3.09, 1)
        end_sash(b, 0., h-1.23, ROOF+1.86, -1, False)


def east_stair(b):
    """Fit the western platform to the lower lane, with a clear mid-landing."""
    steps, rise, apron = (35, 5.90, 5.96) if b.n == 3 else (30, 5.05, 6.16)
    landing = 1.24 if b.n == 3 else 4.10
    start = b.w + apron - .308*steps - landing
    segs = [(.308, -rise*i/steps) for i in range(steps)]
    split = steps//2 if b.n == 3 else steps-7
    segs[split-1] = (.308+landing, segs[split-1][1])
    segs.append((.934 if b.n == 3 else .691, -rise))
    # West platform and flanking retaining cheeks leave the entire staircase free.
    b.box("高台中道", start/2, 0, -3.22, start, 4.48, 6.44, "#B7B5AC")
    for k in SIDES:
        b.box("高台侧座", b.w/2, k*(b.h+2.27)/2, -3.302, b.w, b.h-2.20,
              6.58, "#BEBEB7")
        b.box("高台侧座收边", b.w/2, k*(b.h-.065), -.225, b.w+.01, .272, .46, BAND)
        b.box("梯口矮墙", (start+b.w)/2, k*2.323, .411, b.w-start, .164, .83, EDGE)
        b.box("梯口压顶", (start+b.w)/2, k*2.323, .843, b.w-start+.08, .226, .077, IVORY)
    x = start
    for j, (length, top) in enumerate(segs):
        bottom = segs[j+1][1] if j+1 < len(segs) else top-.28
        corners = [(x, -2.235), (x+length, -2.235), (x+length, 2.235), (x, 2.235)]
        verts = [(cx, cy, z) for z in (top, bottom, -6.62) for cx, cy in corners]
        b.mesh("东侧花岗岩台阶", verts, [(0, 1, 2, 3), (1, 5, 6, 2),
                                       (8, 9, 1, 0), (10, 11, 3, 2)], "#C7C5BD")
        stair_cap(b, x, length, top, j)
        x += length
    for k in SIDES:
        y = k*2.171
        x0 = start+.14
        mid = x0+.308*split
        for x1, x2, h1, h2 in ((x0, mid, .181, .181-rise*split/steps),
                               (mid, mid+landing, .181-rise*split/steps,
                                .181-rise*split/steps),
                               (mid+landing, x-.254, .181-rise*split/steps, .181-rise)):
            b.beam("东阶花岗岩侧沿", (x1, y, h1), (x2, y, h2), .196, .318, EDGE)
            if b.n == 3 and x1 < mid+landing-.026:
                n = max(1, round((x2-x1)/1.18))
                for i in range(n):
                    u = x1+(x2-x1)*i/n
                    z = h1+(h2-h1)*i/n
                    b.pipe("东阶金属扶手柱", (u, y, z+.089), (u, y, z+.818), .026, ALU)
                    b.pipe("扶手柱脚", (u, y, z+.134), (u, y, z+.197), .048, EDGE)
                for d in (.455, .823):
                    b.pipe("东阶沿墙扶手", (x1, y, h1+d), (x2, y, h2+d), .022 if d < .5 else .035, ALU)
        if b.n == 3:
            u, z = mid+landing, .181-rise*split/steps
            b.pipe("东阶金属扶手柱", (u, y, z+.089), (u, y, z+.818), .026, ALU)
    return start


def arcade_windows(b, sign):
    # Inferred from the paired blocks. Keep glazing behind the arcade piers.
    rear = b.h-2.02
    clear = b.step*.58
    b.box("高台勒脚", b.w/2, sign*(b.h+.015), -2.75, b.w-.07, .18, .24, BAND)
    for z, hh in ((.451, .921), (3.176, .784)):
        b.box("架空层后窗连梁", b.w*.5, sign*rear, z, b.w-.28, .253, hh, IVORY)
    last = .14
    for j in range(b.bays+1):
        x = b.bay_x(j+.5)
        stop = x-clear*.5 if j < b.bays else b.w-.14
        b.box("架空层后墙", (last+stop)/2, sign*rear, 1.846, stop-last, .25, 1.885, IVORY)
        if j == b.bays:
            break
        last = x+clear*.5
        b.box("背窗灰石窗台", x, sign*(rear+.026), .892, clear+.162, .437, .086, EDGE)
        for h in (.961, 2.399, 2.762):
            b.box("架空后窗铝横框", x, sign*(rear-.027), h, clear+.067, .146, .071, ALU)
        for i in range(5):
            xx = x+(i-2)*clear*.25
            b.box("架空层窗柱", xx, sign*(rear-.034), 1.853, .058, .117, 1.84, ALU)
            if i < 4:
                cx = xx+clear*.125
                b.box("架空背窗玻璃", cx, sign*(rear-.068), 1.685, clear*.25-.044, .023, 1.373, GLASS)
                b.box("背窗上亮窗玻", cx, sign*(rear-.055), 2.582, clear*.25-.047, .035, .307, "#708482")
        for k in SIDES:
            b.box("背窗侧墙收口", x+k*(clear*.5+.031), sign*(rear+.015), 1.852, .107, .363, 1.885, EDGE)
        curtain = ("#A2A899", "#C2AB8F", "#A7B4B4")[(j+b.n+sign)%3]
        width = clear*(.424 if j%2 == 0 else .873)
        shade_x = x-(clear-width)*.487
        b.box("架空层后窗帘盒", x, sign*(rear-.213), 2.451, clear+.011, .173, .089, ALU)
        pts, faces = [], []
        for a in range(45):
            xx = shade_x+width*(a/44-.5)
            yy = sign*(rear-.238+.038*sin(1.348*a))
            pts.extend([(xx, yy, .858+.088*cos(a*.816)), (xx, yy, 2.417)])
            if a:
                k = 2*a
                faces.append((k-2, k-1, k+1, k))
        b.mesh("架空层后窗帘", pts, faces if sign > 0 else [f[::-1] for f in faces], curtain)


def base(b):
    """The surveyed thresholds and adjacent road are at different elevations."""
    # Surveyed verge lip, overlapped by 5 cm for the kerb. At the west wall z=0.
    approach, south, north, outside = {
        3: ((-7.7944, -7.9847), .074, -.4485, -2.22),
        4: ((-9.0483, -9.5193), .0454, -1.0811, -3.06),
        7: ((-2.4452, -2.9527), -.0383, -.2227, 0),
        8: ((-2.8251, -2.5755), -.0944, -.1608, 0),
    }[b.n]
    graded_entry(b, approach, south, north, outside)

    if outside:
        b.box("沿街挑台", outside/2, 0, -3.421, -outside, 2*b.h+.145, 6.842, "#BCBAB2")
        end = east_stair(b)
        if b.n == 3:
            # A painted pink line curves across the cyan pavement under the light well.
            b.box("天井彩色铺面", end/2, 0, .011, end-10.44, 5.79, .031, "#61BABF")
            path = [(6.4, -1.36), (11, -.86), (14, .42), (18, 1.04),
                    (22, .71), (26, -.81), (30, -1.23), (34, -.53)]
            # Smooth the sketched centre line and keep the two edges connected.
            pts, faces = [], []
            for j, ((x0, y0), (x1, y1)) in enumerate(zip(path, path[1:])):
                u0 = (y1-path[max(0, j-1)][1])*.5
                u1 = (path[min(len(path)-1, j+2)][1]-y0)*.5
                for a in range(11 if j == len(path)-2 else 10):
                    t = a/10
                    x = x0+(x1-x0)*t
                    y = y0+(y1-y0)*t*t*(3-2*t)+t*(1-t)*(u0*(1-t)-u1*t)
                    m = len(pts)
                    pts.extend(((x, y-.192, .028), (x, y+.192, .028)))
                    if m:
                        faces.append((m-2, m, m+1, m-1))
            b.mesh("彩色步道弧线", pts, faces, "#E28BA8")

    else:
        b.box("架空层基座", b.w/2, 0, -2.17, b.w, 2*b.h+.048, 4.34, "#B7B6AF")
    floor_joints(b, -2.10 if b.n==3 else (-3.01 if b.n==4 else .041), 5.211, -3.123, 3.123, 0)
    if b.n == 3:
        floor_joints(b, end-5.221, end, -2.122, 2.122, 0)
    else:
        floor_joints(b, 5.221, b.w if b.n in (7, 8) else end, -2.119, 2.119, 0)
    # Real through passage. Glazing remains on its sides, never across the axis.
    for sign in SIDES:
        for j in range(b.bays):
            x = b.bay_x(j+.5)
            if b.n in (3, 4) and j == b.bays-1:
                continue
            if b.n in (7, 8) and j in (2, 4):
                continue
            xx = x-.25
            for a, c in ((x-b.step*.5+.045, xx-1.181), (xx+1.181, x+b.step*.5-.045)):
                b.box("架空层内侧墙", (a+c)/2, sign*3.61, 1.78, c-a, .203, 3.56, IVORY)
            b.box("通廊门上梁", xx, sign*3.61, 3.173, 2.39, .211, .781, IVORY)
            for k in SIDES:
                b.box("通廊门洞返边", xx+1.177*k, sign*3.556, 1.412, .076, .336, 2.8, BAND)
            for k in (-1, 0, 1):
                b.box("通廊黑门框", x-.25+1.174*k, sign*3.353, 1.417, .075, .087, 2.824, DARK)
            b.box("通廊门顶横框", x-.25, sign*3.354, 2.80, 2.42, .088, .081, DARK)
        if b.n in (3, 4):
            # Ground-floor rooms behind the public arcade, with deep reveals.
            arcade_windows(b, sign)

        else:
            for j in (0, b.bays):
                x = b.bay_x(j)
                b.box("架空层转角柱", x, sign*(b.h-3.08), 1.78, .50, .54, 3.56, IVORY)
        b.box("通廊外露管线", b.w/2, sign*2.677, 3.32, b.w-.26, .101, .103, ALU)
    for x in (.85, 4.26, b.w-3.28):
        b.pipe("通廊横管", (x, -3.50, 3.108), (x, 3.50, 3.108), .063, PIPE)
    for end in (1.03, b.w-1.03):
        b.box("端部雨棚底板", end, 0, FLOOR-.064, 2.07, 6.65, .157, EDGE)
    if b.n in (7, 8):
        for sign in SIDES:
            if sign == 1:
                for y in (3.71, b.h-.289):
                    b.box("西北角架空柱", .247, y, FLOOR/2, .531, .564, FLOOR, IVORY)
                continue
            tile_end(b, -.001, -b.h, -3.51, .018, FLOOR, -1)
            b.box("山墙落地", .123, sign*(3.51+b.h)/2, FLOOR/2,
                  .248, b.h-3.51, FLOOR, IVORY)
            b.box("西门内侧包角", .98, sign*3.47, FLOOR/2, 1.96, .219, FLOOR, IVORY)


def screen_panel(b, face, y, z, w, h, colour):
    """Folded perforated panels. A punched ring and a small bevel surround every real opening."""
    nx, nz = 32, round(h/.037)
    vertices, faces = [], []
    def point(i, j, ease=0.):
        u = int(i)
        def fold(t):
            return .029*cos(pi*.5*t)
        x = face+fold(u)+(fold(u+1)-fold(u))*(i-u)
        return x+ease, y+w*(i/nx-.5), z+h*(j/nz-.5)
    for i in range(nx+1):
        for j in range(nz+1):
            vertices.append(point(i, j))
    for i in range(nx):
        for j in range(nz):
            a = i*(nz+1)+j
            outside = (a, a+1, a+nz+2, a+nz+1)
            d = len(vertices)
            vertices.extend(point(i+t, j+q, .0026)
                            for t, q in ((.304, .311), (.304, .689), (.696, .689), (.696, .311)))
            for k in range(4):
                m = (k+1)%4
                faces.append((outside[k], outside[m], d+m, d+k))
    b.mesh("橙门穿孔金属折面", vertices, faces, colour)
    for k in SIDES:
        b.box("折面钢包边", face+.093, y+k*w*.497, z, .186, .021, h-.007, colour)
    for k in SIDES:
        b.box("折面铝收口", face+.083, y, z+k*h*.498, .224, w-.015, .031, colour)


def cycle_surface(b, group, x, y, profile, colour, n=16):
    """Closed, turned section about local Z. Profiles are ordered bottom-to-top."""
    pts = [(x+r*cos(i*tau/n), y+r*sin(i*tau/n), z) for z, r in profile for i in range(n)]
    faces = [tuple(reversed(range(n))), tuple(range(len(pts)-n, len(pts)))]
    for j in range(len(profile)-1):
        for i in range(n):
            q = (i+1)%n
            faces.append((j*n+i, j*n+q, (j+1)*n+q, (j+1)*n+i))
    b.mesh(group, pts, faces, colour)


def water_stack(b, px, py, k):
    # The returnable drinking-water bottles were visible by both door jambs.
    profile = ((0., .112), (.021, .127), (.056, .129), (.078, .119), (.132, .117),
               (.146, .125), (.164, .125), (.18, .116), (.262, .116), (.277, .127),
               (.305, .127), (.317, .119), (.357, .114), (.402, .059), (.419, .035), (.449, .035))
    for row in range(2):
        for j in range(5-row):
            for layer in range(2 if j < 3 else 1):
                x = px+.297*j+.121*row
                y = (py+.293*row+.033*(j%2))*k
                z = layer*.481-.004
                tint = ("#2B6388", "#397495", "#28578F")[(row+layer+j)%3]
                cycle_surface(b, "蓝色水桶瓶身", x, y, [(z+zz, r) for zz, r in profile], tint, 12)
                b.pipe("桶装水瓶盖", (x, y, z+.436), (x, y, z+.481), .041, "#5992B0", 10)
                b.pipe("桶身标签", (x, y, z+.202), (x, y, z+.251), .117, "#678A9D", 12)
                b.pipe("桶身注水口铝箍", (x, y, z+.418), (x, y, z+.431), .039, IVORY, 10)


def orange_gate(b):
    """The stepped three-tone folded metal portal on the route towards No. 7."""
    face = -2.169
    stripes = ("#EE6723", "#EA882B", "#F4B455", "#EC6D28",
               "#ED8921", "#F5B353", "#EF6F24", "#ED8B34", "#F5B654")
    b.box("橙门雨棚", -1.053, 0, 3.439, 2.087, 7.243, .175, EDGE)
    for j, colour in enumerate(stripes):
        y = (4-j)*1.04
        h, z = (5.035, 2.5175) if j in (0, 8) else (1.62, 4.225)
        b.box("橙门折板内衬", face+.176, y, z, .189, 1.034, h-.029, "#883E23")
        screen_panel(b, face, y, z, 1.032, h, colour)
    b.box("橙门金属压顶", face+.083, 0, 5.073, .461, 9.52, .094, "#D97322")
    b.box("顶板前沿滴水", face-.153, 0, 5.041, .022, 9.516, .031, "#AE5825")
    for k in SIDES:
        b.box("橙门侧向包板", -.955, k*3.791, 1.727, 1.888, .252, 3.454, "#ED8A34")
        for j in range(14):
            b.box("折面侧向阴角", -1.88+j*.137, k*3.663, 1.691, .008, .01, 3.336, "#A95523")
        b.box("橙门两侧墙", -.885, k*(b.h+4.49)/2, 1.802, 1.87, b.h-4.49, 3.61, DARK)
        b.box("橙门两侧蓝檐", -.897, k*(b.h+4.49)/2, 3.672, 1.98, b.h-4.51, .593, BLUE)
        for j in range(19):
            b.box("橙门两侧金属条", -1.884, k*(4.846+j*(b.h-5.08)/18),
                  1.637, .152, .08, 3.256, "#B69E7C")
        water_stack(b, 1.331 if k==1 else .656, 2.322, k)
        b.box("穿堂白砖端柱", .158, k*3.533, 1.818, .359, .77, 3.648, IVORY)
        tile_end(b, -.0215, *sorted((k*3.148, k*3.918)), .001, 3.62, -1)
        b.box("柱底石勒脚", .136, k*3.545, .065, .398, .84, .139, "#8F8A80")
    for x, zz, tint, radius in ((-1.36, 3.036, PIPE, .07), (-.887, 2.917, "#848888", .042)):
        b.pipe("橙门内顶红管", (x, -3.68, zz), (x, 3.68, zz), radius, tint, 12)
        for y in (-2.5, -1.22, 0, 1.22, 2.5):
            b.box("顶棚管线吊杆", x, y, (zz+3.367)/2, .026, .029, 3.367-zz, DARK)
            b.pipe("阀管铝箍", (x, y-.031, zz), (x, y+.031, zz), radius+.015, "#777A73")
    for i in range(6):
        b.box("雨棚底板横肋", -.982, (i-2.5)*1.214, 3.31, 2.134, .092, .103, IVORY)
    for y in (-1.687, 1.687):
        ceiling_lamp(b, -.53, y, 3.158, .649, .354)
    # Red cabinet at the left of the approach, kept clear of the bottle stacks.
    # Deeper than the tiled pier on its north side.
    def cabinet(name, x, y, z, w, d, h, tone):
        b.box(name, x+.231, y, z, w, d, h, tone)
    cabinet("穿堂红色柜", .713, 3.075, .951, .659, .918, 1.871, "#A43632")
    for y in (2.873, 3.487):
        cabinet("柜机侧壁", .285, y, 1.094, .245, .044, 1.31, "#9F352E")
    for z in (.483, 1.804):
        cabinet("柜机横档", .274, 3.185, z, .237, .629, .09, "#AC3E39")
    cabinet("柜机收款侧板", .293, 2.734, .974, .241, .231, 1.762, "#9E3431")
    cabinet("柜机取物底板", .261, 3.176, .264, .255, .638, .361, "#AB3B35")
    cabinet("取物口铝门框", .129, 3.183, .279, .028, .53, .189, BAND)
    cabinet("柜脚金属收边", .71, 3.065, .069, .687, .935, .128, "#554C48")
    cabinet("柜机深色内衬", .374, 3.177, 1.139, .06, .576, 1.235, DARK)
    for i in range(5):
        z = .598+.214*i
        cabinet("陈列柜铝层板", .316, 3.183, z, .192, .565, .019, METAL)
        for j in range(5):
            y = 2.966+.106*j
            b.pipe("柜内饮料罐", (.517, y, z+.009), (.517, y, z+.162), .04,
                   ("#377579", "#996044", "#B96C53", "#CAD2C2")[(i+j)%4], 8)
    cabinet("陈列柜夹胶玻璃", .189, 3.177, 1.141, .016, .581, 1.23, GLASS)
    cabinet("取物口洞口", .115, 3.177, .325, .061, .516, .168, DARK)
    cabinet("柜机面板", .162, 2.737, 1.26, .064, .161, .326, DARK)
    cabinet("柜机屏幕灯芯", .125, 2.737, 1.311, .019, .123, .097, "#BBCAD1")
    cabinet("陈列柜灯芯", .249, 3.17, 1.748, .105, .51, .019, "#FFEEDD")

# Raised outlines of only the photographed characters. Coordinates in 1/8000 em.
LETTERS = json.loads(Path(__file__).with_name("inscription.json").read_text(encoding="utf8"))


def glyph(b, key, at, size, material, north=False, depth=None):
    """Read from the west toward -Y or from the north toward -X."""
    pts, front, edges = LETTERS[key]
    x, y, z = at
    thick = depth or min(.055, size*.087)
    def loc(u, v, d):
        return (x-u*size/8000, y-d, z+v*size/8000) if north else (
            x+d, y-u*size/8000, z+v*size/8000)
    verts = [loc(u, v, d) for d in (0., thick) for u, v in pts]
    n = len(pts)
    faces = front+[tuple(i+n for i in f[::-1]) for f in front]
    faces += [(a, a+n, c+n, c) for a, c in edges]
    b.mesh("金属立字 · "+key, verts, faces, material)

def marker(b, y, z):
    for x1, x2, radius, color in ((-.024, -.086, .432, "#286997"),
                                 (-.086, -.101, .407, IVORY),
                                 (-.101, -.122, .382, "#2578AD")):
        b.pipe("蓝底圆楼号", (x1, y, z), (x2, y, z), radius, color, sides=28)
    glyph(b, str(b.n), (-.139, y, z), .592, IVORY)


def ceiling_lamp(b, x, y, z, width=1.26, depth=.225):
    b.box("架空层灯筒", x, y, z, width+.083, depth+.062, .086, EDGE)
    b.box("通廊灯芯", x, y, z-.05, width, depth, .025, "#FFF5E4")
    for k in SIDES:
        b.box("灯具钢吊杆", x+k*width*.341, y, z+.112, .026, .026, .213, BAND)


def branch(b, x, y, z, phase, length):
    ax, ay = cos(phase), sin(phase)
    x1, y1 = x+length*ax*.65, y+length*ay*.53
    b.beam("花槽垂枝", (x, y, z), (x1, y1, z+length*.71), .011, .009, "#60673E")
    tone = ("#406844", "#668550", "#728648", "#4F753A", "#8B9749")
    for i in range(12):
        t = .17+.075*i
        leaf = i*2.39996+phase
        dx, dy = cos(leaf), sin(leaf)
        d = length*(.58-.22*t+.098*sin(i+phase))
        xx, yy, zz = x+(x1-x)*t, y+(y1-y)*t, z+length*.71*t
        def v(u, w, h):
            return xx+d*(dx*u-dy*w), yy+d*(dy*u+dx*w), zz+d*h
        pts = [v(0, 0, 0), v(.47, -.201, .211), v(.56, 0, .342),
               v(.491, .231, .254), v(1.02, 0, .038+.347*cos(leaf))]
        b.mesh("花槽复叶", pts, [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)],
               tone[(i+int(phase*17))%5])


def west_glazing(b, x, y, width, sill, h, columns, shade):
    """Metal reveals, rebated glass, opening lights and mullions on a west-facing wall."""
    z = sill+h*.5
    for k in SIDES:
        b.box("西窗石门套", x+.076, y+k*(width*.5+.021), z, .33, .086, h+.099, IVORY)
        b.box("门套暗线", x-.104, y+k*(width*.5+.029), z, .021, .033, h-.011, "#646462")
        b.box("窗槛铝框", x, y, z+k*(h*.5-.011), .158, width+.039, .083, ALU)
    b.box("窗横铝框", x, y, sill+h*.79, .15, width, .079, ALU)
    step = width/columns
    for j in range(columns+1):
        yy = y+(j-columns*.5)*step
        b.box("西窗铝竖框", x-.027, yy, z, .108, .063, h-.028, ALU)
        if j < columns:
            cy = yy+.5*step
            b.box("上亮窗玻", x+.048, cy, sill+h*.895, .025, step-.022, h*.21-.045, shade)
            b.box("入口夹胶玻璃", x+.017, cy, sill+h*.399, .021, step-.029, h*.784, GLASS)
            for k in SIDES:
                b.box("窗缝压条", x-.018, cy+k*(step*.5-.037), sill+h*.398,
                      .023, .024, h*.777, DARK)


def window_pelmet(b, x, y, z, width, h, shade, count):
    b.box("窗帘盒", x, y, z+h+.007, .184, width+.146, .119, ALU)
    pts, faces = [], []
    for i in range(count+1):
        yy = y+width*(i/count-.5)
        xx = x+.035*cos(i*1.391)+.014*cos(i*.738)
        for j in range(3):
            pts.append((xx+(j-1)*.015*cos(i*.51), yy,
                        z+j*h*.5+.009*sin(i*.781)*(1-j*.5)))
        if i:
            a = (i-1)*3
            for k in (a, a+1):
                faces.append((k, k+1, k+4, k+3))
    b.mesh("落地窗布帘", pts, faces, shade)


def reading_room(b, x, y, side=1):
    """Small visible room behind the two glazed fronts. Furniture layouts are inferred."""
    back = y-2.315
    b.box("窗内木桌", x, y, .753, 2.054, .838, .068, "#B49070")
    b.box("窗内桌钢梁", x, y, .675, 1.99, .099, .124, BAND)
    for k in SIDES:
        for r in SIDES:
            b.box("钢桌脚", x+k*.915, y+r*.309, .374, .055, .06, .752, METAL)
        b.box("室内座椅", x+.534*k, y-.623, .441, .5, .473, .074, DARK)
        b.box("室内椅背", x+.534*k, y-.835, .762, .457, .065, .288, "#626B6A")
        for r in SIDES:
            b.box("金属椅腿", x+.534*k+.193*r, y-.489, .218, .03, .039, .436, METAL)
            b.box("金属椅腿", x+.534*k+.193*r, y-.804, .389, .031, .039, .777, METAL)
    b.box("桌面屏幕暗线", x-.533, y-.047, 1.039, .596, .045, .352, "#373C3C")
    b.box("桌面屏幕支座", x-.533, y-.03, .838, .061, .089, .162, METAL)
    b.box("屏幕钢脚", x-.533, y-.035, .797, .246, .162, .031, DARK)
    for i in range(3):
        b.box("桌边阅读册", x+.439+.038*sin(i), y+.127, .808+.04*i, .314, .257, .037,
              ("#436470", "#AF8056", "#EEE3D0")[i])
    b.pipe("桌上随行杯", (x+.814, y, .781), (x+.814, y, .977), .042, "#406468", 12)
    b.pipe("随行杯盖", (x+.814, y, .969), (x+.814, y, 1.007), .044, ALU, 12)
    x += .466*side
    b.box("资料柜木背", x, back-.208, 1.175, 2.303, .04, 2.35, "#70574A")
    for k in SIDES:
        b.box("资料柜木侧板", x+1.149*k, back, 1.178, .057, .452, 2.356, "#B08862")
    for i in range(7):
        z = .112+.369*i
        b.box("资料柜木层板", x, back, z, 2.343, .486, .043, "#C7A277")
        if i == 6:
            break
        for j in range(28):
            if (i*7+j*5+side)%11 in (0, 1):
                continue
            zz = .286+.038*sin(i*19+j*29)
            xx, yy = x+.077*(j-13.5), back+.053+.023*sin(i+j*6)
            tint = ("#425E66", "#A8BAAC", "#B28466", "#7E452B", "#695948", "#506146")
            b.box("室内书脊", xx, yy, z+.023+zz*.5, .071, .306, zz, tint[(i*7+j*11)%6])
            b.box("书脊短签", xx, yy+.155, z+.087, .064, .009, .061, STONE)


def community_front(b):
    # Two parallel gold inscriptions are legible on the northern jamb.
    y = 9.518
    b.box("碑身木饰底板", -2.842, y, 2.041, .412, .879, 4.091, "#A78E74")
    for k in SIDES:
        b.box("碑侧铝收边", -3.087, y+k*.422, 2.061, .14, .079, 4.123, "#958065")
        b.box("碑端横梁", -3.066, y, 2.049+k*1.998, .151, .843, .077, "#C5AC86")
    for k in range(10):
        b.box("碑面竖槽", -3.062, y+(k-4.5)*.078, 2.061, .033, .066, 3.876,
              ("#CAB396", "#BFAB90")[k%2])
    for j, line in enumerate(("崇高理想家国情怀", "过硬本领务实精神")):
        for i, char in enumerate(line):
            glyph(b, char, (-3.107, y+(.172 if j else -.172),
                            3.431-.269*i-.128*(i>=4)-.756*j), .241, "#D1AF72", depth=.038)
    west_glazing(b, -2.846, 8.073, 2.024, .051, 2.794, 2, "#526663")
    window_pelmet(b, -2.272, 8.549, .095, .977, 2.163, "#8DA9A8", 42)
    b.box("社区室内侧墙", -.184, 8.123, 1.719, .168, 3.038, 3.448, "#A4A096")
    b.box("社区北端门边踢板", -2.869, 8.072, .115, .09, 2.013, .142, "#81766A")
    points = [(-2.94, 7.614, .166), (-2.94, 7.614, 1.091), (-2.94, 7.834, 1.309),
              (-2.94, 7.614, 1.533), (-2.94, 7.614, 1.872)]
    for a, c in zip(points, points[1:]):
        b.pipe("北端金属折把", a, c, .023, ALU, 12)
    for p in (points[0], points[-1]):
        b.pipe("玻门拉手背撑", p, (-2.815, p[1], p[2]), .019, ALU)
    for k in SIDES:
        tile_end(b, -3.025, *sorted((k*2.988, k*3.528)), .053, 3.151, -1)
        tile_end(b, -2.901, *sorted((k*6.509, k*7.225)), .018, 3.118, -1)
        b.box("社区柱脚石", -2.739, k*3.255, .083, .627, .607, .175, "#848071")
        b.box("社区入口暗线", -3.109, k*3.661, 3.695, .324, .029, 1.43, "#652E27")
        west_glazing(b, -1.961, k*5.028, 2.937, .04, 3.014, 3, "#495A5B")
        b.box("服务中心室内后墙", .697, k*5.098, 1.771, .119, 3.211, 3.55, "#CEC5AE")
        b.box("室内长台木饰面", -.497, k*5.102, .483, .642, 2.079, .936, "#946448")
        b.box("柜面浅色石台", -.461, k*5.102, .955, .686, 2.14, .09, STONE)
        ceiling_lamp(b, -.612, k*5.086, 3.254, .342, 1.639)
        for j in range(20):
            for r in SIDES:
                branch(b, -3.085+r*.127, k*(5.373+j*.146), 4.342, j*1.327+r, .312+.077*cos(j))
        ceiling_lamp(b, -1.972, k*1.678, 3.266, 1.351, .29)
        floor_joints(b, -3.03, -.286, *sorted((k*3.131, k*9.82)), 0., .577)
    for k in SIDES:
        # Narrow tile returns around both sides of the approach.
        tile_end(b, -2.445, *sorted((k*2.988, k*3.528)), .083, 3.132, 1)
        side_joints(b, -3.025, -2.445, k*2.988, .162, 3.168, -k)
        side_joints(b, -2.985, .013, k*(b.h+.05), 3.462, 3.776, k)
        side_joints(b, -2.986, -.134, k*(b.h-.035), 3.636, 4.211, k)
        b.box("挑台端面收边", -1.454, k*(b.h+.019), 3.266, 2.966, .134, .333, "#477D88")
        b.box("花槽近面压条", -3.349, k*6.781, 4.355, .065, 3.288, .079, "#938977")
        for j in range(9):
            b.box("浅槽分缝", -3.335, k*(5.272+j*.371), 4.189, .02, .014, .183, "#98938B")
    b.box("社区门楣铝封檐", -3.137, 0, 4.432, .348, 7.444, .056, "#833D32")
    b.box("社区门楣下口", -3.141, 0, 2.954, .324, 7.425, .036, "#773228")
    tile_end(b, -3.008, -b.h, b.h, 3.618, 4.286, -1)
    for j in range(7):
        b.box("南端木饰格片", -2.537, -8.619+j*.243, 1.533, .104, .158, 3.028, "#795043")
    for k in SIDES:
        for i in range(4):
            y = k*(4.336+i*.503)
            b.box("台后木屉", -.826, y, .533, .045, .474, .676, "#9E714E")
            b.box("木屉铝拉手", -.862, y, .649, .031, .205, .025, "#C9B899")
        b.box("台面文件盒", -.521, k*4.661, 1.041, .342, .289, .095, "#526B68")
        b.box("服务台纸册", -.519, k*4.658, 1.097, .325, .267, .029, IVORY)
        b.box("服务台显示屏", -.35, k*5.619, 1.294, .063, .614, .373, "#303B3B")
        b.box("显示屏金属支座", -.332, k*5.619, 1.078, .058, .083, .156, METAL)
        b.box("台面金属底座", -.314, k*5.619, 1.012, .172, .282, .031, DARK)
        b.box("柜员椅垫", .187, k*5.535, .459, .483, .485, .085, "#556569")
        b.box("柜员椅背", .397, k*5.535, .786, .081, .426, .383, "#3B5052")
        for i in SIDES:
            b.box("柜员椅钢脚", .373, k*5.535+i*.164, .368, .034, .037, .735, BAND)
            b.box("柜员椅钢脚", .022, k*5.535+i*.164, .223, .032, .039, .439, BAND)
    for h in (.19, 2.412, 3.05):
        b.box("南端窗铝收边", -2.58, -8.348, h, .137, 2.34, .051, "#756053")


def side_clerestory(b):
    """Visible jambs and narrow return windows either side of the walkway."""
    for k in SIDES:
        for j in range(b.bays):
            if (b.n in (3, 4) and j == b.bays-1) or (b.n in (7, 8) and j in (2, 4)):
                continue
            x = b.bay_x(j+.5)-.25
            b.box("走廊门槛灰石", x, k*3.421, .032, 2.456, .368, .069, BAND)
            b.box("门后上亮窗玻", x, k*3.505, 2.546, 2.328, .032, .407, "#65817A")
            b.box("上亮横窗框", x, k*3.368, 2.296, 2.386, .132, .081, DARK)
            if not (b.n == 8 and k > 0 and j == 3):
                b.box("走廊后侧木饰墙", x, k*5.517, 1.567, 3.117, .123, 3.17, "#A39F8F")
            b.box("走廊室内侧窗台", x, k*5.207, 1.034, 2.889, .653, .116, "#9C7A57")
            b.box("通廊室内矮柜", x, k*5.274, .47, 2.764, .476, .93, "#89644D")
            for r in SIDES:
                opened = (j+b.n+k)%4 == 0 and r == 1
                az = .758*k if opened else 0.
                hinge = (x+r*1.129, k*3.365)
                def hinge_at(s, v, h):
                    return (hinge[0]-s*r*cos(az)-v*sin(az), hinge[1]-s*r*sin(az)+v*cos(az), h)
                def part(name, s, v, h, w, d, thick, tone):
                    b.m.box(name, b.p(*hinge_at(s, v, h)), (w, d, thick), tone, yaw=b.yaw+az)
                part("走廊推拉玻璃", .552, 0., 1.176, 1.053, .024, 2.111, "#527077")
                for u in (.016, 1.079):
                    part("走廊门内竖框", u, 0., 1.145, .053, .074, 2.21, DARK)
                for h in (.094, 2.224):
                    part("走廊门横框", .55, 0., h, 1.106, .072, .068, DARK)
                for z in (.986, 1.469):
                    b.pipe("通廊金属把手背撑", hinge_at(.957, 0., z), hinge_at(.957, -.093*k, z),
                           .016, METAL)
                b.pipe("通廊金属把手", hinge_at(.957, -.089*k, .925),
                       hinge_at(.957, -.089*k, 1.536), .017, ALU)
                b.box("走廊侧墙石勒脚", x+1.977*r, k*3.497, .114, 1.496, .105, .273, BAND)
            ceiling_lamp(b, x, k*2.517, 3.473, 1.815, .362)
            ceiling_lamp(b, x, k*4.364, 3.355, 1.322, .303)
        for x in (.518, b.w-1.409):
            ceiling_lamp(b, x, 1.412*k, 3.39, .839, .292)
    # Three flanged connections on each of the photographed cross pipes.
    for x in (.85, 4.26, b.w-3.28):
        for y in (-2.88, .764, 2.842):
            b.pipe("红管管箍", (x, y-.027, 3.108), (x, y+.027, 3.108), .087, "#7B2727")
            b.box("红管吊件", x, y, 3.363, .021, .021, .43, METAL)


def entrance_details(b):
    west_glazing(b, 1.247, 4.777, 1.493, 1.036, 1.358, 2, "#4E685E")
    b.box("西北小室石窗台", 1.209, 4.777, 1.001, .483, 1.721, .087, STONE)
    b.box("西门根部石勒脚", -.023, -(b.h+3.49)/2, .148, .094, b.h-3.51, .299, "#8D8980")
    b.box("端柱石勒脚", .248, 3.709, .135, .603, .607, .278, "#8B8476")
    tile_end(b, -.019, 3.439, 3.982, .288, 3.681, -1)
    for z in (1.593, 2.851):
        b.pipe("红管箍", (-.14, -3.375, z), (-.14, -3.375, z+.04), .103, "#712D26")
    x, y = -.626, -4.423
    b.pipe("西侧栓体黑色底座", (x, y, -.14), (x, y, .372), .115, "#403C38", 16)
    for j in range(8):
        a, c = j*tau/8, (j+1)*tau/8
        b.pipe("栓体阀轮", (x+.119*cos(a), y+.119*sin(a), 1.213),
               (x+.119*cos(c), y+.119*sin(c), 1.213), .013, "#7D332F", 6)
        b.pipe("栓体法兰铆钉", (x+.117*cos(a), y+.117*sin(a), .44),
               (x+.117*cos(a), y+.117*sin(a), .476), .011, "#66312C", 6)
    b.pipe("栓体阀杆", (x, y, 1.13), (x, y, 1.221), .026, DARK)
    b.pipe("栓体顶轮", (x-.119, y, 1.213), (x+.119, y, 1.213), .011, DARK)
    for k in SIDES:
        b.pipe("侧向栓体接口", (x, y+k*.254, .669), (x, y+k*.303, .669), .116, PIPE, 14)
        b.pipe("侧向栓体端盖", (x, y+k*.297, .669), (x, y+k*.336, .669), .073, "#85332C", 12)
    b.pipe("屋面检修细管", (-.085, -3.328, 3.275), (-.085, -9.94, 3.275), .021, ALU)
    for x in (1.70, 4.014):
        b.box("入口白砖横梁", x, 0, 3.472, .345, 6.465, .239, IVORY)


def community(b):
    # The podium projects beyond the upper walls, with a planted edge and a light railing.
    b.box("社区平台", -1.45, 0, 3.62, 3.07, b.h*2+.10, .313, EDGE)
    b.box("青砖檐口", -2.93, 0, 3.352, .198, b.h*2+.145, .512, "#398697")
    b.box("平台外沿", -2.909, 0, 3.951, .195, b.h*2+.124, .701, IVORY)
    for j in range(18):
        b.box("平台栏杆", -2.911, (j-8.5)*(2*b.h-.15)/17, 4.492,
              .04, .042, .423, DARK)
    for z in (4.428, 4.692):
        b.box("平台横栏", -2.907, 0, z, .041, b.h*2, .042, DARK)
    for k in SIDES:
        b.box("平台端部栏板", -1.43, k*(b.h-.105), 3.913, 2.91, .144, .618, EDGE)
        b.box("入口砖柱", -2.735, k*3.258, 1.61, .58, .54, 3.22, IVORY)
        b.box("内侧门框", -2.03, k*5.084, 1.56, .107, .074, 3.12, ALU)
        b.box("店面砖墙", -2.39, k*6.866, 1.563, 1.021, .716, 3.121, IVORY)
        for j in range(10):
            b.box("深色竖向格片", -2.053, k*(3.63+j*.145), 1.591, .151, .056, 3.17, "#705947")
        b.box("平台浅花槽", -3.055, k*6.777, 4.243, .547, 3.18, .286, "#BCBCB1")
    community_front(b)

    b.box("南端宣传窗", -2.423, -8.447, 1.548, .16, 2.768, 3.076, "#815044")
    for j in range(9):
        b.box("南端格片", -2.588, -9.742+j*.122, 1.526, .192, .056, 3.053, "#534A43")
    b.box("社区服务中心红楣", -3.113, 0, 3.696, .298, 7.413, 1.456, "#AD4937")
    b.box("泰山社区方印", -3.286, 2.486, 3.705, .085, .769, .774, "#592E27")
    for letter, y, z in (("泰", 2.676, 3.894), ("社", 2.296, 3.894),
                         ("山", 2.676, 3.517), ("区", 2.296, 3.517)):
        glyph(b, letter, (-3.342, y, z), .32, IVORY)
    for i, key in enumerate("学生社区服务中心"):
        glyph(b, key, (-3.283, 1.68-.652*i, 3.715), .589, IVORY)
    marker(b, 5.097, 5.857)

    # At 06:07 the east end has a small closed door above short outside steps.
    # Resolve the excess R74.4 drop inside, behind that door, not in the street.
    base_z = -5.05*22/30
    b.box("东端下沉门廊", b.w-.212, 0, base_z/2, .215, 4.74, -base_z+.024, IVORY)
    b.box("东端灰门", b.w-.081, .415, base_z+1.101, .117, 1.134, 2.203, "#8C8E85")
    for y in (-.184, 1.014):
        b.box("东侧门套灰石", b.w-.05, y, base_z+1.11, .121, .083, 2.247, BAND)
    b.box("东侧门套横槛", b.w-.051, .416, base_z+2.23, .124, 1.303, .083, BAND)
    b.box("东端门把手", b.w+.027, -.012, base_z+1.109, .09, .194, .036, DARK)
    for lo, hi, bot in ((-2.231, -.212, base_z), (1.048, 2.231, base_z), (-.212, 1.048, base_z+2.267)):
        tile_end(b, b.w-.104, lo, hi, bot, -.124, 1)
    tile_end(b, b.w-.02, -3.32, 3.32, .178, 1.286, 1)
    b.box("东梯平台压顶", b.w-.108, 0, 1.329, .27, 6.696, .059, EDGE)
    b.box("东侧下沉连桥", b.w-1.482, 0, .091, 2.953, 6.674, .217, EDGE)
    b.box("东侧连桥栏板", b.w-.124, 0, .746, .208, 6.64, 1.146, IVORY)
    b.pipe("东端红管", (b.w+.029, -3.211, -.226), (b.w+.029, b.h-.10, -.226), .073, PIPE)
    b.pipe("东北角竖管", (b.w+.038, b.h-.139, -3.916), (b.w+.038, b.h-.139, -.226), .079, PIPE)
    for k in SIDES:
        # The grass bank is a local wedge attached to the retaining wall.
        ring = [(b.w-.016, 2.253), (b.w+5.976, 2.253),
                (b.w+5.976, b.h), (b.w-.016, b.h)]
        points = [(x, k*y, z) for (x, y), z in zip(ring, (-3.734, -5.053, -5.053, -3.734))]
        points += [(x, y, -6.527) for x, y, _ in points]
        faces = ((0, 1, 2, 3), (0, 4, 5, 1), (3, 7, 4, 0), (2, 6, 7, 3), (1, 5, 6, 2))
        b.mesh("东端路侧草坡", points, faces if k > 0 else [f[::-1] for f in faces], "#748554")
        tile_end(b, b.w+.065, *sorted((k*2.271, k*b.h)), -3.699, .027, 1)
        for j in range(9 if k > 0 else 1):
            y = k*(2.354+j*(b.h-2.512)/8)
            b.pipe("红管金属抱箍", (b.w+.029, y-.026, -.226), (b.w+.029, y+.026, -.226), .095, DARK)
        b.box("东端护壁踢脚", b.w+.067, k*(b.h+2.253)*.5, -3.657, .077, b.h-2.254, .166, BAND)
        b.box("东端白砖护壁", b.w+.015, k*(b.h+2.251)/2, -1.835, .10, b.h-2.251, 3.722, IVORY)


def entrance7(b):
    marker(b, -6.79, 5.765)
    entrance_details(b)
    for yy in (3.726, 5.815):
        b.box("西北窗洞侧墙", 1.5, yy, 1.732, .419, .502, 3.466, IVORY)
    for z, h in ((.49, 1.018), (2.924, 1.076)):
        b.box("西北小室", 1.50, 4.776, z, .398, 1.731, h, IVORY)
    b.box("窗后墙", 2.886, 4.786, 1.638, .152, 2.496, 3.27, "#797469")
    window_pelmet(b, 1.972, 5.078, .998, .844, 1.307, "#B9AA81", 32)
    b.box("小窗木台", 1.917, 4.782, .919, 1.019, 1.922, .093, "#947753")
    b.box("西北小檐", 1.188, 4.749, 2.487, .58, 1.831, .102, "#7A5C55")
    b.pipe("西门红色立管", (-.14, -3.375, .032), (-.14, -3.375, 3.041), .082, PIPE)
    b.pipe("红管弯头", (-.14, -3.375, 3.012), (.74, -3.375, 3.148), .083, PIPE)
    for z in (.349, 1.564, 2.638):
        b.box("立管抱箍", -.096, -3.416, z, .248, .255, .05, DARK)
    # In front of the white wing, clear of the through passage.
    b.pipe("西侧消防栓", (-.627, -4.423, -.12), (-.627, -4.423, 1.132), .103, "#A0312B")
    b.pipe("消防栓横口", (-.627, -4.713, .67), (-.627, -4.189, .67), .082, "#A0312B")
    for z in (.40, .942, 1.082):
        b.pipe("消防栓接口", (-.627, -4.423, z), (-.627, -4.423, z+.055), .154, PIPE)


def graded_entry(b, approach, south, north, outside):
    """A two-metre flush centre strip on the old sloping verge, with tapered cheeks."""
    half = b.h+.075
    knots = (-half, -1.62, -1., 0., 1., 1.62, half)

    def sample(y, t):
        f = (y+half)/(2*half)
        edge = approach[0]*(1-f)+approach[1]*f
        if b.n == 3:
            rise = -.101+y/half*((north+.101) if y > 0 else (-south-.101))
            measured = -.2045 + y*(-.0244 if y > 0 else -.0233)
        else:
            rise = south*(1-f)+north*f
            measured = -.228144-.00883*y if b.n == 7 else -.63697-.0598*y
        if b.n != 8 and abs(y) <= 1.:
            rise = measured+.007
        if b.n == 7:
            # Darker concrete continues around the existing verge trees.
            tone = "#ABA69D" if y <= -1.62 or y > 1.62 else "#BAB4AA"
        else:
            tone = "#B6B5AF"
        return (edge+t*(outside-edge), y, rise*(1-t)), tone

    nx = 8 if b.n in (3, 4) else 4
    for y0, y1 in zip(knots, knots[1:]):
        rows = max(1, round((y1-y0)/.84))
        for row in range(rows):
            left = y0+(y1-y0)*row/rows
            right = y0+(y1-y0)*(row+1)/rows
            for j in range(nx):
                t0, t1 = j/nx, (j+1)/nx
                pts = [sample(y, t)[0] for y, t in ((left, t0), (left, t1), (right, t1), (right, t0))]
                walls = [(0, 1, 2), (0, 2, 3)]
                if not j:
                    walls.append((4, 0, 3, 7))
                if left == -half:
                    walls.append((4, 5, 1, 0))
                if right == half:
                    walls.append((7, 3, 2, 6))
                shade = sample(right, t1)[1]
                if (j+row)%5 == 2:
                    shade = "#AFAFA7"
                if b.n == 4 and right > half-.741:
                    shade = "#A17C6A" if j%2 == 1 else "#A98173"
                if b.n == 3 and abs(right-1.62) < .01:
                    shade = "#C39C77"
                b.mesh("西侧接路铺装", pts+[(x, y, -b.sill-1.75) for x, y, _ in pts], walls, shade)
                for pair in ((0, 1), (0, 3)):
                    p, q = (pts[i] for i in pair)
                    a = [u*.994+v*.006 for u, v in zip(p, q)]
                    c = [u*.006+v*.994 for u, v in zip(p, q)]
                    b.beam("西门灰石拼缝", (*a[:2], a[2]-.002), (*c[:2], c[2]-.002),
                           .012, .011, "#797771")
                if b.n in (3, 4) and (left == -half or right == half):
                    k = 1 if right == half else -1
                    a, c = (pts[3], pts[2]) if k > 0 else pts[:2]
                    for i in range(9):
                        def facing(p):
                            return p[0], p[1]+k*.004, p[2]-.143-i*.455
                        u = [l*.996+r*.004 for l, r in zip(a, c)]
                        v = [l*.004+r*.996 for l, r in zip(a, c)]
                        b.beam("坡侧勒脚拼缝", facing(u), facing(v), .025, .014, "#7F807F")
                    b.box("坡侧灰石竖缝", a[0], a[1]+k*.005, a[2]-2.003, .012, .02, 3.986, BAND)
    if b.n in (3, 4):
        for k in SIDES:
            for i in range(10):
                b.box("高台灰石横缝", (b.w+outside)/2, k*(b.h+.007), -.624-i*.481,
                      b.w-outside, .019, .011, "#989792")
            for i in range(48):
                b.box("高台灰石竖缝", outside+(b.w-outside)*(i+.5)/48, k*(b.h+.007),
                      -2.747, .013, .022, 4.785, "#A0A29D")
            for i in range(11):
                b.box("沿街挑台侧石横缝", outside*.5, k*(b.h+.079), -.154-i*.451,
                      -outside-.002, .021, .018, "#979997")
            for i in range(4):
                b.box("沿街挑台侧石竖缝", outside*(i+.5)/4, k*(b.h+.079), -2.397,
                      .009, .032, 4.766, "#858685")


def side_joints(b, x0, x1, y, z0, z1, direction, pitch=.092, level=.224):
    nx, nz = max(1, round((x1-x0)/pitch)), max(1, round((z1-z0)/level))
    for j in range(1, nx):
        b.box("侧墙竖向瓷缝", x0+(x1-x0)*j/nx, y+direction*.002, (z1+z0)/2,
              .005, .006, z1-z0, "#B0B1AA")
    for j in range(1, nz):
        b.box("侧墙横向瓷缝", (x0+x1)/2, y+direction*.003, z0+(z1-z0)*j/nz,
              x1-x0, .006, .008, "#A9ABA6")


def tile_end(b, x, y0, y1, z0, z1, sign, pitch=.092, level=.224):
    """Fine vertically laid ceramic strips on the end walls, with separate recessed joints."""
    ny, nz = max(1, round((y1-y0)/pitch)), max(1, round((z1-z0)/level))
    cy, zc = (y1+y0)/2, (z1+z0)/2
    for j in range(1, ny):
        b.box("山墙竖向瓷缝", x+sign*.002, y0+(y1-y0)*j/ny, zc,
              .005, .0046, z1-z0, "#B0B1A9")
    for j in range(1, nz):
        b.box("山墙横向瓷缝", x+sign*.0021, cy, z0+(z1-z0)*j/nz,
              .006, y1-y0, .009, "#A9ABA6")


def floor_joints(b, x0, x1, y0, y1, z, step=.811):
    nx, ny = max(1, round((x1-x0)/step)), max(1, round((y1-y0)/step))
    for j in range(1, nx):
        b.box("地面石材拼缝", x0+(x1-x0)*j/nx, (y0+y1)/2, z-.002, .009, y1-y0, .01, "#81817B")
    for i in range(1, ny):
        b.box("地面石材拼缝", (x0+x1)/2, y0+(y1-y0)*i/ny, z-.003, x1-x0, .01, .01, "#81817B")


def stair_cap(b, x, length, top, j):
    for k in range(4):
        cy = (k-1.5)*1.006
        shade = ("#B9B9B4", "#CBC9C1", "#C4C3B9")[(j+3*k+j*k)%3]
        b.box("梯面分幅灰石", x+length*.5+.016, cy, top-.011,
              length-.005, .997, .034, shade)
    for dx in (.062, .095):
        b.box("步级防滑刻槽", x+length-dx, 0, top+.005, .011, 3.986, .006, "#8F918A")
    b.box("踏面下收口", x+length+.004, 0, top-.042, .012, 4.038, .025, "#908F87")


def north_terrace(b):
    # Two diagonally sloping red paver routes lead between the verge and the
    # office steps. Keep the existing roadside trunks outside the two paths.
    grade = ((0, -1.209), (4., -1.275), (9., -1.459), (14., -1.635),
             (19., -1.875), (24., -2.134), (29., -2.423), (34., -2.719),
             (39., -3.037), (44., -3.362), (49., -3.674), (52.75, -3.904))

    def sample(x):
        for (a, lo), (c, hi) in zip(grade, grade[1:]):
            if a <= x <= c:
                return lo+(hi-lo)*(x-a)/(c-a)
        raise ValueError(x)

    def point(x, t):
        terminal = (7.986-.01796*x)/b.c
        return x, b.h+1.909+(terminal-1.909)*t, -.323+t*(sample(x)+1.339)

    doors = (b.bay_x(2.5), b.bay_x(3.5))
    grid = sorted([x for x, z in grade]+[x+delta for x in doors for delta in (-1.18, 1.18)])
    for x0, x1 in zip(grid, grid[1:]):
        path = min(abs(u-(x0+x1)/2) for u in doors) < 1.18
        for j, (lo, hi, color) in enumerate(((0, .30, "#AC7D6B"), (.30, .92, "#788A57"),
                                              (.92, 1, "#A1947F"))):
            grass = j == 1 and not path
            if j == 1 and path:
                color = "#A17365"
            pts = [point(x0, lo), point(x1, lo), point(x1, hi), point(x0, hi)]
            pts += [(x, y, -4.475) for x, y, _ in pts]
            faces = [(0, 1, 2), (0, 2, 3)]
            if x0 == 0:
                faces.append((3, 7, 4, 0))
            if x1 == grade[-1][0]:
                faces.append((1, 5, 6, 2))
            if j == 2:
                faces.append((2, 6, 7, 3))
            b.mesh("紫荆路贴坡" if grass else "北侧接坡", pts, faces, color)
            if not grass and j < 2:
                # Follow each triangle exactly at the diagonal, including where
                # the bank changes grade across the two office entries.
                p0, p1, p2, p3 = pts[:4]
                def blend(a, c, ratio):
                    q = [u+(v-u)*ratio for u, v in zip(a, c)]
                    q[2] -= .002
                    return q
                for k in range(1, 6 if j == 0 else 11):
                    t = k/(6 if j == 0 else 11)
                    q = blend(p0, p2, t)
                    for v in (blend(p0, p3, t), blend(p1, p2, t)):
                        b.beam("路面砖横缝", q, v, .012, .009, "#7B5A4A")
                n = max(1, round((x1-x0)/.392))
                for i in range(1, n):
                    q = blend(p0, p2, i/n)
                    for v in (blend(p0, p1, i/n), blend(p3, p2, i/n)):
                        b.beam("路面砖纵缝", q, v, .01, .011, "#825E4B")

def studio8(b):
    # North-facing two-bay office, west service door, stepped brick apron.
    h = b.h
    north_terrace(b)
    west_glazing(b, .363, (h+3.51)/2, h-4.15, .038, 3.322, 5, "#6D8A84")
    for j in range(5):
        width = (h-4.15)/5
        cy = 3.83+width*(j+.5)
        height = 2.71-.072*(j%3)
        b.box("西侧卷帘", .557, cy, 3.278-height*.5, .027, width-.042, height, "#D0BF99")
        b.box("西侧卷帘底边", .522, cy, 3.266-height, .056, width-.017, .061, "#887A65")
        for i in range(14):
            b.box("卷帘细压纹", .544, cy, 3.215-(i+.5)*(height-.061)/14,
                  .018, width-.064, .007, "#998965")
        b.pipe("帘盒铝管", (.566, cy-width*.47, 3.295), (.566, cy+width*.47, 3.295), .069, ALU)
    for yy in (4.166, 6.213, 8.294):
        ceiling_lamp(b, 1.378, yy, 3.43, .659, .793)
    for yy in (3.711, h-.289):
        tile_end(b, -.0185, yy-.278, yy+.278, .015, 3.689, -1)
    x = b.bay_x(3)
    for j in range(3):
        b.box("北侧红砖台阶", b.w/2, h+.415+j*.594, -2.143-j*.152,
              b.w-.14, .862-j*.115, 4.266, "#AF8574")
        front, z = h+.846+j*.5365, -.010-j*.152
        start = h+j*.5365+(.31 if j else 0.)
        floor_joints(b, .072, b.w-.072, start, front, z, .299)
        for i in range(165):
            b.box("北阶立面红砖缝", .074+(i+.5)*(b.w-.147)/165, front+.003,
                  z-.078, .011, .014, .144, "#7F5B49")
        b.box("红砖梯沿", b.w*.5, front-.023, z-.013, b.w-.128, .082, .025, "#946955")
    b.box("北侧服务墙", b.bay_x(1), h-.936, 1.778, b.step*2+.55, .226, 3.569, IVORY)
    b.box("服务门", b.bay_x(1)+1.7, h-.784, 1.194, 1.27, .098, 2.395, "#756B60")
    sx = b.bay_x(1)+1.7
    for k in SIDES:
        b.box("服务门钢框", sx+k*.623, h-.684, 1.189, .083, .186, 2.378, "#6E6B62")
    b.box("服务门上框", sx, h-.684, 2.372, 1.337, .171, .091, "#62564A")
    b.box("服务门锁芯", sx-.474, h-.718, 1.013, .089, .084, .183, DARK)
    b.box("门锁铝把手", sx-.407, h-.661, 1.033, .195, .064, .029, ALU)
    for j in (0, 1):
        b.box("服务高窗", b.bay_x(j+.5), h-.794, 2.79, .578, .102, .538, DARK)
        b.box("服务窗灰石压边", b.bay_x(j+.5), h-.739, 2.514, .674, .274, .077, "#9B9A90")
        for r in range(-2, 3):
            b.box("服务高窗铝百叶", b.bay_x(j+.5), h-.738, 2.776+r*.096, .584, .096, .035, BAND)
    for j in range(3):
        for a in (0., 1.517, 3.19):
            b.pipe("给水管管箍", (b.bay_x(1)+j*.191, h-.434, a),
                   (b.bay_x(1)+j*.191, h-.434, a+.083), .081, BAND)
        b.pipe("北端并排立管", (b.bay_x(1)+j*.191, h-.434, .0),
               (b.bay_x(1)+j*.191, h-.434, FLOOR), .069, (IVORY, BLUE, IVORY)[j])
    b.box("明德书苑门楣", x, h-.123, 3.337, b.step*2+.38, .412, .822, "#AB987E")
    for j in range(87):
        b.box("门楣浅金竖槽", x+(j-43)*b.step/43, h+.108, 3.359, .078, .093, .803, "#C4AF8E")
    for j in (-1, 0, 1):
        b.box("工作室米色柱", x+j*b.step, h-.274, 1.46, .462, .73, 2.929, "#B5A185")
        for r in (-1, 0, 1):
            b.box("柱面浅金竖槽", x+j*b.step+r*.131, h+.108, 1.46, .062, .104, 2.936, "#C4AF8E")
    for k in SIDES:
        cx, face, glass = x+k*b.step*.5, h-.101, h-.183
        half = b.step*.5-.229
        b.box("书苑顶面铝轨", cx, glass, 2.857, half*2, .233, .146, "#615F51")
        b.box("书苑地面灰石", cx, face, .039, half*2, .581, .087, "#9C8E74")
        b.box("书苑门槛铝轨", cx, glass, .111, half*2-.01, .139, .068, METAL)
        zones = (-half, -(half+1.015)/2, -1.015, 0., 1.015, (half+1.015)/2, half)
        for j, (u, v) in enumerate(zip(zones, zones[1:])):
            door = j in (2, 3)
            xx = cx+(u+v)*.5
            b.box("书苑推拉玻璃" if door else "书苑侧玻固定扇",
                  xx, glass, 1.461, v-u-.021, .02, 2.694, "#304F4E")
            for zz in (.123, 2.772):
                b.box("书苑地弹簧" if door else "书苑玻璃铝边", xx, glass, zz,
                      v-u-.027, .072, .062, "#7D8785")
            if j not in (0, 3):
                b.box("书苑竖向胶缝", cx+u, glass-.021, 1.436, .016, .044, 2.709, DARK)
            for row, color in enumerate(("#356DC2", "#70AE30", "#288B64")):
                pts, faces = [], []
                for i in range(15):
                    dx = u+.011+(v-u-.022)*i/14
                    t = dx/half
                    y = glass+.015+.002*row
                    slope = .45*(1-t*t)+.12*sin(t*4) if k < 0 else .45*t*t-.19*t
                    z = .205+(.165 if k < 0 else .134)*row+slope
                    pts.extend([(cx+dx, y, z), (cx+dx, y, z+(.191 if k < 0 else .157))])
                    if i:
                        n = 2*i
                        faces.append((n-2, n-1, n+1, n))
                b.mesh("窗面贴膜彩带", pts, faces, color)
            if door:
                dx = .139 if j == 3 else -.139
                for z in (.992, 1.581):
                    b.pipe("书苑金属把手背撑", (cx+dx, glass-.023, z),
                           (cx+dx, glass+.127, z), .019, ALU, 12)
                b.pipe("书苑金属把手", (cx+dx, glass+.109, .927),
                       (cx+dx, glass+.109, 1.643), .02, ALU, 12)
                for zz in (.183, 2.715):
                    b.box("不锈钢固定夹", cx+dx*6.3, glass, zz, .213, .072, .117, METAL)
        # Sweeping edge bands on the panes, below the frame and the lettering.
        for row, colour in enumerate(("#287649", "#A7B039", "#E3BC52")):
            pts, faces = [], []
            for i in range(21):
                t = i/20
                for r in (row, row+1):
                    dx = half-.036-(.453-.064*r)*t**2-r*.286*t**2
                    z = .846+(1.91-.068*r)*(t**.62)
                    pts.append((cx+k*dx, glass+.023, z))
                if i > 1:
                    n = 2*i
                    faces.append((n-2, n-1, n+1, n))
            b.mesh("窗面贴膜弧带", pts, faces if k == 1 else [f[::-1] for f in faces], colour)
        b.box("书苑后墙", cx, h-4.681, 1.728, b.step-.002, .134, 3.458, "#E4DCC9")
        b.box("书苑内侧白墙", cx+k*(b.step*.5-.031), h-2.351,
              1.756, .127, 4.778, 3.519, "#D9D7C7")
        b.box("书苑后墙木饰面", cx, h-4.58, .418, b.step-.107, .136, .833, "#987956")
        reading_room(b, cx+(1.404 if k > 0 else -.689), h-1.871, k)
        for col in (-1, 0, 1):
            ceiling_lamp(b, cx+col*1.776, h-2.284, 3.425, .559, .551)
    b.box("书苑中间侧墙", x, h-2.417, 1.636, .206, 4.548, 3.305, "#CCBFA8")
    for j, key in enumerate("明德书苑"):
        glyph(b, key, (x+b.step*.5+1.562-j*1.206, h+.209, 3.356), .586, "#8A392B",
              north=True, depth=.086)
    for j, key in enumerate("辅导员工作室"):
        glyph(b, key, (x-b.step*.5-1.175-j*.296, h-.147, 2.103), .259, "#96C481",
              north=True, depth=.022)
    # Only the circular surround and green motif are clear from the road.
    xx = x+b.step-.795
    for r, y, shade in ((.328, .196, "#3D8365"), (.287, .223, "#E4E4CF")):
        b.pipe("书苑圆形金属章", (xx, h+.094, 3.339), (xx, h+y, 3.339), r, shade, 32)
    for k in SIDES:
        pts = [(xx, h+.224, 3.179), (xx+k*.021, h+.224, 3.35), (xx+k*.193, h+.224, 3.449),
               (xx+k*.178, h+.224, 3.276)]
        b.mesh("书苑圆章绿叶纹", pts, [(0, 1, 2, 3)] if k > 0 else [(0, 3, 2, 1)], "#47745E")

# Parking. Local origin of the existing instance rows belongs to the assembly.

def approach_cover(b, edge_a, edge_b, edge_c):
    """Shallow inspection cover at the right of the entrance. Its function is unknown."""
    # Fit to the existing triangle 0,2,3. The old road and the ramp stay untouched.
    ax, ay, az = edge_a
    bx, by, bz = edge_b
    cx, cy, cz = edge_c
    dx = (cz-bz)/(cx-bx)
    dy = (az-bz-(ax-bx)*dx)/(ay-by)

    def skin(name, polygon, lower, upper, colour):
        corners = [(x-2.566, y-2.606) for x, y in polygon]
        verts = [(x, y, bz+dx*(x-bx)+dy*(y-by)+z)
                 for z in (lower, upper) for x, y in corners]
        faces = [(3, 2, 1, 0), (4, 5, 6, 7)]
        for a in range(4):
            c = (a+1)%4
            faces.append((a, c, c+4, a+4))
        b.mesh(name, verts, faces, colour)

    def slab(name, x, y, half_x, half_y, lo, hi, shade):
        pts = [(x+a*half_x, y+c*half_y) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        skin(name, pts, lo, hi, shade)

    slab("检查盖底缝", 0., 0., .384, .462, -.018, .001, "#36342F")
    for k in SIDES:
        slab("检查盖边框", k*.368, 0., .017, .463, -.008, .0041, "#777668")
        slab("检查盖边框", 0., k*.446, .351, .017, -.009, .004, "#777668")
    slab("检查盖铸铁面", .0, .0, .345, .423, .0004, .0029, "#66685E")
    for k in SIDES:
        slab("检查盖铸铁压边", k*.327, 0., .007, .408, .0014, .0045, "#817E71")
        slab("检查盖铸铁压边", 0., k*.401, .319, .007, .0014, .0044, "#817E71")
        slab("检查盖提手座", .0, k*.349, .053, .022, .0012, .0041, "#848175")
        slab("检查盖提手缝", .0, k*.349, .034, .009, .0036, .00435, "#282922")
    # Pattern, hardware and dimensions are approximations. No unverified lettering.
    for i in range(-6, 7):
        for j in range(-7, 8):
            if abs(i) <= 1 and abs(j) == 7:
                continue
            x, y = i*.048, j*.049
            r = 1 if (i+j)%2 else -1
            pts = [(x+u-r*v, y+r*u+v) for u, v in
                   ((-.014, 0.), (0., -.004), (.014, 0.), (0., .004))]
            skin("检查盖防滑纹", pts, .0024, .00495, "#868274")


def parking_approach(b):
    # The kerbstone drops away at both yellow strips in the 06:02.5 approach.
    edges = (-7.309, -2.052, -1.62, 1.62, 2.052, 7.309)
    heights = (-.065, -.105, -.2061, -.2391, -.142, -.191)
    for j, (a, c) in enumerate(zip(edges, edges[1:])):
        x = lambda y: -3.0535-.101*y/14.618
        pts = [(x(a), a, heights[j]), (0., a, 0.), (0., c, 0.), (x(c), c, heights[j+1])]
        pts += [(u, v, -3.474) for u, v, _ in pts]
        faces = [(0, 1, 2), (0, 2, 3), (0, 3, 7, 4)]
        if j == 0:
            approach_cover(b, pts[0], pts[2], pts[3])
            faces.append((0, 4, 5, 1))
        if c == edges[-1]:
            faces.append((2, 6, 7, 3))
        b.mesh("车棚坡口", pts, faces, "#B3B0A7")
    for k in SIDES:
        for j in range(4):
            px = -.241+.097*j
            for d in (-.157, .157):
                b.pipe("车棚入口金属地脚", (px, k*(2.144+d), -.101),
                       (px, k*(2.144+d), .003), .017, "#7A807B")


def canopy_bracket(b, x, k, y):
    for side in SIDES:
        b.box("钢柱顶角码", x+.094*side, k*y, 2.269, .035, .198, .236, "#B58138")
        b.box("柱脚钢压板", x+.073*side, k*y, .213, .141, .251, .035, "#9C7138")
        for dz in (-.062, .062):
            b.pipe("钢柱顶角码螺帽", (x+.104*side, k*y, 2.269+dz),
                   (x+.129*side, k*y, 2.269+dz), .022, "#DAB267", 6)
            xx, yy = x+side*.113, k*(y+dz)
            b.pipe("钢柱地脚螺帽", (xx, yy, .217), (xx, yy, .249), .016, DARK, 6)
    b.box("门架折边金属板", x, k*y, 2.389, .225, .268, .075, "#AB7831")
    b.box("钢柱脚警示反光条", x, k*y, .51, .175, .166, .065, "#E7D68C")


def canopy_panel(b, px, k, r):
    shade = ("#6799A1", "#79A5A6", "#6697AA")[r%3]
    b.box("顶板细肋", px-.479, k*3.781, 2.842, .059, 4.541, .064, "#A4B4AD")
    # Continuous translucent corrugations across each standard span.
    pts, faces = [], []
    for j in range(7):
        for delta, rise in ((0., 0.), (.35, 0.), (.52, .033), (.77, .033), (.91, 0.)):
            xx = px-.487+(j+delta)*.9744/7
            i = len(pts)
            for yy in (1.521, 6.038):
                hh = 2.726+rise+.027*(yy-1.521)
                pts.extend(((xx, k*yy, hh), (xx, k*yy, hh+.011)))
            if i:
                faces += [(i-4, i-2, i+2, i), (i-3, i+1, i+3, i-1),
                          (i-4, i, i+1, i-3), (i-2, i-1, i+3, i+2)]
    faces += [(0, 1, 3, 2), (i, i+2, i+3, i+1)]
    b.mesh("车棚蓝绿夹胶玻璃顶板", pts, faces if k > 0 else [f[::-1] for f in faces], shade)
    b.beam("顶板下承钢条", (px-.479, k*1.521, 2.698), (px-.479, k*6.038, 2.818),
           .056, .101, "#729FA2")


def entry_fixtures(b, k):
    b.box("红箱门钢框", 1.518, k*5.986, .297, .021, .391, .476, "#7E302E")
    b.box("入口箱门", 1.502, k*5.986, .297, .019, .361, .437, "#A43E30")
    b.box("箱门锁扣", 1.488, k*5.882, .418, .022, .058, .088, "#B4AD93")
    for j in range(3):
        b.box("箱门百叶", 1.487, k*5.997, .147+j*.032, .025, .218, .012, "#95372F")
    # Folded light-coloured guide rails, in front of the first parking cell.
    for y in (4.448, 5.053):
        pts = [(.821, k*y, .012), (.821, k*y, .775), (.841, k*y, .826),
               (.897, k*y, .854), (1.059, k*y, .854)]
        for a, c in zip(pts, pts[1:]):
            b.pipe("车棚入口钢管", a, c, .026, "#CEA582", 12)
        b.box("入口钢管脚板", .82, k*y, .022, .238, .218, .045, "#AC805A")
    b.pipe("车棚入口钢管横联", (1.059, k*4.432, .854), (1.059, k*5.072, .854),
           .028, "#CEA582", 12)
    for y in (1.609, 5.992):
        b.box("顶棚纵向钢包边", 23.174, k*y, 2.741 if y < 4 else 2.828,
              44.315, .091, .149, "#708D88")
    for i in range(9):
        x = 1.281+4.872*i
        for j in range(2):
            y = k*(2.727+j*2.353)
            b.box("棚面下横向钢檩", x+2.436, y, 2.694+j*.057, 4.823, .063, .107, "#899E95")
        if i > 0:
            for r in (0., 1., 2., 3.):
                yy = k*(2.113+r*1.212)
                b.box("分隔板铝收口", x-.117, yy, .844, .123, .054, 1.702, "#7D9593")
        if i in (1, 3, 6):
            b.box("停车位排水沟暗线", x+.074, k*6.159, .001, 1.054, .342, .011, DARK)
            for r in range(14):
                b.box("排水沟盖板", x-.419+r*.076, k*6.159, .008, .044, .339, .019, "#8F9184")


def shelters(m):
    """Cycle parking at the gap between 7 and 8, tied to the 8 pad."""
    b = Frame.parking(m)
    length = 46.60
    parking_approach(b)
    b.box("停车区地坪", length/2, 0, -1.82, length, 12.96, 3.64, "#B8B7AC")
    for k in SIDES:
        # Match the two differently angled plinths without a step across the aisle.
        edge = 7.485 if k < 0 else 7.491
        slope = .01712 if k < 0 else .01888
        lip = .179 if k < 0 else -.095
        strip = [(0, k*6.47, 0), (length, k*6.47, 0),
                 (length, k*(edge+length*slope), lip), (0, k*edge, lip)]
        pts = strip+[(x, y, -3.59) for x, y, _ in strip]
        faces = [(0, 1, 2, 3), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        b.mesh("车棚两侧接坡", pts, faces if k > 0 else [f[::-1] for f in faces], "#B3B1A6")
        b.box("车道黄线", 23.26, k*1.957, .0005, 43.89, .101, .002, "#E8BC51")
        # The center gap is deliberately open. Paired rows of posts are outside the lane.
        for y in (1.635, 3.766, 5.928):
            b.box("车棚纵梁", 23.184, k*y, 2.639, 44.27, .149, .173, OCHRE)
        for j in range(10):
            x = 1.281+j*4.872
            for y in (2.57, 5.32):
                canopy_bracket(b, x, k, y)
                b.box("车棚方柱", x, k*y, 1.288, .167, .161, 2.592, OCHRE)
                b.box("车棚柱脚", x, k*y, .106, .242, .246, .212, "#B88542")
                b.beam("车棚腋撑", (x, k*y, 2.013), (x, k*(y+(.57 if y < 4 else -.57)), 2.531),
                       .104, .108, OCHRE)
            b.box("车棚横梁", x, k*3.784, 2.491, .159, 4.437, .186, "#BA853F")
            if not j:
                b.box("车棚入口收边", x-.183, k*3.784, 2.642, .119, 4.498, .201, OCHRE)
                continue
            b.box("分段挡板", x-.117, k*3.919, .839, .092, 3.809, 1.674, "#9FB6B2")
            b.box("挡板压条", x-.116, k*3.919, 1.695, .121, 3.837, .063, "#738E8C")
            for r in range(5):
                px = x-4.872+(r+.5)*.9744
                canopy_panel(b, px, k, r)
        entry_fixtures(b, k)

        b.box("车棚入口红箱", 1.749, k*5.983, .286, .437, .428, .581, "#AC3C2D")
        b.box("入口箱盖", 1.746, k*5.983, .602, .482, .454, .067, "#843A2D")


def build(m):
    for info in DORMS:
        b = Frame(m, info)
        for direction in SIDES:
            side_bays(b, direction)
        spine(b)
        base(b)
        side_clerestory(b)
        {3: orange_gate, 4: community, 7: entrance7, 8: studio8}[b.n](b)
    shelters(m)
