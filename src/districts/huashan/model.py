# SPDX-License-Identifier: MIT
"""Roadside assemblies for the Huashan district. Dimensions in local metres.

The wall frames follow existing footprint edges. Their positive Y faces the
street and Z is always relative to the building pad. See evidence.md.
"""
from math import atan2, cos, hypot, sin

IVORY = "#E6E3DA"
GLAZE = "#944C43"
VERMILION = "#A44746"
ALUMINIUM = "#CED2CD"
IRON = "#374144"
GUNMETAL = "#536365"

# Outside winding for the extrusion of a counterclockwise plane polygon.
def _faces(n):
    return [tuple(range(n - 1, -1, -1)), tuple(range(n, n * 2))] + [
        (i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)
    ]


class _Frame:
    def __init__(self, m, start, end):
        self.m = m
        self.x, self.y = start
        dx, dy = end[0] - self.x, end[1] - self.y
        self.length = hypot(dx, dy)
        self.a, self.c, self.s = atan2(dy, dx), dx / self.length, dy / self.length

    def point(self, u, v, z):
        return (self.x + self.c * u - self.s * v, self.y + self.s * u + self.c * v, z)

    def box(self, name, u, v, z, w, d, h, paint):
        self.m.box(name, self.point(u, v, z), (w, d, h), paint, yaw=self.a)

    def line(self, name, a, b, width, depth, paint):
        self.m.beam(name, self.point(*a), self.point(*b), width, depth, paint)

    def tube(self, name, a, b, r, paint, sides=8):
        self.m.cylinder(name, self.point(*a), self.point(*b), r, paint, sides=sides)

    def cross(self, name, start, stop, section, paint):
        # Extrude a convex YZ section along local X.
        points = [self.point(u, v, z) for u in (start, stop) for v, z in section]
        self.m.mesh(name, points, _faces(len(section)), paint)


def _condenser(f, u, reverse):
    """A low-mounted fan unit as seen below the western windows at 12:08."""
    sign = -1 if reverse else 1
    fan = u - sign * .108
    for x in (u - .305, u + .305):
        f.box("外机三角托架", x, .636, .288, .041, .602, .045, GUNMETAL)
        f.line("外机三角托架", (x, .343, .053), (x, .872, .279), .034, .035, GUNMETAL)
        f.box("外机减振座", x, .734, .326, .075, .275, .035, IRON)
    f.box("外机机壳", u, .731, .635, .872, .347, .55, "#CBCECA")
    f.box("外机机顶折边", u, .741, .926, .902, .373, .039, IVORY)
    f.tube("风扇外圈", (fan, .902, .634), (fan, .933, .634), .245, ALUMINIUM, 20)
    f.tube("风扇内腔", (fan, .927, .634), (fan, .941, .634), .222, IRON, 20)
    f.tube("风扇轮毂", (fan, .94, .634), (fan, .964, .634), .043, GUNMETAL, 10)
    for j in range(-4, 5):
        dz = .046 * j
        w = 2 * (.223**2 - dz**2) ** .5
        f.box("扇口横栅", fan, .951, .634 + dz, w, .015, .012, "#798587")
        f.box("扇口竖栅", fan + dz, .966, .634, .012, .012, w, "#7D898A")
    for j in range(6):
        f.box("机壳散热孔", u + sign * .293, .91, .56 + j * .04,
              .172, .013, .017, "#828C8B")
    f.box("外机端盖", u + sign * .294, .923, .809, .165, .027, .061, "#648692")
    pipe = [(u + sign * .425, .694, .515), (u + sign * .532, .689, .515),
            (u + sign * .617, .657, .635), (u + sign * .648, .605, .969),
            (u + sign * .739, .46, 1.096), (u + sign * .739, .207, 1.096)]
    for a, b in zip(pipe, pipe[1:]):
        f.tube("外机保温管弯头", a, b, .031, "#CDC9B3")


