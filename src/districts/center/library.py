# SPDX-License-Identifier: MIT
"""R78, 图书馆两处局部替换。原网格切分范围和证据见 library.json、library.md。"""
from math import atan2, ceil, cos, hypot, radians, sin

# The existing R60 entrance coordinate frame. Both building pads are at +10.30 m.
ANGLE = radians(11.73)
C, S = cos(ANGLE), sin(ANGLE)
BRICK, DARK_BRICK = "#BA6A53", "#A85845"
STONE, GRAY = "#D6CFC2", "#9D978C"
WHITE, METAL = "#F0EEE5", "#C7CBC5"
DARK, REVEAL = "#34444A", "#645148"
GLASS, SHADE = "#498B90", "#386E71"
LEVEL = 4.702


def point(x, y, z):
    return -496+(x-9.92)*C-y*S, 19+(x-9.92)*S+y*C, z


def box(m, label, x, y, z, w, d, h, material, turn=0):
    m.box(label, point(x, y, z), (w, d, h), material, yaw=ANGLE+turn)


def span(m, label, p, q, w, d, material):
    m.beam(label, point(*p), point(*q), w, d, material)


def block(m, label, x0, x1, y0, y1, z0, z1, material):
    box(m, label, (x0+x1)/2, (y0+y1)/2, (z0+z1)/2, x1-x0, y1-y0, z1-z0, material)


def railing(m, a, b, height, spacing=1.52):
    x0, y0, z0 = a
    x1, y1, z1 = b
    n = max(1, round(hypot(x1-x0, y1-y0)/spacing))
    for j in range(n+1):
        t = j/n
        x, y, z = x0+(x1-x0)*t, y0+(y1-y0)*t, z0+(z1-z0)*t
        box(m, "金属栏立挺", x, y, z+height*.5, .047, .048, height+.022, METAL)
        box(m, "栏脚", x, y, z+.027, .118, .114, .064, GRAY)
    for t in (.2, .415, .622, .823, 1.):
        r = .031 if t == 1 else .016
        m.cylinder("横栏与扶手", point(x0, y0, z0+height*t), point(x1, y1, z1+height*t),
                   r, METAL, sides=8)


def awning(m, cx, y, z, width, height, opened):
    # The sloping outer frame and glass move together about a fixed head transom.
    tilt = -.294 if opened else -.011
    y0, y1 = y, y+tilt
    z0, z1 = z+height/2, z-height/2+(tilt*tilt)/(2*height)
    span(m, "外推玻璃扇", (cx, y0+.014, z0), (cx, y1+.014, z1), width-.042, .016,
         "#26484B" if opened else "#45767A")
    span(m, "外推夹胶玻璃", (cx, y0-.014, z0), (cx, y1-.014, z1), width-.038, .012, GLASS)
    if opened:
        box(m, "气窗金属执手", cx, y1+.058, z1+.051, .191, .035, .031, METAL)
        box(m, "气窗执手底盘", cx, y1+.038, z1+.018, .088, .051, .063, DARK)
    for k in (-1, 1):
        x = cx+k*width*.5
        box(m, "气窗固定铝框", x, y+.123, z, .058, .16, height+.067, METAL)
        box(m, "窗扇上角铰链", x-k*.048, y-.031, z0-.013, .097, .036, .061, DARK)
        span(m, "外推扇边框", (x, y0, z0), (x, y1, z1), .041, .061, METAL)
        if opened:
            span(m, "外推扇侧撑", (x, y+.03, z1+.192), (x, y1+.042, z1+.108), .018, .02, DARK)
    box(m, "气窗闭合横档", cx, y+.125, z-height*.5, width+.054, .142, .048, METAL)
    for yy, zz in ((y0, z0), (y1, z1)):
        box(m, "外推扇边框", cx, yy, zz, width+.033, .065, .046, METAL)
        for k in (-1, 1):
            x = cx+(.5*width-.046)*k
            rod(m, "窗角铆钉", (x, yy-.038, zz), (x, yy-.027, zz), .007, DARK, 8)


def ribbon(m, x, z, width, i, j):
    """Recessed horizontal window with a broad green centre and paired end lights."""
    h = 2.012
    box(m, "开扇暗线内衬", x, 4.457, z, width+.014, .092, h+.016, DARK)
    for side in (-1, 1):
        box(m, "铝窗侧板", x+side*(width*.5-.037), 4.271, z, .082, .465, h+.041, REVEAL)
        box(m, "窗洞返边", x, 4.217, z+side*h*.5, width, .592, .126, REVEAL)
    stile = width*.168
    centre = width-2*stile
    tint = ("#38737B", "#438484", "#408083", "#398281")
    for k in (-1, 1):
        mx = x+k*centre*.25
        box(m, "中段青玻窗", mx, 4.064, z, centre*.5-.013, .037, h-.055, tint[(i+j+k)%4])
        box(m, "中段夹胶玻璃", mx, 3.986, z, centre*.5-.012, .018, h-.057, GLASS)
        for side in (-1, 1):
            box(m, "固定玻璃胶条", mx+side*(centre*.25-.023), 3.972, z,
                .032, .037, h-.078, DARK)
            box(m, "固定玻璃胶条", mx, 3.972, z+side*(h*.5-.052),
                centre*.5-.016, .037, .026, DARK)
        if (i*5+j*3+k)%7 in (1, 5):
            length = .237+.196*((i+j)%3)
            box(m, "半落青灰卷帘", mx, 4.027, z+h*.5-length*.5,
                centre*.5-.091, .022, length, "#7D9894")
            box(m, "铝卷帘下沿", mx, 4.013, z+h*.5-length,
                centre*.5-.089, .042, .026, METAL)
        box(m, "竖向铝窗框", x+k*(width*.5-.029), 3.768, z, .066, .113, h+.109, WHITE)
        box(m, "窗侧深返边", x+k*(width*.5-.013), 3.902, z, .068, .485, h, REVEAL)
        box(m, "侧窗主框", x+k*(centre*.5+.003), 3.915, z, .076, .179, h, METAL)
        cx = x+k*(centre+stile)*.5
        for r in range(3):
            zc = z+(r-1)*h/3
            awning(m, cx, 3.858, zc, stile-.092, h/3-.059,
                   (r == 0 and (i+j+k)%4 != 0) or (r == 1 and (i*3+j+k)%5 == 0))
    box(m, "白铝窗框中梃", x, 3.965, z, .045, .089, h, METAL)
    for k in (-1, 1):
        box(m, "白铝横框", x, 3.868, z+h*k/2, width+.072, .328, .091, METAL)
    box(m, "窗台滴水", x, 3.783, z-h*.5-.061, width+.172, .649, .112, STONE)
    box(m, "滴水暗槽", x, 3.489, z-h*.5-.126, width+.096, .034, .021, REVEAL)


