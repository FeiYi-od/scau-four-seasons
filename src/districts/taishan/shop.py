# SPDX-License-Identifier: MIT
"""泰山 13 栋西端超市。按校方 2022 年照片，坐标及未核部分见 shop.md。"""
from math import sin, cos, tau, pi, atan2, hypot
from pathlib import Path
import json

HERE = Path(__file__).resolve().parent
PAD = '205502524'
# 原西端中点，x 为面向入口时的右手方向，y 向楼内，z 自店前平台起算。
ORIGIN = 1013.320, -499.156
YAW = atan2(-21.164, .082)
H = hypot(21.164, .082) / 2
D = 34.242
# 旧高程 -3.48844。西向超市的地坪随道路下沉，宿舍和屋面仍锚在原地坪。
SILL = -4.80 - (-3.4884405230347255)
WHITE = '#e6e5df'
LIGHT = '#f6f5e9'
LIT = '#fff4ce'
ALU = '#aab4b2'
MID = '#737879'
FASCIA = '#595c5e'
DARK = '#323b3e'
STONE = '#a49f95'
SKY = '#7bc1dc'
TEAL = '#3a9bb6'
FRAME = '#465458'


class West:
    def __init__(self, m):
        self.m = m
        self.u, self.v = cos(YAW), sin(YAW)
        self.font = json.loads((HERE / 'shop_letters.json').read_text(encoding='utf8'))

    def p(self, x, y, z):
        return (ORIGIN[0] + x*self.u - y*self.v, ORIGIN[1] + x*self.v + y*self.u, z + SILL)

    def box(self, group, x, y, z, w, d, h, color, yaw=0):
        self.m.box(group, self.p(x, y, z), (w, d, h), color, YAW + yaw)

    def mesh(self, group, pts, faces, color):
        self.m.mesh(group, [self.p(*p) for p in pts], faces, color)

    def tube(self, group, a, b, r, color, n=8):
        self.m.cylinder(group, self.p(*a), self.p(*b), r, color, sides=n)

    def beam(self, group, a, b, w, d, color):
        self.m.beam(group, self.p(*a), self.p(*b), w, d, color)

    def line(self, group, text, x, y, z, w, h, gap, depth, color):
        # 各字单独挤出，保留笔画孔洞。文字按校方原图可见范围布置。
        for i, char in enumerate(text):
            points, faces = self.font[char]
            dx = (i - (len(text)-1)/2) * (w+gap)
            pts = [(x + dx + w*(a*.0001-.5), v, z + h*(b*.0001-.5))
                   for v in (y-depth, y) for a, b in points]
            self.mesh(group, pts, faces, color)



def existing(f):
    """保留原网格三边的窗、阳台、栏杆、屋面检修设备。无旧楼壳和西墙。"""
    for name, mat, points, faces in json.loads((HERE / 'shop_retained.json').read_text(encoding='utf8')):
        pts = [(x*.0001, y*.0001, z*.0001-SILL) for x, y, z in points]
        f.mesh(name, pts, faces, mat)