def _plant(f, u, z, n):
    # Short leaves emerging above the existing trough. Solid folded blades.
    for j in range(n):
        t = j * 2.4
        x, y = u + .057 * (j - n * .5), .651 + .045 * sin(t)
        dx, dy = .137 * cos(t), .132 * sin(t)
        h = .127 + .072 * (1 + sin(2.3 * t))
        pts = [(x, y, z), (x + dx - dy*.37, y + dy + dx*.37, z + h*.83),
               (x + dx*1.82, y + dy*1.82, z + h), (x + dx + dy*.37, y + dy - dx*.37, z + h*.83),
               (x + dx, y + dy, z + h*1.06), (x + dx, y + dy, z + h*.62)]
        # Top ring as viewed along +Z goes 0,3,2,1.
        fs = [(i, (i+3) % 4, 4) for i in range(4)] + [(i, (i+1) % 4, 5) for i in range(4)]
        f.m.mesh("窗槽散叶", [f.point(*v) for v in pts], fs,
                 ("#617C40", "#85A058", "#496E40")[j % 3])


def _trough(f, u, h, sprout=False):
    # The glazed face sits forward of both releases' ledges. The side
    # consoles have a chamfered underside and a smaller inner return.
    f.box("红釉槽板", u, .847, h - .164, 2.304, .089, .335, GLAZE)
    f.box("窗槽底板", u, .648, h - .341, 2.346, .483, .065, "#A9A294")
    f.box("窗槽后沿", u, .478, h - .163, 2.31, .081, .316, IVORY)
    f.box("窗槽覆土", u, .663, h - .088, 2.302, .30, .065, "#584D40")
    for q in (-1, 1):
        x = u + 1.234 * q
        f.cross("釉砖槽台折角托板", x - .091, x + .091,
                [(.11, h - .589), (.657, h - .589), (.924, h - .337),
                 (.924, h + .047), (.11, h + .047)], IVORY)
        f.line("托板下口包边", (x, .655, h - .596), (x, .931, h - .336),
               .184, .026, "#B7B6AB")
    for t in (-.224, -.114):
        f.box("红釉砖水平缝", u, .893, h + t, 2.302, .012, .013, "#C08870")
    for j in range(1, 8):
        f.box("红釉砖竖缝", u - 1.152 + .288*j, .903, h - .16, .012, .013, .322, "#733937")
    if sprout:
        _plant(f, u - .591, h - .055, 7)
        _plant(f, u + .218, h - .055, 4)