def west_wing(m):
    """The side elevation visible to the left of the existing south stair."""
    m.site("center-lib-west", "总馆南入口 · 西翼窗廊", point(-34.3, 3.686, 0)[:2], pad="614119184")
    left, right = -51.483, -17.128
    pitch = (right-left)/5
    # Match the original plinth and keep the original low-level glazing.
    block(m, "台下原窗后墙", left, right, 3.687, 3.965, -2.80, 4.505, BRICK)
    porch(m, left, right, pitch)
    bottom = 7.686
    for i in range(3):
        z = 9.255 + 3.189*i
        block(m, "西翼水平砖带", left, right, 3.684, 4.181, bottom, z-.999, BRICK)
        terracotta(m, left, right, 3.684, max(bottom, 7.848), z-.999)
        bottom = z+.999
        width = pitch-1.116
        for j in range(6):
            x = left+j*pitch
            x0 = max(x-.561, left)
            x1 = min(x+.561, right)
            block(m, "窗间陶砖", x0, x1, 3.682, 4.184, z-1.002, z+1.002, BRICK)
            terracotta(m, x0, x1, 3.682, z-.998, z+.998)
            if j < 5:
                ribbon(m, x+pitch*.5, z, width, i, j)
    block(m, "西翼屋顶砖带", left, right, 3.687, 4.179, bottom, 17.669, BRICK)
    terracotta(m, left, right, 3.687, bottom, 17.38)
    railing(m, (left+.19, 3.827, 18.381), (right-.32, 3.827, 18.381), .95, spacing=1.77)
    terrace(m)


def terrace(m):
    # The landscaped platform is an extension of the south landing. Its cut-out is
    # centred on tree 1080 of the old "全域 · 乔木 2" point cloud.
    slots = [(-51.42, -45.66, -5.48, 3.85), (-45.66, -40.60, -5.48, -3.17),
             (-45.66, -40.60, 1.87, 3.85), (-40.60, -17.12, -5.48, 3.85),
             (-27.55, -17.12, -13.85, -5.48), (-27.55, -16.899, -17.136, -13.85)]
    for a, b, c, d in slots:
        block(m, "树池周边台板", a, b, c, d, LEVEL-.395, LEVEL-.071, BRICK)
        paved(m, a, b, c, d, LEVEL)
    # A shallow sill over the existing flanking wall abuts the stone landing.
    block(m, "南入口平台收口", -16.90, -13.917, -17.118, -15.572, 4.659, LEVEL, STONE)
    block(m, "西翼平台右收口", -17.17, -17.024, -13.929, 3.86, 4.294, LEVEL-.001, STONE)
    for a, b, c, d in ((-51.408, -27.58, -5.49, -5.23), (-27.64, -27.37, -17.124, -5.385), (-27.55, -16.961, -17.182, -16.94)):
        block(m, "外廊水磨石封檐", a, b, c, d, 4.314, 4.636, GRAY)
        block(m, "外廊下沿暗线", a, b, c, d, 4.279, 4.313, REVEAL)
    # Structural support beneath the terrace, set clear of the original stair.
    for x in (-50.904, -45.992, -40.319, -34.677, -28.75, -22.51, -17.785):
        box(m, "平台下方柱", x, -3.667, 1.893, .461, .528, 4.86, DARK_BRICK)
        box(m, "台下柱脚", x, -3.667, .133, .567, .643, .896, GRAY)
    for x in (-50.904, -45.992, -40.319, -34.677, -28.75, -22.51):
        box(m, "平台下纵梁", x, .045, 4.134, .457, 7.372, .397, DARK_BRICK)
    box(m, "平台前沿梁", -34.301, -3.665, 4.152, 34.14, .574, .34, DARK_BRICK)
    for x in (-26.90, -18.224):
        box(m, "入口侧平台挑梁", x, -9.885, 4.176, .493, 13.246, .472, BRICK)
        box(m, "入口侧平台柱", x, -14.629, 1.928, .490, .539, 4.607, DARK_BRICK)
    # The original lower service door must remain clear. Keep the same tree opening
    # below the terrace. These strips meet the existing R74.4 paved court at its edge.
    for a, b, c, d in ((-40.45, -17.60, -4.401, 3.211), (-51.136, -45.88, -4.401, 3.206)):
        paved(m, a, b, c, d, -.132, .735, 1.367)
        block(m, "台下铺地基础", a, b, c, d, -.529, -.197, GRAY)
    block(m, "平台下排水沟", -51.156, -17.69, -4.619, -4.397, -.213, -.159, DARK)
    for i in range(135):
        box(m, "排水格栅", -51.072+.247*i, -4.499, -.149, .088, .203, .034, GRAY)
    # Preserve the tree trunk and roots. Protect the four exposed sides of its opening.
    for k in (-1, 1):
        x, y = -43.13+k*2.583, -.65+k*2.573
        box(m, "树池侧壁", x, -.65, LEVEL+.206, .213, 5.31, .529, DARK_BRICK)
        box(m, "树池侧壁", -43.13, y, LEVEL+.206, 4.952, .209, .529, DARK_BRICK)
        railing(m, (x, -3.206, LEVEL+.471), (x, 1.906, LEVEL+.471), .581)
        railing(m, (-45.604, y, LEVEL+.471), (-40.656, y, LEVEL+.471), .581)
    for a, b in (((-51.34, 3.539), (-51.34, -5.405)),
                 ((-51.272, -5.405), (-27.547, -5.405)),
                 ((-27.482, -5.466), (-27.482, -17.050)),
                 ((-27.416, -17.050), (-15.258, -17.050))):
        railing(m, (*a, LEVEL), (*b, LEVEL), .987)
    for j in range(6):
        x = -49.145 + 3.44*j
        planter(m, x, -4.906, LEVEL, j)

def rod(m, name, p, q, r, material, sides=10):
    m.cylinder(name, point(*p), point(*q), r, material, sides=sides)


def downlight(m, x, y, z, radius=.111):
    rod(m, "嵌装灯筒", (x, y, z-.036), (x, y, z+.058), radius, DARK, 18)
    rod(m, "灯芯", (x, y, z-.04), (x, y, z-.028), radius*.819, "#FFE5BF", 18)