def walls(f):
    b = f.box
    roof, floor = 22.64-SILL, 4.385
    pitch = (roof-floor)/6
    # 西头底层吊顶后的实体梁板，东端与原架空层相接，遮合地形下切断面。
    b('门厅吊顶上梁板', 0, 8.184, 3.917, H*2+.013, 16.705, .953, '#d4d4ce')
    b('西翼吊顶收口', 0, 10.588, 4.706, H*2-.003, 11.786, .685, '#c8c8c1')
    for sign in (-1,1):
        b('侧墙挡土收口', sign*(H-.113), 10.845, -.34, .22, 11.33, .96, '#77756b')
        b('地坪接坡侧翼', sign*(H-.049), 17.631, -.663, .112, 2.46, 1.384, '#949384')
        b('首层山墙', sign*(H-.102), 10.813, 1.719, .205, 11.367, 3.437, '#868882')
    # 保留旧楼外壁边线，西端为通高凹口，其下层退进形成双侧座区。
    b('底层侧后壳', 0, (D+16.469)/2, 1.834, 2*H, D-16.479, 6.439, '#c8c6bd')
    b('寝室后段', 0, (D+4.81)/2, (roof+3.74-SILL)/2,
      H*2+.007, D-4.81, roof-(3.74-SILL), WHITE)
    b('屋顶防水层', 0, D/2, roof-.05, H*2+.341, D+.32, .097, '#99958c')
    for sign in (-1, 1):
        for y in (D-.076, .074):
            b('屋顶端压檐', sign*(H+3.18)/2, y, roof+.249, H-3.15, .169, .53, WHITE)
        b('屋顶长压檐', sign*(H-.07), D/2, roof+.248, .16, D-.31, .516, '#cecdc4')
    # 西山墙有成对灰色水平分缝和竖排窄窗，下边两层在照片中清楚可见。
    for sign in (-1, 1):
        in_edge = 2.13 if sign<0 else 3.053
        mid = sign*(H+in_edge)/2
        b('白砖山墙', mid, 2.395, (floor+roof)/2, H-in_edge, 4.819, roof-floor-.009, WHITE)
        for k in range(1, 6):
            z = floor + k*pitch
            for delta in (-.083, .083):
                b('山墙双灰缝', mid, -.028, z + delta, H-in_edge+.033, .047, .055, '#b7b8b3')
        for k in range(42):
            xx = mid + (k-20.5)*(H-in_edge)/42
            b('陶板细分缝', xx, -.018, 7.459, .006, .014, 6.793, '#c7c8c4')
        for k in range(58):
            b('竖砖横缝',mid,-.016,4.43+.107*k,H-in_edge-.01,.009,.004,'#c9cbc7')
        for k in range(6):
            z = floor + k*pitch + .382
            xx = -3.494 if sign < 0 else 9.39
            b('山墙窄窗外框', xx, -.057, z, .529, .103, 1.429, ALU)
            b('山墙窄窗暗口', xx, -.118, z, .467, .057, 1.331, DARK)
            # 280 中上扇外开，下面一扇退入阴影。
            tilt = -.62 if sign < 0 and k == 1 else 0
            dx = .225*cos(tilt)
            cx = xx - .225 + dx
            cy = -.154 + .225*sin(tilt)
            b('侧开气窗', cx, cy, z, .450, .052, 1.309, '#95a5aa', tilt)
            for side in (-1, 1):
                b('气窗侧框', cx+side*dx, cy+side*.225*sin(tilt), z,
                  .046, .091, 1.39, ALU, tilt)
                b('气窗上下框', cx, cy, z+side*.668, .474, .071, .043, WHITE, tilt)
    # 从前方能看见的浅蓝折廊，右端伸出一截折返。
    for k in range(6):
        z = floor + k*pitch
        b('跨廊底板', .472, 2.562, z-.09, 5.215, 4.70, .202, '#b5b9b6')
        b('折廊后墙', .474, 4.742, z + 1.419, 5.217, .157, 2.964, '#778381')
        b('折廊后墙暗部', -.619, 4.636, z+1.058, 2.203, .094, 2.12, DARK)
        for level, y in ((0.,1.031),(pitch*.5,1.639)):
            # 半层平台只在山墙凹口内延续，顶层不另加居住层。
            b('折廊中间踏面', .374,y+.744,z+level-.091,5.024,1.625,.187,'#adb8b9')
            b('浅蓝陶砖护墙', -.158, y, z+level+.421, 3.972, .188, .836, SKY)
            b('折廊边压条', -.153, y, z+level+.85, 3.994, .212, .053, LIGHT)
            for j in range(31):
                b('蓝砖拼缝', -2.086+j*.128, y-.093, z+level+.415, .007,.016,.818, '#599eb9')
            for j in range(4):
                b('蓝砖横缝', -.148,y-.097,z+level+.114+j*.192,3.937,.012,.011,'#5a9cb7')
        b('蓝栏折返', 1.794, .517, z+.448, .166, 1.078, .893, TEAL)
        b('蓝栏端部', 2.404, -.012, z+.611, 1.31, .169, 1.218, SKY)
        b('蓝栏短挑板', 2.442, .135, z-.092, 1.32, .56, .226, WHITE)
        for j in range(7):
            b('半层梯板',2.401,.445+j*.192,z+.089+j*pitch/14,1.234,.216,.183,'#bfc3be')
    # 可见的 13 号圆牌与两侧斜出照明臂。
    f.tube('门牌银边', (5.581, -.009, 5.758), (5.581, -.139, 5.758), .292, LIGHT, 48)
    f.tube('13 号蓝牌', (5.581, -.13, 5.758), (5.581, -.173, 5.758), .263, '#259dd0', 48)
    f.line('13 号白字', '13', 5.581, -.172, 5.758, .138, .261, .026, .019, LIGHT)
    for x in (-4.033, 5.642):
        direction = 1 if x > 0 else -1
        f.beam('斜挑壁灯', (x, -.02, 5.405), (x+.203*direction, -.404, 5.818), .044, .039, ALU)
        b('灰色灯头', x+.203*direction, -.434, 5.819, .247, .201, .096, MID)
    # 屋面开口与山墙端部保留收边，背面代用网格沿用旧工程。
    existing(f)