def _teach2(m):
    m.site("huashan-teach2", "教二北侧沿街窗墙", (-1183.5, 172.42), pad="362332924")
    f = _Frame(m, (-1193.923, 171.707), (-1124.895, 176.436))
    pitch = (f.length - .65) / 17
    # Seven western and five eastern bays. Web and Blender use slightly
    # different entrance locations, so the central four bays remain clear.
    # The last bay would overlap the 744 road verge by about 13 cm.
    for start, count in ((0, 7), (11, 5)):
        for j in range(start, start + count + 1):
            x = .325 + j * pitch
            f.box("窗间白瓷砖壁柱", x, .352, 3.84, .648, .447, 8.04, IVORY)
            f.box("浅色窗侧收口", x, .106, 3.824, .91, .147, 7.989, "#DCDAD1")
            if (j-start) % 2 == 0 or j == start + count:
                f.box("胭红竖肋", x, .632, 3.874, .407, .405, 8.137, VERMILION)
                f.box("竖肋外沿", x, .839, 3.956, .342, .034, 7.82, "#AF5250")
                f.box("竖肋收脚", x, .645, .145, .457, .426, .342, "#733D39")
            for z in (1.06, 3.58, 4.89, 7.393):
                f.box("白瓷砖分格", x, .581, z, .649, .015, .018, "#ADA89F")
        for j in range(start, start + count):
            u = .325 + (j + .5) * pitch
            for level in (0, 1):
                h = 1.204 + 3.83 * level
                f.box("窗楣白瓷砖带", u, .259, h + 2.556, pitch - .567, .443, .512, IVORY)
                f.box("窗楣滴水线", u, .495, h + 2.323, pitch - .631, .061, .056, "#B7B8B0")
                for k in (-1, 1):
                    f.box("推窗竖梃", u + k * .757, .161, h + 1.167,
                          .052, .192, 2.322, ALUMINIUM)
                f.box("窗上亮横档", u, .239, h + 1.665, 3.154, .065, .057, ALUMINIUM)
                # Leave clearance for pre-existing second-storey condensers.
                if level == 1 and j in (0, 3, 4, 6, 12, 15):
                    f.box("外机后墙饰面", u, .123, h - .514, pitch - .534, .173, 1.048, IVORY)
                    continue
                f.box("窗下白瓷砖带", u, .281, h - .514, pitch - .575, .425, 1.033, IVORY)
                for k in (1, 2, 3):
                    f.box("白瓷砖分格", u, .503, h - .235 * k, pitch - .62, .018, .014, "#BCB9AD")
                if j not in (1, 3) or level:
                    _trough(f, u, h, (j, level) in ((0, 0), (2, 0), (12, 1), (14, 1)))
            if j in (1, 3):
                _condenser(f, u + .218, j == 1)
            if j >= 12:
                # The caged openings in the eastern run can be seen at 12:01.
                for k in range(19):
                    f.box("东段窗外竖栅", u - 1.484 + k * .165, .456, 2.371, .021, .021, 2.353, IRON)
                for z in (1.233, 2.13, 3.14, 3.51):
                    f.box("东段窗栅横枋", u, .445, z, 3.198, .049, .043, GUNMETAL)


def _wood(m):
    m.site("huashan-wood", "木材教学实践基地南侧", (-1152.1, 191.99), pad="371878330")
    f = _Frame(m, (-1132.237, 191.586), (-1175.173, 192.461))
    pitch = (f.length - .65) / 10
    # Brick infill and ventilated cells are legible in the western half.
    # Keep the earlier entrance and steps throughout the middle three bays.
    for start, count in ((0, 3), (6, 4)):
        for j in range(start, start + count + 1):
            f.box("花砖墙灰白竖框", .325 + j * pitch, .528, 3.868, .284, .518, 8.113, "#D0CBC1")
        for j in range(start, start + count):
            u = .325 + (j + .5) * pitch
            for base in (0., 3.83):
                f.box("赭红砖裙", u, .52, base + .502, pitch - .26, .369, 1.173, "#905345")
                for row in range(5):
                    for col in range(6):
                        x = u + (col - 2.5 + (row % 2 - .5) * .5) * .602
                        tint = ("#D9B7A1", "#D1A691", "#C79079")[(row + col + j) % 3]
                        f.box("错列浅釉条砖", x, .716, base + .165 + row * .195,
                              .358, .034, .079, tint)
                f.box("花砖窗下压顶", u, .528, base + 1.111, pitch - .247, .492, .097, IVORY)
                f.box("花砖过梁", u, .486, base + 3.634, pitch - .236, .494, .254, "#D8D2C5")
            for z in (1.192, 3.461):
                f.box("通风栅封边", u, .688, z, 3.98, .185, .066, "#AE9683")
            for k in range(24):
                f.box("底层细铁竖格", u + (k - 11.5) * .164, .643, 2.328, .029, .061, 2.274, GUNMETAL)
            if j >= 6:
                for k in range(16):
                    f.box("上层镂空花格竖肋", u + (k - 7.5) * .256, .59, 6.157,
                          .048, .181, 2.407, "#CCB9A3")
                for k in range(11):
                    f.box("上层镂空花格横肋", u, .606, 4.998 + k * .232,
                          3.957, .182, .046, "#E0D5BC")
            else:
                for k in range(17):
                    f.box("东侧浅色竖栅", u + (k - 8) * .209, .616, 6.157,
                          .038, .067, 2.407, "#CFD0C8")
                for z in (5.126, 6.34, 7.281):
                    f.box("东侧浅色横枋", u, .598, z, 3.977, .093, .056, "#C8CBC3")