def paved(m, x0, x1, y0, y1, z, step=.823, size=1.177, gap=.009):
    """A continuous bedding with independent stone treads and open mortar joints."""
    block(m, "铺装灰浆接缝", x0, x1, y0, y1, z-.076, z-.011, "#797064")
    nx, ny = max(1, round((x1-x0)/size)), max(1, round((y1-y0)/step))
    dx, dy = (x1-x0)/nx, (y1-y0)/ny
    for i in range(nx):
        for j in range(ny):
            tone = (7*i+13*j+i*j)%9
            box(m, "平台石分幅铺地", x0+dx*(i+.5), y0+dy*(j+.5), z-.023,
                dx-gap, dy-gap, .046, (STONE, "#C9C0B3", "#D1CABC")[min(2, tone//3)])


def terracotta(m, x0, x1, y, z0, z1, stride=.283, course=.112):
    """Raked joints, staggered half-bond. The joint channel is 4–7 mm deep."""
    colors = ("#BA6751", "#B7624A", "#B86550", "#B1604A", "#BC6A53")
    count = max(1, round((z1-z0)/course))
    dh = (z1-z0)/count
    for j in range(count):
        z = z0+(j+.5)*dh
        x = x0-(j%2)*stride*.5
        i = 0
        while x < x1:
            a, b = max(x, x0), min(x+stride, x1)
            if b-a > .018:
                k = (i*17+j*13+i*j*3)%len(colors)
                depth = .008+k*.00077
                box(m, "陶砖错缝", (a+b)/2, y-depth*.5+.003, z, b-a-.006, depth, dh-.006,
                    colors[k])
            x += stride
            i += 1


def branch(m, x, y, z, height, phase, width=.124):
    """Lanceolate leaves folded at the midrib. Leaves grow off a common stem."""
    x1, y1 = x+width*.42*cos(phase), y+width*.42*sin(phase)
    span(m, "花槽细枝", (x, y, z), (x1, y1, z+height), .009, .008, "#66673B")
    for i in range(12):
        t = .195+.068*i
        theta = 2.399964*i+phase
        dx, dy = cos(theta), sin(theta)
        length = width*(1.3-.48*t+.23*cos(i*phase))
        rise = height*(.27-.17*cos(phase+i))
        xx, yy, zz = x+(x1-x)*t, y+(y1-y)*t, z+t*height
        def leaf(s, w, h):
            return point(xx+length*(dx*s-dy*w), yy+length*(dy*s+dx*w), zz+h*rise)
        verts = [leaf(0, 0, 0), leaf(.43, -.221, .576), leaf(.558, 0, .797),
                 leaf(.48, .211, .532), leaf(1, 0, .737)]
        faces = [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)]
        tone = ("#637F41", "#486E37", "#839849", "#799341", "#615830")
        m.mesh("槽植叶片", verts, faces, tone[(i+int(phase*9))%len(tone)])


def planter(m, x, y, z, n):
    # Raised clay trough, open top and separate, recessed soil bed.
    box(m, "花槽底座", x, y, z+.057, 3.311, .711, .134, DARK_BRICK)
    for k in (-1, 1):
        box(m, "花槽沿壁", x, y+.343*k, z+.247, 3.371, .085, .352, DARK_BRICK)
        box(m, "花槽沿壁", x+1.635*k, y, z+.247, .085, .615, .352, DARK_BRICK)
        box(m, "陶板压边", x, y+.345*k, z+.418, 3.388, .114, .039, BRICK)
        box(m, "陶板压边", x+1.635*k, y, z+.418, .109, .574, .039, BRICK)
    box(m, "花槽土面", x, y, z+.293, 3.20, .618, .153, "#524134")
    for j in range(21):
        for k in range(3):
            phase = 2.39996*(3*j+k)+n*.727
            px = x+(j-10)*.148+.03*cos(phase)
            py = y+(k-1)*.212+.047*sin(phase)
            branch(m, px, py, z+.346, .307+.084*cos(phase)+.021*k, phase, .143)


def bookcase(m, x, y, z, index):
    wood, oak = "#755642", "#A18262"
    for s in (-1, 1):
        box(m, "靠窗柜木饰侧封", x+s*1.013, y, z+1.073, .057, .375, 2.142, oak)
    box(m, "靠窗柜木背", x, y+.166, z+1.055, 2.01, .029, 2.108, wood)
    palette = ("#7D4535", "#B0A88A", "#9B7148", "#355953", "#777E78", "#D8BC89", "#3E6672")
    for i in range(6):
        zz = z+.106+i*.397
        box(m, "窗内书架木饰板", x, y, zz, 2.036, .394, .038, oak)
        if i == 5:
            break
        xi = -.932
        j = 0
        while xi < .939:
            phase = i*43+j*17+index*203
            wid = .058+.021*cos(phase)
            ht = .277+.043*sin(phase*3)
            cy = y-.037+.021*sin(phase)
            if j == 7 and (i+index)%3 == 2:
                xi += .29
            if xi+wid > .971:
                break
            col = palette[(i*11+j*13+index*23+int(phase*.177))%len(palette)]
            if j%4 == 1:
                box(m, "书脊烫印细线", x+xi+wid/2, cy-.127, zz+ht-.061, wid*.68, .004, .01,
                    "#BF9E56")
            box(m, "架上册列", x+xi+wid/2, cy, zz+.019+ht/2, wid-.003, .253, ht, col)
            if j%4:
                box(m, "书脊白签", x+xi+wid/2, cy-.127, zz+.092, wid-.004, .004, .053, "#DCCFB3")
            xi += wid
            j += 1


def reading_glimpse(m, x, z, j):
    """Only the visible depth behind a window. No new room or library name inferred."""
    x += (j%3-1)*.212
    bookcase(m, x-.986, 8.788, z, j)
    box(m, "临窗桌木饰面", x+.75, 6.998, z+.759, 2.414, .805, .061, "#BD936A")
    box(m, "桌前铝横梁", x+.75, 6.998, z+.694, 2.281, .118, .093, METAL)
    for k in (-1, 1):
        for s in (-1, 1):
            box(m, "桌脚钢方管", x+.75+1.121*k, 6.998+.323*s, z+.369, .058, .056, .744, METAL)
        cx = x+.75+.643*k
        box(m, "阅览椅座面", cx, 7.583, z+.464, .484, .436, .065, DARK)
        box(m, "阅览椅背垫", cx, 7.779, z+.802, .467, .064, .28, REVEAL)
        for s in (-1, 1):
            box(m, "阅览椅钢脚", cx+.205*s, 7.406, z+.22, .028, .031, .452, METAL)
            span(m, "阅览椅钢脚", (cx+.209*s, 7.734, z), (cx+.209*s, 7.795, z+.873), .03, .031, METAL)
    for i in range(2+j%3):
        box(m, "窗台书芯", x+1.348, 6.949, z+.804+i*.029, .186, .262, .016, "#D4C8B3", .213*i-.277)
        box(m, "窗台桌面书册", x+1.348, 6.951, z+.804+i*.029, .192, .259, .027,
            ("#856249", "#BDAC7E", "#386673")[i%3], .213*i-.277)
    rod(m, "桌边水杯", (x+.543, 6.863, z+.785), (x+.543, 6.863, z+.987), .041, SHADE, 12)
    rod(m, "水杯顶盖", (x+.543, 6.863, z+.985), (x+.543, 6.863, z+1.008), .042, METAL, 12)
    box(m, "窗内格栅灯外壳", x, 7.365, z+2.771, 1.481, .268, .099, METAL)
    box(m, "窗内灯芯", x, 7.365, z+2.718, 1.366, .205, .017, "#FFEFDB")


def porch(m, left, right, pitch):
    # The wing stands one floor above the service entrance below the old R60 stair.
    block(m, "底廊钢筋混凝土板", left, right, 3.836, 10., LEVEL-.34, LEVEL-.056, STONE)
    paved(m, left, right, 3.85, 5.972, LEVEL)
    block(m, "窗内地坪", left, right, 5.963, 9.46, LEVEL-.08, LEVEL, GRAY)
    for x in (left+.13, right-.13):
        box(m, "底廊端墙", x, 6.508, 6.145, .262, 5.623, 3.097, BRICK)
    block(m, "窗后石勒脚", left, right, 9.206, 9.277, LEVEL-.03, LEVEL+.154, REVEAL)
    block(m, "室内后隔墙", left, right, 9.25, 9.53, LEVEL-.062, 7.718, "#A59D89")
    terracotta(m, left, right, 5.925, LEVEL+.18, 5.512)
    block(m, "内廊墙裙", left, right, 5.925, 6.204, 4.542, 5.523, DARK_BRICK)
    block(m, "内廊上槛", left, right, 5.925, 6.204, 7.271, 7.717, BRICK)
    block(m, "柱廊白顶", left, right, 3.587, 9.517, 7.584, 7.798, STONE)
    terracotta(m, left, right, 3.471, 7.443, 7.745)
    block(m, "柱廊楼板阴影缝", left, right, 5.777, 5.948, 7.521, 7.592, REVEAL)
    block(m, "柱廊边梁", left, right, 3.471, 4.042, 7.441, 7.752, BRICK)
    block(m, "檐下铝槽", left, right, 3.423, 3.668, 7.73, 7.847, METAL)
    block(m, "檐下滴水暗线", left, right, 3.481, 3.498, 7.707, 7.737, DARK)
    block(m, "底廊石勒脚", left, right, 5.875, 5.97, LEVEL, LEVEL+.179, "#716C62")
    for j in range(6):
        x = left+pitch*j
        a, b = max(x-.923, left), min(x+.923, right)
        terracotta(m, a, b, 5.925, 5.522, 7.279)
        block(m, "底廊窗间墙", a, b, 5.925, 6.204, 5.519, 7.284, DARK_BRICK)
        cx = max(left+.267, min(x, right-.267))
        box(m, "底廊柱首接缝", cx, 3.779, 7.408, .544, .671, .039, REVEAL)
        box(m, "底廊陶砖柱", cx, 3.779, 6.131, .525, .656, 3.087, DARK_BRICK)
        box(m, "底廊柱踢脚", cx, 3.761, LEVEL+.027, .618, .751, .062, REVEAL)
        box(m, "底廊柱脚", cx, 3.761, 4.856, .586, .717, .342, GRAY)
        box(m, "柱脚石收边", cx, 3.761, 5.047, .585, .716, .064, "#B2A596")
        terracotta(m, cx-.262, cx+.262, 3.451, 5.08, 7.43, .264)
        box(m, "廊柱顶纵梁", cx, 4.901, 7.478, .406, 2.523, .227, WHITE)
        if j == 5:
            continue
        cx = left+(j+.5)*pitch
        w = pitch-1.846
        box(m, "底廊石窗台", cx, 6.031, 5.525, w+.227, .669, .093, STONE)
        for k in range(7):
            box(m, "底廊铝窗框", cx+(k-3)*w/6, 6.018, 6.397, .058, .137, 1.761, METAL)
        for z in (5.584, 6.851, 7.255):
            box(m, "底廊铝窗框", cx, 6.009, z, w+.03, .128, .059, METAL)
        for k in range(6):
            xx = cx+(k-2.5)*w/6
            box(m, "底廊夹胶玻璃", xx, 6.054, 6.224, w/6-.03, .017, 1.273, "#55888B")
            box(m, "上亮玻窗", xx, 6.049, 7.043, w/6-.03, .019, .381, SHADE)
        for k in range(1, 5):
            box(m, "廊顶拼缝", x+pitch*.2*k, 4.946, 7.583, .013, 2.217, .009, REVEAL)
        for k in (-1, 1):
            downlight(m, cx+pitch*.21*k, 4.92, 7.585, .11)
        reading_glimpse(m, cx, LEVEL, j)


# The old shell has six straight chords on the ascending elevation. Keep their
# end points and interpolate only the visible new parts between those joints.
ARC = ((-34.6056, -66.5804), (-28.5902, -65.9175), (-24.4771, -64.5440),
       (-18.9742, -62.1681), (-14.3974, -59.2159), (-10.2534, -54.3191),
       (-6.7165, -47.7132))
CL = (-34.18247, -36.85088)
HALL_FLOOR = .505
STAIR_X = -46.143
STAIR_Y = -73.256
STAIR_Z = -2.786


def arc(t, offset=0., z=0.):
    """Catmull–Rom interpolation. Offsets use the common centre of the seating fan."""
    i = min(5, max(0, int(t)))
    a, b = ARC[i], ARC[i+1]
    p = ARC[i-1] if i else (a[0]-6.04, a[1]+.354)
    q = ARC[i+2] if i < 5 else (b[0]+2.418, b[1]+6.97)
    f = t-i
    x, y = [(.5*f*((f-1)**2*(b[k]-p[k])+f*(f-1)*(q[k]-a[k]))+
             a[k]+f*f*(3-2*f)*(b[k]-a[k])) for k in (0, 1)]
    d = hypot(x-CL[0], y-CL[1])
    return x+offset*(x-CL[0])/d, y+offset*(y-CL[1])/d, z


def sweep(m, label, a, b, inner, outer, low, high, material, segments=None):
    """Closed annular prism. Shared rings without internal radial partition faces."""
    segments = segments or max(1, ceil((b-a)*12))
    v, faces = [], [(0, 1, 2, 3)]
    for j in range(segments+1):
        t = a+(b-a)*j/segments
        v.extend(point(*arc(t, r, z)) for r, z in ((inner, low), (outer, low),
                                                 (outer, high), (inner, high)))
        if j:
            base = 4*j-4
            for k in range(4):
                n = (k+1)%4
                faces.append((base+k, base+4+k, base+4+n, base+n))
    faces.append(tuple(reversed(range(4*segments, 4*segments+4))))
    m.mesh(label, v, faces, material)


def arcbox(m, label, t, d, z, w, h, depth, material):
    x, y, z = arc(t, d, z)
    x0, y0, _ = arc(t-.001)
    x1, y1, _ = arc(t+.001)
    box(m, label, x, y, z, w, depth, h, material, atan2(y1-y0, x1-x0))


def arc_rails(m, a, b, offset, z, h):
    for level in (.16, .327, .498, .671, .811, 1.):
        r = .028 if level == 1. else .013
        sweep(m, "弧廊栏杆扶手", a, b, offset-r, offset+r, z+h*level-r,
              z+h*level+r, METAL, max(3, ceil((b-a)*14)))
    for j in range(5):
        t = a+(b-a)*j/4
        arcbox(m, "弧廊栏杆金属立柱", t, offset, z+h*.5, .052, h+.017, .052, METAL)
        arcbox(m, "栏杆法兰", t, offset, z+.021, .131, .055, .126, GRAY)


def arc_window(m, i, z):
    a, b = i+.092, i+.908
    top = z+3.256
    # Recessed mullions and a darker inner curve shield the auditorium itself.
    sweep(m, "信息馆曲窗顶梁", a, b, -.478, -.084, top, z+4.206, BRICK)
    sweep(m, "信息馆曲窗下墙", a, b, -.478, -.084, z-.032, z+.871, BRICK)
    sweep(m, "信息馆曲窗窗台", a-.023, b+.023, -.514, .105, z+.812, z+.929, STONE)
    sweep(m, "外窗沿滴水暗线", a-.019, b+.019, .055, .088, z+.798, z+.82, REVEAL)
    for zz in (z+.934, z+2.732, top-.017):
        sweep(m, "弧形横向铝窗框", a, b, -.376, -.193, zz-.032, zz+.032, METAL)
    for j in range(5):
        t = a+(b-a)*j/4
        arcbox(m, "弧形分格铝窗框", t, -.266, z+2.073, .074, 2.362, .152, METAL)
        if j == 4:
            continue
        t1 = a+(b-a)*(j+1)/4
        tint = ("#497779", "#35686E", "#355963", "#42777B")[(2*i+3*j)%4]
        sweep(m, "报告厅外廊玻窗", t+.003, t1-.003, -.358, -.337, z+.94, z+2.725, tint, 3)
        sweep(m, "报告厅外廊亮窗玻璃", t+.003, t1-.003, -.327, -.307, z+2.742, top, SHADE, 3)
        sweep(m, "报告厅外廊夹胶玻璃", t+.003, t1-.003, -.293, -.277, z+.94, z+2.725, GLASS, 3)
        if (j+i)%5 == 0:
            sweep(m, "内遮阳卷帘", t+.011, t1-.011, -.332, -.316,
                  z+2.238-.18*(i%3), z+2.725, "#9FAFAB", 3)
    for t in (i, i+1):
        if t != i and i != 5:
            continue
        sweep(m, "报告厅中层窗间墙", max(0, t-.093), min(6, t+.093),
              -.478, -.084, z-.026, z+4.215, DARK_BRICK)


def arc_gallery(m):
    # The hall is opaque. The two circulation arcs sit outside its acoustic wall.
    sweep(m, "弧面下部挡墙", 0, 6, -.692, -.045, -2.8, .457, REVEAL)
    sweep(m, "报告厅弧墙", 0, 6, -4.684, -4.248, .444, 13.366, DARK_BRICK)
    for z in (HALL_FLOOR, 4.758, 9.072):
        sweep(m, "信息馆曲廊楼层板", 0, 6, -4.397, .074, z-.255, z-.042, STONE)
        sweep(m, "信息馆曲廊石铺地", 0, 6, -4.361, .072, z-.048, z, "#B5AC9E")
        sweep(m, "弧廊檐角收口", 0, 6, -4.258, -4.174, z+3.774, z+3.86, REVEAL)
        sweep(m, "弧廊墙根石勒脚", 0, 6, -4.258, -4.171, z-.006, z+.195, REVEAL)
        sweep(m, "曲廊挑檐板", 0, 6, -4.341, .132, z+3.86, z+4.08, WHITE)
        sweep(m, "曲廊檐底压条", 0, 6, -.383, -.106, z+3.804, z+3.899, "#97765F")
        sweep(m, "曲廊挑檐滴水槽", 0, 6, .016, .062, z+3.831, z+3.869, DARK)
        sweep(m, "曲廊外沿压条", 0, 6, -.141, .191, z+4.049, z+4.172, GRAY)
        for j in range(6):
            for k in range(5):
                t = j+k/5
                span(m, "地砖接缝", arc(t, -4.17, z-.003), arc(t, .04, z-.003), .014, .012, REVEAL)
                span(m, "曲廊檐底接缝", arc(t, -4.16, z+3.857), arc(t, .032, z+3.857),
                     .018, .009, GRAY)
            for t in (j+.286, j+.714):
                downlight(m, *arc(t, -2.268, z+3.859), .124)
        if z == 4.758:
            for i in range(6):
                arc_window(m, i, z)
            continue
        sweep(m, "弧廊内侧踢脚收边", 0, 6, -4.263, -4.205, z+.214, z+.238, GRAY)
        # A continuous low upstand with a walkable route behind it.
        sweep(m, "曲廊半高墙", 0, 6, -.394, -.045, z-.004, z+.465, BRICK)
        sweep(m, "曲廊半高墙石压顶", 0, 6, -.459, .011, z+.462, z+.548, STONE)
        for i in range(6):
            a, b = i+.047, i+.953
            arc_rails(m, a, b, -.25, z+.539, .664)
        for k in range(10):
            zc = z+.56+.307*k
            sweep(m, "弧墙横向接缝", 0, 6, -4.257, -4.236, zc, zc+.016, "#883D32")
        for k in range(19):
            t = k/3
            arcbox(m, "弧墙竖收边", t, -4.233, z+2.04, .059, 3.586, .051, "#893F32")
    for i in range(7):
        t = max(.046, min(i, 5.952))
        arcbox(m, "弧廊陶砖柱", t, -.628, 6.804, .529, 12.811, .69, DARK_BRICK)
        for z in (HALL_FLOOR, 4.758, 9.072):
            arcbox(m, "弧廊石柱帽", t, -.625, z+3.606, .629, .51, .796, BRICK)
            arcbox(m, "弧廊柱脚石勒脚", t, -.626, z+.185, .634, .392, .787, GRAY)
            span(m, "弧廊径向檐梁", arc(t, -4.358, z+3.724), arc(t, -.425, z+3.724),
                 .376, .355, "#D9C9B7")
        for k in range(3):
            z = HALL_FLOOR+k*4.31
            arcbox(m, "沿弧窄柱", t, -.183, z+2.044, .38, 4.206, .398, BRICK)
            for j in range(22):
                arcbox(m, "弧柱砖缝", t, .018, z+.645+.14*j, .377, .008, .012, "#A15640")
    # Close both radial ends against the existing stair and east return.
    for t in (.016, 5.982):
        end_doors(m, t)
    sweep(m, "弧廊屋檐背衬", 0, 6, -.437, .084, 12.948, 13.368, DARK_BRICK)


def information(m):
    m.site("center-lib-info", "信息馆 · 南侧入口与弧廊推定", point(-45.89, -66.57, 0)[:2],
           pad="614119185")
    arc_gallery(m)
    hall_steps(m)
    hall_front(m)


def hall_steps(m):
    # Nineteen risers. The foot of the flight follows the sloping R74.4 verge.
    cx, x0, x1 = STAIR_X, STAIR_X-2.344, STAIR_X+2.344
    y = STAIR_Y
    def approach(x):
        return x, -73.879-.10323*(x+45), -2.746+.0347*(x+45)
    for i in range(5):
        a = x0+(x1-x0)*i/5+.003
        b = x0+(x1-x0)*(i+1)/5-.003
        quad = [approach(a), approach(b), (b, y, STAIR_Z), (a, y, STAIR_Z)]
        verts = [point(x, u, z+dz) for dz in (-.448, 0.) for x, u, z in quad]
        faces = [(3, 2, 1, 0), (4, 5, 6), (6, 7, 4),
                 (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        m.mesh("信息馆接坡石台", verts, faces, GRAY)
    rise = (HALL_FLOOR-STAIR_Z)/19
    levels = []
    for j in range(19):
        z = STAIR_Z+(j+1)*rise
        run = .87 if j == 9 else (.259 if j < 18 else -66.963-y)
        block(m, "台阶芯体", x0, x1, y, y+run+.004, -3.328, z-.036, "#928778")
        block(m, "台阶踢面", x0+.128, x1-.128, y-.033, y+.038, z-rise-.012, z-.034, GRAY)
        for k in range(4):
            w = (x1-x0-.274)/4
            box(m, "台阶防滑踏面", x0+.137+w*(k+.5), y+run*.5-.019, z-.026, w-.008,
                run-.004, .052, (STONE, "#CFC5B3", "#C6BFAD")[(j*7+k)%3])
        for dy in (.064, .103):
            box(m, "防滑嵌条", cx, y+dy, z+.001, 4.371, .012, .005, "#797366")
        for edge in (x0+.071, x1-.071):
            box(m, "梯侧挡墙", edge, y+run*.497, z+.021, .141, run+.037, .268, GRAY)
            box(m, "梯侧石压边", edge, y+run*.497, z+.158, .153, run+.041, .042, STONE)
        levels.append((y+.038, z+.166))
        y += run
    block(m, "信息馆南面石台基", -52.504, -39.792, -66.994, -66.36, -2.8, .464, GRAY)
    for edge in (x0+.071, x1-.071):
        stations = [levels[0], levels[9], levels[10], levels[18], (-67.13, levels[18][1])]
        for i in (0, 3, 6, 9, 10, 13, 16, 18, 19):
            yy, zz = stations[-1] if i == 19 else levels[i]
            rod(m, "梯边金属扶手柱", (edge, yy, zz-.03), (edge, yy, zz+.837), .027, METAL)
            rod(m, "梯边扶手脚盘", (edge, yy, zz-.038), (edge, yy, zz+.064), .064, METAL)
        for a, b in zip(stations, stations[1:]):
            for delta in (.254, .49, .724, .844):
                rod(m, "信息馆梯边扶手", (edge, a[0], a[1]+delta), (edge, b[0], b[1]+delta),
                    .033 if delta == .844 else .016, METAL)
    paved(m, -52.481, -39.825, -66.984, -63.807, HALL_FLOOR)


def door_bank(m, cx, y, z, bay=.951):
    # Three double-leaf doors in the plan. One pair is held open.
    for side in (-1, 1):
        xx = cx+side*(bay*3+.012)
        box(m, "双扇门侧向铝门套", xx, y-.046, z+1.588, .083, .36, 3.197, METAL)
        box(m, "铝框侧向密封胶条", xx-side*.045, y-.082, z+1.202, .018, .185, 2.394, DARK)
    box(m, "门槛压条", cx, y, z+.006, 6*bay+.089, .334, .028, METAL)
    for k in range(-3, 4):
        x = cx+k*bay
        box(m, "上亮窗框", x, y, z+2.846, .055, .121, .726, METAL)
        if k%2:
            box(m, "双扇门铝中梃", x, y, z+1.24, .079, .138, 2.478, METAL)
    for zc, h in ((2.444, .139), (3.203, .074)):
        box(m, "上亮窗框", cx, y, z+zc, bay*6+.095, .139, h, METAL)
    for j in range(6):
        x = cx+(j-2.5)*bay
        box(m, "入口高侧玻璃", x, y+.013, z+2.838, bay-.044, .022, .688, GLASS)
        heading = 1 if j%2 == 0 else -1
        hinge = x-heading*bay*.5
        # Leaves fold toward the foyer. Local X is measured from the pivot stile.
        theta = radians((73 if j == 2 else 81)*heading if j in (2, 3) else 0.)
        def leaf(u, v, h):
            return (hinge+u*heading*cos(theta)-v*sin(theta),
                    y+u*heading*sin(theta)+v*cos(theta), z+h)
        def panel(name, u, v, h, w, d, high, color):
            box(m, name, *leaf(u, v, h), w, d, high, color, theta)
        panel("报告厅入口夹胶玻璃", .49, 0, 1.261, .828, .02, 2.136, "#95AEB4")
        panel("磨砂防撞条", .49, -.013, 1.129, .81, .008, .063, "#BACDC7")
        for u in (.069, .911):
            panel("门扇窄铝框", u, 0, 1.198, .058, .099, 2.354, DARK)
        for h, ht in ((.117, .172), (2.329, .076)):
            panel("门扇窄铝框", .489, 0, h, .887, .1, ht, METAL)
        panel("门扇底缝刷条", .489, .013, .032, .868, .041, .024, DARK)
        for u in (.102, .879):
            panel("门玻密封胶条", u, -.011, 1.214, .014, .045, 2.205, "#252B2C")
        for h in (.194, 2.282):
            panel("门玻密封胶条", .49, -.011, h, .782, .044, .019, "#252B2C")
        for h in (.363, 1.969):
            rod(m, "轴心门铰链", leaf(.043, -.053, h), leaf(.043, -.053, h+.143), .016, METAL)
        for side in (-1, 1):
            rod(m, "门把手金属圆管", leaf(.785, side*.097, .785),
                leaf(.785, side*.097, 1.588), .018, METAL, 12)
            for h in (.86, 1.511):
                rod(m, "金属把手脚", leaf(.785, side*.005, h),
                    leaf(.785, side*.107, h), .018, METAL)
                rod(m, "把手背板", leaf(.785, side*.007, h),
                    leaf(.785, side*.019, h), .032, DARK)
        panel("铝门闭合器", .222, -.069, 2.301, .211, .078, .071, METAL)


def hall_front(m):
    a, b, cx = -52.122, -39.446, STAIR_X
    z = HALL_FLOOR
    y = -62.415
    for x0, x1 in ((a+.102, STAIR_X-2.336), (STAIR_X+2.336, b-.385)):
        railing(m, (x0, -66.889, z), (x1, -66.889, z), .973, spacing=1.212)
    # Inset entrance on the lower floor. No speculative lettering.
    paved(m, a+.211, b-.208, -63.807, -52.942, z)
    block(m, "门厅后墙", a, b, -53.086, -52.78, z-.051, z+4.122, "#B6A897")
    for x in (a+.144, b-.144):
        box(m, "信息馆门厅侧墙", x, -60.821, 2.459, .318, 11.53, 4.087, BRICK)
        box(m, "门套灰石收边", x, -66.58, 2.475, .37, .302, 4.098, STONE)
    block(m, "信息馆门头墙", a+.264, b-.263, y-.171, y+.116, z+3.191, 4.584, "#C2AEA1")
    for x0, x1 in ((a+.274, cx-2.876), (cx+2.876, b-.271)):
        block(m, "信息馆门侧砖墙", x0, x1, y-.147, y+.134, z-.033, z+3.192, DARK_BRICK)
        block(m, "信息馆灰石勒脚", x0, x1, y-.191, y-.132, z, z+.179, REVEAL)
        terracotta(m, x0, x1, y-.147, z+.18, z+3.19)
    door_bank(m, cx, y, z)
    block(m, "门厅铝门套", cx-2.933, cx+2.934, y-.266, y+.121, 3.673, 3.748, METAL)
    block(m, "门厅门套暗线", cx-2.895, cx+2.896, y-.23, y+.103, 3.642, 3.688, DARK)
    box(m, "门厅防滑短毯", cx, y-.825, z+.011, 5.616, 1.171, .023, "#615650")
    for j in range(21):
        box(m, "门毯槽纹", cx, y-.83+.05*(j-10), z+.024, 5.604, .01, .004, "#493F3A")
    block(m, "信息馆入口白顶板", a, b, -66.664, -55.1, 4.296, 4.739, WHITE)
    block(m, "信息馆入口过梁暗线", a, b, -66.839, -66.799, 3.985, 4.047, REVEAL)
    block(m, "信息馆入口过梁", a, b, -66.879, -66.333, 4.013, 4.612, DARK_BRICK)
    block(m, "信息馆入口石挑边", a-.124, b+.019, -67.008, -66.539, 4.502, 4.68, STONE)
    block(m, "檐口滴水暗线", a-.079, b-.019, -66.972, -66.927, 4.475, 4.518, REVEAL)
    for x in (a+1.644, b-1.483):
        box(m, "门廊陶砖柱", x, -66.045, 2.369, .512, .524, 3.904, DARK_BRICK)
        box(m, "门廊灰石柱脚", x, -66.045, .681, .603, .615, .408, GRAY)
        terracotta(m, x-.255, x+.255, -66.307, .886, 4.279, .258)
        box(m, "门廊柱底收边", x, -66.045, z+.032, .619, .634, .078, REVEAL)
        box(m, "门廊纵梁", x, -64.161, 4.153, .449, 4.652, .335, STONE)
    for j in range(10):
        x = a+(b-a)*(j+.5)/10
        box(m, "门廊吊顶接缝", x, -61.016, 4.295, .013, 10.82, .013, REVEAL)
    for j in range(8):
        yj = -65.907+j*1.342
        box(m, "门廊吊顶接缝", -45.777, yj, 4.29, 12.172, .013, .013, GRAY)
    for j in range(4):
        for k in range(4):
            downlight(m, cx+(k-1.5)*1.968, -65.285+j*2.633, 4.291, .126)
    # A short section of the route visible through the doors. Not the entire hall.
    lobby_depth(m, cx, z)
    for x in (a+.647, b-.647):
        for yj in (-61.364, -56.215):
            box(m, "门厅方柱", x, yj, 2.447, .495, .512, 3.899, STONE)
            box(m, "门厅石勒脚", x, yj, z+.123, .54, .547, .26, GRAY)
        box(m, "门厅木饰坐凳", x, -58.751, z+.427, .57, 2.8, .123, "#8D6547")
        for yj in (-59.863, -57.61):
            box(m, "凳脚钢架", x, yj, z+.18, .389, .076, .38, METAL)
    for x in (a+.657, b-.545):
        for j in range(6):
            angle = 1.0472*j
            branch(m, x+.087*cos(angle), -57.018+.087*sin(angle), z+.437, .798, angle, .317)
        rod(m, "门厅陶盆", (x, -57.018, z), (x, -57.018, z+.49), .284, "#955D41", 20)
        rod(m, "陶盆收边", (x, -57.018, z+.45), (x, -57.018, z+.541), .312, BRICK, 20)
        rod(m, "盆土", (x, -57.018, z+.533), (x, -57.018, z+.55), .251, "#5C4C40", 20)
    # Two upper office bays from the plan. Match the vertical spacing of the old
    # stair core and retain its side windows and rooftop equipment intact.
    pitch = (b-a)*.5
    for row, floor in enumerate((4.758, 9.072)):
        top = floor+4.312
        block(m, "信息馆砖带", a, b, -66.571, -66.127, floor-.183, floor+.831, DARK_BRICK)
        block(m, "信息馆上横梁", a, b, -66.571, -66.127, floor+3.378, top, DARK_BRICK)
        terracotta(m, a, b, -66.571, floor+.018, floor+.827)
        terracotta(m, a, b, -66.571, floor+3.383, top-.116)
        for j in range(3):
            x = a+j*pitch
            lo, hi = max(a, x-.797), min(b, x+.797)
            block(m, "信息馆窗间陶砖", lo, hi, -66.571, -66.125, floor+.83, floor+3.379, DARK_BRICK)
            terracotta(m, lo, hi, -66.571, floor+.838, floor+3.376)
            if j == 2:
                continue
            w = pitch-1.591
            xx = x+.5*pitch
            box(m, "窗内衬阴影", xx, -66.107, floor+2.061, w+.229, .095, 2.714, DARK)
            for k in range(5):
                xk = xx+w*(k-2)/4
                box(m, "信息馆侧窗铝框", xk, -66.41, floor+2.091, .066, .154, 2.59, METAL)
                if k < 4:
                    xg = xk+w*.125
                    box(m, "信息馆固定玻窗", xg, -66.317, floor+1.799, w*.25-.046, .028,
                        1.899, (GLASS, SHADE, "#3A6467")[(row+j+k)%3])
                    box(m, "信息馆夹胶玻璃", xg, -66.393, floor+1.799,
                        w*.25-.049, .021, 1.898, SHADE)
                    awning(m, xg, -66.509, floor+3.061, w*.25-.101, .555,
                           (row*5+j*3+k)%5 in (0, 2))
            for h in (.858, 2.763, 3.391):
                box(m, "信息馆上窗铝横框", xx, -66.384, floor+h, w+.109, .251, .073, METAL)
            box(m, "外墙石窗台", xx, -66.492, floor+.773, w+.244, .718, .129, STONE)
            box(m, "外窗滴水暗线", xx, -66.798, floor+.708, w+.157, .019, .019, REVEAL)
        block(m, "信息馆楼层挑檐", a-.081, b-.054, -66.962, -66.23, top-.248, top-.112, STONE)
    block(m, "信息馆女儿墙根", a, b, -66.572, -66.127, 13.354, 13.389, BRICK)


def end_doors(m, t):
    """Paired leaves in deep reveals at the enclosed ends of the two galleries."""
    x0, y0, _ = arc(t, -2.45)
    dx, dy = arc(t, -1.45)[:2]
    turn = atan2(dy-y0, dx-x0)
    sign = 1 if t < 3 else -1

    def frame(q, d, z):
        return (x0+q*cos(turn)-d*sign*sin(turn), y0+q*sin(turn)+d*sign*cos(turn), z)

    def panel(name, q, d, z, w, depth, h, tint):
        box(m, name, *frame(q, d, z), w, depth, h, tint, turn)

    panel("弧廊端墙", -1.665, 0, 6.875, 1.176, .278, 13.034, BRICK)
    panel("弧廊端墙", 1.792, 0, 6.875, 1.433, .278, 13.034, BRICK)
    for a, b in ((3.035, 9.07), (11.602, 13.389)):
        panel("端门横梁", 0, 0, (a+b)*.5, 2.167, .277, b-a, BRICK)
    for z in (HALL_FLOOR, 9.072):
        panel("端门槛石", 0, 0, z+.008, 2.161, .436, .04, GRAY)
        panel("端门门套", 0, .063, z+2.465, 2.166, .21, .143, STONE)
        for k in (-1, 1):
            panel("端门竖框", 1.025*k, .057, z+1.193, .121, .216, 2.421, METAL)
            panel("端门木饰板", .481*k, -.011, z+1.194, .951, .077, 2.369, "#703F30")
            panel("端门小窗框", .48*k, .033, z+1.627, .292, .053, .536, METAL)
            panel("端门观察玻窗", .48*k, .063, z+1.627, .231, .024, .48, SHADE)
            panel("端门金属推杆", .47*k, .102, z+1.107, .754, .071, .077, METAL)
            panel("端门推杆支座", .47*k, .059, z+1.109, .584, .067, .113, DARK)
            panel("端门金属踢板", .48*k, .038, z+.126, .898, .036, .171, METAL)
        downlight(m, *frame(0, 1.243, z+3.86))


def lobby_depth(m, cx, z):
    # Keep the sightline between the doors and the central opening uncluttered.
    block(m, "门内延伸白顶", -52.118, -39.453, -55.12, -52.79, 4.291, 4.719, WHITE)
    for side in (-1, 1):
        box(m, "门内延伸墙", -45.782+6.17*side, -54.014, z+1.916, .31, 2.343, 3.883, BRICK)
        x = cx+side*3.722
        box(m, "门内石材立柱", x, -55.609, z+1.908, .584, .541, 3.86, STONE)
        box(m, "门内灰石勒脚", x, -55.609, z+.161, .624, .589, .323, REVEAL)
        box(m, "门内木隔屏底座", x, -54.398, z+.128, 2.412, .227, .267, REVEAL)
        for j in range(16):
            box(m, "进厅木隔屏", x+(j-7.5)*.149, -54.403, z+1.951, .051, .159, 3.529,
                "#8B6145", .42*side)
        box(m, "木隔屏背灯芯", x, -54.22, z+2.22, 2.325, .041, 2.915, "#D9B07C")
        box(m, "门厅顶光槽灯芯", x, -58.923, 4.276, .202, 5.241, .05, "#FFE8BE")
        for k in (-1, 1):
            box(m, "顶光槽木饰收边", x+.133*k, -58.923, 4.261, .092, 5.356, .098, REVEAL)
    box(m, "门内木饰长台", cx, -54.46, z+.505, 4.592, .827, 1.035, "#956D50")
    box(m, "门内木台石压边", cx, -54.446, z+1.031, 4.733, .952, .088, STONE)
    box(m, "木台脚收边", cx, -54.863, z+.107, 4.631, .059, .179, REVEAL)
    box(m, "木台脚灯芯", cx, -54.886, z+.207, 4.624, .036, .031, "#D9B07C")
    for k in range(3):
        box(m, "门内顶灯芯", cx+1.54*(k-1), -54.489, 4.269, 1.155, .199, .055, "#FFE4B9")
    for k in range(9):
        box(m, "台边阅读册", cx-.968, -54.626, z+1.091+k*.026, .329, .256, .023,
            ("#B2A47D", "#3B5546", "#93857B")[k%3], .137*sin(k))


def build(m):
    west_wing(m)
    information(m)