def apron(f):
    b = f.box
    b('店内基座', 0, 10.828, -.443, H*2-.026, 11.436, .889, STONE)
    # 接人行路缘。西边跟随约 1.16% 横坡，内边靠两级石阶为水平面。
    # 各条石独立，坡面用显式三角形。外沿到 R74.4 verge 保留约 2 毫米。
    def kerb(x):
        return -.31145+x*(.011829+x*(.0001445-.00001042*x))
    def shoulder(x):
        return -.299 + min(x+4.25,0)*.0105 + max(x-3.25,0)*.0105
    for i in range(20):
        x0 = (i-10)*1.054
        x1 = x0 + 1.051
        for name, y0, y1, outer, inner in (
                ('路缘灰石顺坡',-3.227,-2.981,kerb,shoulder),
                ('踏步侧铺石',-2.981,-2.132,shoulder,lambda x: -.299)):
            pts = [(x0,y0,-.906),(x1,y0,-.906),(x1,y1,-.906),(x0,y1,-.906),
                   (x0,y0,outer(x0)),(x1,y0,outer(x1)),(x1,y1,inner(x1)),(x0,y1,inner(x0))]
            f.mesh(name,pts,[(3,2,1,0),(4,5,6),(4,6,7),
                   (0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],'#89847d' if i%3 else '#86827c')
    b('门厅花岗岩基座', -.455, 1.465, -.441, 7.19, 7.597, .848, '#686c6c')
    for i in range(9):
        x = -.455 + (i-4)*.798
        for j in range(10):
            y = -2.332 + (j+.5)*.751
            b('雨后灰石板', x, y, -.012, .792, .745, .042,
              ('#8b8e8f','#939393','#8c9091','#959595')[(i*3+j)%4])
    # 280 里可见的中央两级宽踏步，最外一条高度顺接上方的石材路缘。
    for i,(top,y) in enumerate(((-.146,-2.496),(-.291,-2.816))):
        b('门厅宽阶', -.455, y, (top-.818)/2, 7.178, .32, top+.818, '#a69f95')
        b('踏步防滑边', -.455, y-.134, top+.002, 7.151, .042, .008, '#c1bbae')
    # 青灰金属花箱与带木纹的座区。方树池按照片留在主轴右侧。
    for sign in (-1, 1):
        a, c = (-H+.038, -4.05) if sign < 0 else (3.14, H-.038)
        w, x = c-a, (c+a)/2
        b('外摆基台', x, 1.445, -.485, w, 7.46, .902, MID)
        for j in range(51):
            y = -2.272 + (j+.5)*.146
            b('木平台窄板', x, y, -.018, w-.016, .142, .056,
              ('#918677','#9a8e7c','#9c9082','#91887d')[(j+sign)%4])
        b('台边包钢', x, -2.292, -.072, w+.013, .076, .201, FRAME)
        for j in range(7):
            b('立边板缝', x+(j-3)*w/7, -2.298, -.224, .035, .052, .151, FRAME)
        for y in (-2.166, 1., 3.953):
            b('平台边柱', sign*(H-.155), y, .515, .053, .071, 1.066, ALU)
        for z in (.23, .786, 1.02):
            b('平台侧栏', sign*(H-.155), .955, z, .061, 6.267, .061, ALU)
        for k in range(15):
            b('平台栏杆', sign*(H-.155), -1.977+k*.41, .547, .024, .024, .97, ALU)
    b('树池角台', 3.536, -1.295, -.417, .727, 1.364, .866, STONE)
    b('树池草垫', 3.533, -1.291, .032, .718, 1.326, .045, '#7d934e')
    for x in (3.173,3.899):
        b('树池石边', x, -1.292, .021, .038, 1.371, .066, STONE)
    for y in (-1.981,-.607):
        b('树池横边', 3.539, y, .018, .719, .041, .064, STONE)


def fascia(f):
    """图 280 的灰色门楣、错位的蓝柱与水平字列，灯箱位于门楣内约五米。"""
    b = f.box
    b('西侧横梁', 0, .295, 3.281, H*2+.128, .501, .581, MID)
    for x in (-2.722,4.166):
        b('门厅石柱',x,.185,1.563,.451,.478,3.123,TEAL)
        b('海蓝柱面',x,-.059,1.521,.457,.034,3.004,'#80c8e8')
        b('海蓝柱脚',x,-.079,.103,.464,.029,.174,'#51a498')
    b('横向灰金属招牌', 0, -.05, 3.792, 21.446, .46, 1.542, FASCIA)
    for z in (3.024,4.549):
        b('门头收边', 0, -.073, z, 21.471, .529, .048, MID)
    for j in range(16):
        b('铝板细缝', (j-7.5)*1.332, -.284, 3.793, .008, .012, 1.479, '#494f50')
    f.line('校园超市独立字', '华农大', -4.638, -.279, 3.807, .902, .723, .224, .084, LIGHT)
    f.tube('黄色间点', (-2.762,-.279,3.757), (-2.762,-.381,3.757), .125, '#e2e96a', 36)
    f.line('校园超市独立字', '西亚兴安校园超市', 2.005, -.279, 3.807, .911,.726,.213,.084,LIGHT)
    f.line('泰山小字', '泰山', 7.324,-.279,3.655,.433,.302,.107,.073,'#d1d5ce')
    for j in range(6):
        b('招牌上护栏竖杆', -8.399+j*1.226, -.066, 4.777, .032,.045,.485,ALU)
    for z in (4.779,4.992):
        b('招牌上护栏',-5.328,-.064,z,6.22,.037,.034,ALU)
    # 入口字高按正面照片的灯箱实占比估算，保留两种语言之间的黄绿竖隔。
    b('入口灯箱',-.102,5.026,2.846,4.337,.289,.608,'#25282a')
    f.line('入口英文','ENTRANCE',-1.146,4.876,2.828,.217,.247,.034,.034,LIT)
    b('灯箱间隔条',.109,4.855,2.83,.055,.054,.30,'#c4d347')
    f.line('入口中文','超市入口',1.135,4.875,2.829,.337,.286,.064,.032,LIT)


def build(m):
    m.site('ts-shop-13','泰山 13 栋 · 西亚兴安校园超市西门',(1030.441,-499.095),pad=PAD)
    f=West(m)
    walls(f)
    apron(f)
    fascia(f)
    # 货品、收银、门扇、灯具和外摆在 shop_interior.build 中按共享网格生成。