def _canopy(m):
    # The barrel roof is a segmented circular arc with a drip on each side. The
    # upper shell clears the older service-building porch on both platforms.
    x0 = -1391.48
    y0, y1 = 136.12, 189.05
    ys = [y0 + (y1-y0)*k/15 for k in range(16)]
    intervals = 12

    def arc(k, y, dr=0.):
        a = (k / intervals - .5) * 1.32
        return (x0 + (2.43 + dr) * sin(a), y, .672 + (2.43 + dr) * cos(a))

    # The profile is a clockwise ring in XZ, giving its positive normal +Y.
    def curved(name, ya, yb, inside, outside, paint):
        pts = [arc(i, y, d) for i in range(intervals+1)
               for y, d in ((ya, inside), (ya, outside), (yb, outside), (yb, inside))]
        faces = [(0, 1, 2, 3)]
        for i in range(0, 4*intervals, 4):
            for j in range(4):
                q, r = i+j, i+(j+1)%4
                faces.append((r, q, q+4, r+4))
        faces.append(tuple(range(4*intervals+3, 4*intervals-1, -1)))
        m.mesh(name, pts, faces, paint)

    for i, (ya, yb) in enumerate(zip(ys, ys[1:])):
        curved("浅青弧面雨棚", ya + .012, yb - .012, 0., .038,
               ("#84BEB7", "#80BDB8", "#75B6AE")[i % 3])
    for j, y in enumerate(ys):
        curved("廊棚弧肋", y - .036, y + .036, -.091, .061, "#528780")
        for side in (-1, 1):
            # Leave the service block's west steps and overhang clear.
            if side > 0 and 174.2 < y < 185.3:
                continue
            x = x0 + 1.109 * side
            m.box("廊棚方管柱", (x, y, 1.335), (.113, .122, 2.803), "#598785")
            m.box("廊棚柱脚", (x, y, .092), (.282, .275, .293), GUNMETAL)
            m.box("廊棚柱脚压板", (x, y, .246), (.224, .206, .037), "#93AAA7")
            heel = 2.566 if 174.2 < y < 185.3 else 2.117
            m.beam("廊棚斜撑", (x, y, heel), (x - .524 * side, y, 2.963), .051, .059, "#628985")
            m.beam("廊棚檐托", (x, y, 2.462), (x0 + side * 1.487, y, 2.517), .071, .087, "#6E9390")
            if side < 0 and j in (1, 5, 9, 13):
                p = x0 - 1.235
                m.cylinder("廊棚排水管", (p, y, .114), (p, y, 2.422), .055, "#688C88", sides=9)
                m.beam("廊棚落水斗", (p, y, 2.391), (x0 - 1.498, y, 2.515),
                       .113, .118, "#56807F")
                for z in (.464, 1.927):
                    m.box("落水管抱箍", (p + .023, y, z), (.163, .124, .038), ALUMINIUM)
    for k in (0, 3, 6, 9, 12):
        m.beam("廊棚纵向通檩", arc(k, y0, -.078), arc(k, y1, -.078), .061, .073, "#5E8F89")
    for side in (-1, 1):
        x = x0 + side * 1.494
        for dx, z, w, h in ((0., 2.538, .145, .072), (.066, 2.61, .02, .092)):
            m.box("廊棚檐沟", (x + side * dx, (y0 + y1) / 2, z),
                  (w, y1 - y0 + .082, h), "#53928A")


def _bleachers(m):
    # The north and south end runs face the pool. No guessed event banners.
    x0, y0 = -1424.02, 140.13
    depth, rise = .686, .352
    for i in range(8):
        x = x0 - i * depth
        h = .087 + (i + 1) * rise
        for a, b in ((y0 + 1.55, 163.87), (165.43, 187.46)):
            y = (a+b) / 2
            m.box("西侧水泥看台", (x - depth/2, y, h/2 - .077),
                  (depth, b-a, h + .07), "#C8C7BD")
            m.box("看台白色压沿", (x - depth/2 + .021, y, h - .017),
                  (depth + .025, b-a - .012, .064), "#E2E1D7")
            for j in range(1, 8):
                m.box("看台伸缩缝", (x-depth/2 + .006, a + (b-a)*j/8, h + .017),
                      (.674, .021, .01), "#9C9B97")
        for a, b in ((y0, y0+1.55), (163.87, 165.43), (187.46, 189.02)):
            for j in range(2):
                y = (a+b)/2
                top = h - (1-j) * rise/2
                xj = x - (j+.5)*depth/2
                m.box("看台红砖踏步", (xj, y, top/2 - .062),
                      (depth/2, b-a, top+.121), "#995744")
                m.box("踏步防滑条", (xj + .133, y, top+.005), (.049, b-a-.011, .015), "#743D31")
    x, y1 = x0 - 7.71 * depth, 189.02
    for j in range(22):
        y = y0 + (y1-y0) * j/21
        m.cylinder("看台后栏立杆", (x, y, 2.867), (x, y, 3.91), .028, GUNMETAL, sides=7)
    for z in (3.237, 3.544, 3.912):
        m.cylinder("看台后栏横杆", (x, y0, z), (x, y1, z), .027, GUNMETAL, sides=8)


def _stone_wall(f, start, stop, top):
    """Rough bond on the pool side of the southern retaining wall."""
    # Irregular cut stones. Winding on the front is clockwise in (u,z)
    # because the dressed face looks in the +v direction.
    f.box("泳池南段毛石墙身", (start+stop)/2, .405, (top - .25)/2,
          stop-start, .562, top+.25, "#4B4946")
    palette = ("#7A7971", "#73716D", "#969082", "#696C6B", "#90897C", "#686563")
    for row, (bottom, upper) in enumerate(((.093, .505), (.531, 1.025), (1.046, top-.031))):
        x = start + .057
        i = 0
        while x < stop - .34:
            seed = 73 * i + 11 * row
            w = min(stop-x-.015, .568 + (seed % 17) * .035)
            if 0 < stop - x - w < .34:
                w = stop-x-.015
            lo = bottom + .023 * sin(seed)
            hi = upper + .019 * cos(seed*4.9)
            a = .101 + .037 * cos(seed*2.6)
            b = .104 + .056 * sin(seed*3.3)
            ring = [(x, lo+a), (x+.82*a, hi-b*.23), (x+w-a, hi),
                    (x+w, hi-b), (x+w-b*.38, lo+.041), (x+b, lo)]
            cy = (lo+hi)/2
            t = .719 + .008 * (seed % 6)
            vs = [f.point(u, .671, z) for u, z in ring]
            vs += [f.point(x+w/2+.87*(u-x-w/2), t, cy+.81*(z-cy)) for u, z in ring]
            vs += [f.point(x+w*.44, t+.023, cy+.015)]
            fs = [tuple(reversed(range(6)))]
            for k in range(6):
                q = (k+1) % 6
                fs.extend(((k, q, q+6), (k, q+6, k+6), (k+6, q+6, 12)))
            f.m.mesh("泳池池侧毛石分块", vs, fs, palette[seed % 6])
            x += w+.027
            i += 1


def _rail(f, a, b, n, high):
    step = (b-a)/n
    base, top = (1.482, 3.315) if high else (.296, 1.535)
    v = .405
    if high:
        _stone_wall(f, a-.234, b+.232, base)
    else:
        f.box("东沿灰色矮墙", (a+b)/2, v, (base-.216)*.5,
              b-a+.337, .341, base+.216, "#726E66")
    w = .447 if high else .354
    f.box("栏下面砖墙脚", (a+b)/2, v, base+.13, b-a, .342, .264, "#BA6A52")
    f.box("浅色压顶条", (a+b)/2, v, base+.291, b-a, .381, .063, "#DED5C7")
    for j in range(n+1):
        c = a + step*j
        # Paired raised brick cheeks and a recessed core are visible in the
        # southern starting-end photograph. The east run uses simpler posts.
        if high:
            f.box("南柱凹芯", c, v, (base+top)*.5-.124, .993, .375, top-base-.171, "#A95A49")
            for z in (base+.306, base+.815, base+1.221, base+1.545):
                f.box("南柱凹芯横带", c, v, z, .346, .419, .047, "#DED1BB")
        for off in ((-.296, .296) if high else (0.,)):
            x = c + off
            width = .333 if high else w
            f.box("橙砖栏柱", x, v, (base+top)*.5, width, w, top-base+.132, "#C7765E")
            for t in (.285, .786):
                f.box("栏柱浅色横带", x, v, base + t*(top-base),
                      width + .018, w+.025, .056, "#DFD7C7")
            f.box("栏柱收顶", x, v, top+.087, width+.037, w+.034, .064, "#B66754")
            if not high:
                for dx in (-.093, 0., .093):
                    f.box("栏柱釉砖缝", x+dx, v-w/2-.003, (base+top)/2, .011, .014, top-base, "#924C43")
        if j == n:
            continue
        offset = .455 if high else .173
        between = step - 2*offset
        for z in (base+.371, top-.243, top-.148):
            f.box("泳场铁栏横枋", c+step/2, v, z, between+.029, .051, .043, IRON)
        count = round(between/.146)
        for k in range(count):
            x = c + offset + (k+.5) * between / count
            low = base+.336
            f.box("泳场栏杆竖条", x, v, (low+top)/2-.027,
                  .023, .032, top-low-.054, IRON)
            if high:
                tip = [(x+dx, v+dy, top-.079) for dx,dy in
                       ((-.032,-.027),(.032,-.027),(.032,.027),(-.032,.027))]
                tip.append((x,v,top+.063))
                f.m.mesh("南墙栏杆尖饰", [f.point(*p) for p in tip],
                         [(3,2,1,0),(0,1,4),(1,2,4),(2,3,4),(3,0,4)], IRON)


# These four simple stroke diagrams trace the permanent pool-side warning,
# as seen from inside looking south. There is no event banner or place label.
_WARNING = (
    (((1,2),(15,2)), ((6,2),(6,8)), ((10,2),(10,8)), ((2,4),(4,6.7)),
     ((14,3.8),(12,6.7)), ((15,8),(3.3,8),(3.1,11.5),(1.3,15.4))),
    (((1,3),(7.5,3)), ((4.2,.7),(4.2,8)), ((4,3.5),(1,7)), ((4.6,4),(7.3,6)),
     ((8.2,3),(15,3)), ((11.5,.7),(11.5,8)), ((11.4,3.6),(8.4,6.7)),
     ((11.9,3.5),(15,6.7)), ((3.1,9.3),(13,9.3)), ((1,11.3),(15,11.3)),
     ((8.2,11.4),(8.2,15.4),(6.6,15.1)), ((4.5,12.4),(1.7,15)), ((11.4,12.6),(14.2,15))),
    (((1.4,1.8),(5.4,1.8),(5.4,6),(1.4,6),(1.4,1.8)), ((4,6),(4,13.7)),
     ((4,9.1),(6.3,9.1)), ((1.5,8.1),(1.5,14.4)), ((.5,14.8),(6.3,12.8)),
     ((9,.8),(9,9.5),(8.4,12.2),(6.6,15.3)), ((6.7,3.4),(8.2,6.2)),
     ((6.4,10.5),(8.9,8.2)), ((11.7,.7),(11.7,14),(12.3,15),(14.4,15),(15.2,12.7)),
     ((14.8,3.3),(12.5,6.2)), ((12.1,8.1),(15.1,10.6))),
    (((1,5.8),(6.3,5.8),(5,9.5),(3,12.5),(.8,14.1)), ((8,.5),(8,14.6),(7.4,15.3),(5.3,15.3)),
     ((8.2,4.5),(10,8.4),(12,11.7),(15.3,14.1)), ((14.4,3.6),(10.2,7.6))),
)


def _warning(f, start, step):
    for i, paths in enumerate(_WARNING):
        u = start + (7.5-i)*step
        f.box("南墙警示白边", u, .455, 2.518, .962, .049, 1.028, IVORY)
        f.box("南墙警示底板", u, .486, 2.518, .897, .034, .961, "#BC353B")
        for stroke in paths:
            for p, q in zip(stroke, stroke[1:]):
                def pt(v):
                    return (u + (8-v[0])*.045, .51, 2.518 + (8-v[1])*.051)
                # Beam depth is measured perpendicular to the stroke, in the
                # sign face. A small overlap closes the corners.
                a, b = pt(p), pt(q)
                du, dz = b[0]-a[0], b[2]-a[2]
                dx, dh = .032*dz/hypot(du, dz), -.032*du/hypot(du, dz)
                ring = [(a[0]-dx, a[2]-dh), (a[0]+dx, a[2]+dh),
                        (b[0]+dx, b[2]+dh), (b[0]-dx, b[2]-dh)]
                vs = [f.point(x, y, z) for y in (.521, .501) for x,z in ring]
                f.m.mesh("南墙原有警示笔画", vs, _faces(4), "#F2CE62")


def _pool(m):
    m.site("huashan-pool", "华山双池与东侧围界", (-1370.6, 154.), pad="921932536")
    south = _Frame(m, (-1430.692, 134.484), (-1370.685, 134.229))
    east = _Frame(m, (-1370.685, 134.229), (-1370.429, 196.005))
    # Keep the whole footing on the level deck, inside the transition of
    # the 2 m terrain grid. Only the mounting setback is inferred.
    south = _Frame(m, south.point(0, .82, 0)[:2], south.point(south.length, .82, 0)[:2])
    east = _Frame(m, east.point(0, .61, 0)[:2], east.point(east.length, .61, 0)[:2])
    a, b = .663, south.length - 1.495
    _rail(south, a, b, 16, True)
    _warning(south, a, (b-a)/16)
    _rail(east, 1.674, 35.161, 9, False)
    _rail(east, 56.229, east.length-.354, 2, False)
    _canopy(m)
    _bleachers(m)


def _double_fan(f, x, z):
    # Two stacked fans with individual circular grilles on a common rack.
    for u in (x-.358, x+.358):
        f.box("教一外机承架", u, .677, z-.714, .044, .832, .056, GUNMETAL)
        f.line("教一外机承架", (u, .308, z-1.041), (u, 1.025, z-.713), .043, .049, GUNMETAL)
    f.box("双风扇外机壳", x, .837, z, .844, .437, 1.361, "#D3D2C9")
    f.box("双风扇机外沿", x, .836, z+.672, .88, .47, .039, IVORY)
    for dz in (-.319, .319):
        f.tube("教一外机风扇", (x-.025, 1.048, z+dz), (x-.025, 1.077, z+dz),
               .28, "#596769", 14)
        f.tube("教一外机轮毂", (x-.025, 1.076, z+dz), (x-.025, 1.095, z+dz),
               .059, "#768284", 7)
        for j in (-2, -1, 0, 1, 2):
            f.box("教一外机格栅", x-.025, 1.088, z+dz+.094*j, 2*(.28**2-(.094*j)**2)**.5,
                  .023, .019, "#919C9B")
    f.box("双风扇机侧盖", x+.318, 1.064, z, .071, .023, 1.254, ALUMINIUM)
    f.line("教一外机连管", (x+.398,.929,z-.423), (x+.516,.774,z-.524), .042, .051, "#B7B1A0")
    f.line("教一外机连管", (x+.516,.774,z-.524), (x+.519,.153,z-.584), .046, .05, "#B7B1A0")


def _teach1(m):
    m.site("huashan-teach1", "教一南立面", (-814.58, 178.98), pad="614119192")
    f = _Frame(m, (-774.216, 177.842), (-854.958, 180.124))
    pitch = (f.length - .65) / 19
    stone = ("#D8BEB0", "#DABFAF", "#D4B7AA", "#D9BBAE", "#CEB3A7")
    for j in range(20):
        u = .325 + j*pitch
        bottom = 3.538 if j in (9, 10) else .146
        f.box("洗石米窗侧收口", u, .11, (18.835+bottom)*.5, .926, .157, 18.835-bottom, "#D8C4B7")
        for level in range(5):
            z = 2.313 + 3.83 * level
            if level == 0 and j in (9, 10):
                continue
            f.box("教一窗间浅色立柱", u, .349, z, .421, .437, 2.357, "#D4D2CB")
            f.box("教一窗间立柱侧面", u-.215, .405, z, .033, .325, 2.34, "#BCBCA9")
        if j == 19:
            break
        x = u + pitch/2
        for level in range(5):
            if level == 0 and j in (8,9,10):
                continue
            z = 2.313 + level * 3.83
            for q in (-1, 1):
                f.box("教一细窗梃", x+q*.788, .183, z, .047, .171, 2.309, ALUMINIUM)
            f.box("教一上亮横枋", x, .25, z+.561, 3.268, .072, .049, "#DDE1DA")
            f.box("水刷石窗下披水", x, .516, z-1.158, 3.681, .171, .104, "#C8BDB0")
    for level in range(5):
        z = 2.313 + level*3.83
        spans = [(0, 8), (11,19)] if level == 0 else [(0,19)]
        for start, end in spans:
            mid = .325 + pitch * (start+end)/2
            height = 1.54 if level else 1.468
            f.box("教一浅粉水刷石层带", mid, .333, z-1.9, pitch*(end-start)+.35, .439, height, stone[level])
            f.box("教一层带下口", mid, .425, z-2.641,
                  pitch*(end-start)+.357, .337, .065, "#B1A296")
            for j in range(start+1, end):
                f.box("水刷石分缝", .325 + pitch*j, .556, z-1.9, .016, .013, height-.072, "#B59F92")
    # Return the wall finish beneath the two narrow entrance-side windows.
    center = f.length/2
    for side in (-1, 1):
        u = center + pitch*side
        f.box("教一门侧浅粉水刷石", u + side*.51, .326, .43, 2.674, .417, 1.382, stone[0])
        f.box("教一门侧窗台", u + side*.51, .499, 1.158, 2.636, .17, .098, "#BDB4A9")
        for dx in (-.766, .766):
            f.box("教一细窗梃", u+dx, .185, 2.348, .046, .159, 2.282, ALUMINIUM)
    f.box("教一门上亮下枋", center, .299, 2.792, 3.418, .106, .069, "#765443")
    for q in (-1, 0, 1):
        f.box("教一门上亮分格", center+q*1.045, .29, 3.08, .041, .104, .541, "#755749")
    f.box("水刷石檐带", f.length*.5, .414, 19.172, f.length-.12, .537, .797, "#C7BAAE")
    f.box("教一檐口灰边", f.length*.5, .54, 19.573, f.length-.104, .352, .094, "#969288")
    for j, level in ((3,2),(5,3),(7,2),(8,3),(11,2),(13,3),(14,2),(16,4)):
        _double_fan(f, .325 + pitch*j, .398 + level*3.83)


def build(m):
    _teach1(m)
    _teach2(m)
    _wood(m)
    _pool(m)
