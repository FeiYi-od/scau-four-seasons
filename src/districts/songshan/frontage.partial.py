# SPDX-License-Identifier: MIT
"""Street additions to 53's southern bays and the entrance court of 绿榕园.

X along the shopfront to the right, Y into the shop. Metres, world Z up.
The two independent origins and their local vertical offsets follow evidence.md.
"""
from math import cos, sin, atan, tau, pi


MARKET = (-330.699, -82.724)
GREEN = (-371.313925, -102.936075)
WALL = atan(.028)
FLOOR = .471684             # Site63 raised threshold, relative to 205503559
COURT = 1.673113            # 9.45 - .468 - 7.308887, relative to 317102400
RED_END, TEA_END, MEAL_END, END = 4.725, 13.363, 17.60, 23.24

CHARCOAL = '#252A2B'
ALLOY = '#ACB5B4'
OYSTER = '#E4E0D4'
LAMP = '#FFF0C7'
TEAL = '#0E4937'
ENAMEL = '#E18927'
VERMILION = '#A1342C'
SHADOW = '#282627'
SALMON = '#BB4D35'


class Axis:
    def __init__(self, collector, xy, yaw, base):
        self.m, self.origin, self.yaw, self.base = collector, xy, yaw, base
        self.c, self.s = cos(yaw), sin(yaw)

    def pt(self, x, y, z):
        return (self.origin[0] + x*self.c - y*self.s,
                self.origin[1] + x*self.s + y*self.c, self.base + z)

    def block(self, group, x, y, z, w, d, h, mat):
        self.m.box(group, self.pt(x, y, z), (w, d, h), mat, yaw=self.yaw)

    def panel(self, group, x0, x1, y, z0, z1, thick, mat):
        self.block(group, (x0+x1)/2, y, (z0+z1)/2, x1-x0, thick, z1-z0, mat)

    def rod(self, group, a, b, radius, mat, n=8):
        self.m.cylinder(group, self.pt(*a), self.pt(*b), radius, mat, sides=n)

    def bar(self, group, a, b, w, h, mat):
        self.m.beam(group, self.pt(*a), self.pt(*b), w, h, mat)

    def relief(self, group, perimeter, front, depth, mat):
        # Convex XZ outline in CCW order, extruded towards +Y.
        v = [self.pt(x, y, z) for y in (front, front+depth) for x, z in perimeter]
        n = len(perimeter)
        f = [tuple(range(n)), tuple(reversed(range(n, n*2)))]
        f += [(i, i+n, n+(i+1)%n, (i+1)%n) for i in range(n)]
        self.m.mesh(group, v, f, mat)

    def lamp(self, x, y, z, r=.054):
        self.rod('嵌灯压圈', (x, y, z-.015), (x, y, z+.027), r, ALLOY, 12)
        self.rod('嵌灯灯面', (x, y, z-.023), (x, y, z-.009), r*.82, LAMP, 12)


def stairs(a):
    # Three risers. Each tread is a separate stone nose over a recessed base.
    # The first bay turns away from the diagonal bakery at the west joint.
    r = .15052
    a.panel('店内地坪', 1.214, END, .926, -.184, -.002, 2.184, '#C0BAAC')
    a.panel('转角铺面', .042, 1.237, .292, -.175, -.003, .935, '#C0BAAC')
    a.panel('台基勒脚', .012, END-.025, .064, -1.235, -.078, 1.133, '#8E887D')
    for j in range(3):
        y = -.518 - j*.2435
        z = -j*r
        a.panel('石阶立面', .018, END-.017, y+.123, -1.218+.019*j, z-.043,
                .235, '#B3ACA3' if j != 1 else '#AAA49C')
        a.panel('花岗岩踏面', .006, END-.005, y+.122, z-.048, z, .252, '#D3D0C6')
        a.panel('石阶前沿', .004, END-.003, y-.006, z-.039, z-.005, .029, '#E8E5DA')
        for t in (.045, .071):
            a.panel('踏步防滑槽', .046, END-.044, y+t, z-.011, z+.003, .012, '#847F78')
        for k in range(1, 19):
            x = END*k/19
            a.block('石阶竖缝', x, y-.001, z-.093, .013, .020, .104, '#827C70')
    a.panel('石阶平台', .014, END-.012, -.194, -.056, .001, .177, '#C9C4B8')


def canopy(a):
    # Site63's orange arc already covers the first ~1.85 m of the red bay.
    # The straight return begins at its visible cut. Keep the existing gutter
    # behind the storefront and the structural awning, which passes above it.
    start = 1.884
    a.panel('檐口下翻', start, END, -1.076, 3.344, 4.277, .113, ENAMEL)
    a.panel('橙檐下缘', start-.008, END+.015, -1.105, 3.317, 3.363, .104, '#F1AD50')
    a.panel('檐底天花', start+.013, END-.012, -.506, 3.321, 3.376, 1.106, '#B76D35')
    a.panel('挑檐承板', start+.102, END-.023, .893, 3.429, 3.582, 3.918, '#AEA89C')
    a.panel('格栅背衬', start+.01, END-.012, -1.013, 4.235, 4.987, .123, '#2B2C2A')
    a.panel('檐顶盖板', start+.018, END-.011, .886, 4.962, 5.036, 4.105, '#CEC6B8')
    a.panel('檐口压顶', start-.015, END+.022, -1.096, 4.98, 5.056, .219, '#DFD9D0')
    a.block('东端封檐', END-.022, .878, 4.16, .102, 3.917, 1.61, '#575654')
    count = round((END-start)/.122)
    for j in range(count):
        x = start + (j+.5)*(END-start)/count
        a.block('深灰竖肋', x, -1.102, 4.636, .054, .117, .717, '#464A49')
    for j in range(1, 9):
        x = start+(END-start)*j/9
        a.block('橙檐分缝', x, -1.131, 3.816, .015, .015, .909, '#B06429')
    for j in range(12):
        a.lamp(start+.761+j*1.766, -.712, 3.319, .073)
    for x in (1.975, RED_END, RED_END+5.52, TEA_END, MEAL_END, END-.133):
        a.bar('檐背吊架', (x, -.802, 3.558), (x, .687, 4.957), .079, .087, CHARCOAL)
        a.block('挑檐背肋', x, 1.794, 4.242, .093, .107, 1.466, CHARCOAL)


def lightbox(a, x0, x1, bottom, top, tone, trim, count):
    mid = (x0+x1)/2
    a.panel('灯箱箱体', x0, x1, -.172, bottom, top, .337, tone)
    a.panel('灯箱面板', x0+.031, x1-.031, -.349, bottom+.027, top-.032, .033, tone)
    for z in (bottom+.022, top-.018):
        a.block('铝框横封', mid, -.357, z, x1-x0+.021, .072, .043, trim)
    for x in (x0+.018, x1-.018):
        a.block('铝框竖封', x, -.351, (top+bottom)/2, .043, .057, top-bottom-.03, trim)
    for j in range(count):
        a.lamp(x0+(x1-x0)*(j+.5)/count, -.19, bottom)


def service_lining(a, left, right, shade, back, top=2.169):
    # The merchandise is seen through a true counter opening with a ceiling,
    # a dark back and lateral returns. No speculative full-depth interiors.
    a.panel('柜后墙', left, right, back, .008, top+.08, .089, shade)
    a.panel('柜内天花', left-.014, right+.015, back/2, top, top+.084, back+.065, '#B6B2A8')
    for x in (left+.023, right-.023):
        a.block('柜口侧墙', x, back*.5, top*.5, .079, back+.033, top+.025, shade)
    a.panel('门头内衬', left, right, -.01, top-.017, 2.974, .085, shade)
    a.panel('迎客灯带', left+.16, right-.16, .535, top-.043, top+.009, .069, LAMP)


def red_bay(a):
    # Menu row, pass and heated rack visible in S-18.15 and S-18.60.
    service_lining(a, .756, 3.69, '#693C32', 1.791)
    a.panel('红档左垛', .040, .785, .129, -.027, 2.41, .308, VERMILION)
    a.panel('红档窄口', 3.678, 4.505, .184, -.019, 2.398, .156, SHADOW)
    for x in (3.685, 4.506):
        a.block('窄口包框', x, .012, 1.17, .098, .295, 2.38, SALMON)
    a.panel('红档转角', 4.491, RED_END-.015, .136, -.017, 2.455, .315, '#B34E36')
    a.panel('红档柱脚', .032, .802, -.035, .022, .82, .094, '#DCA43F')
    lightbox(a, .045, RED_END-.018, 2.298, 3.315, VERMILION, '#702923', 3)
    # A rectangular, white-fronted pass with red surround and a black inset toe.
    a.panel('取餐台脚', 1.073, 3.217, .307, -.009, .189, .604, CHARCOAL)
    a.panel('取餐前柜', 1.066, 3.225, .279, .096, .832, .674, '#C54A2F')
    a.panel('取餐柜白芯', 1.146, 3.144, -.068, .183, .739, .046, '#EDDCCA')
    a.panel('取餐台面', 1.022, 3.241, .27, .812, .872, .747, OYSTER)
    a.block('取餐纸盒', 1.625, .221, .991, .253, .264, .25, OYSTER)
    for i in range(6):
        a.block('备餐盒', 1.215+i*.107, .315, .929, .094, .16, .137, SALMON if i%2 else OYSTER)
    a.block('保温柜后板', 2.729, 1.429, .891, 1.178, .182, 1.67, CHARCOAL)
    for x in (2.169, 3.303):
        a.block('保温柜侧框', x, 1.202, .889, .059, .49, 1.621, ALLOY)
    for j in range(4):
        z = .79+j*.252
        a.block('保温柜托架', 2.738, 1.149, z, 1.185, .573, .059, ALLOY)
        a.block('保温柜灯条', 2.744, .86, z-.026, 1.057, .035, .031, '#F3C064')
        for k in range(4):
            a.block('保温柜餐盒', 2.35+k*.244, 1.078, z+.088, .217, .32, .121, '#D4964D')
    a.panel('菜单背架', .915, 3.573, .831, 1.687, 2.199, .167, CHARCOAL)
    for i in range(8):
        x = 1.093+i*.33
        a.block('红白菜单', x, .729, 1.942, .301, .081, .422, '#B34939' if i!=3 else OYSTER)
        a.block('菜单色带', x, .681, 1.816, .242, .028, .072, '#F0D8AF')
        a.rod('菜单图形', (x, .682, 2.014), (x, .704, 2.014), .082, '#D8A360', 8)


def tea_letters(a):
    # Only the three confirmed characters. Each stroke has real side faces.
    base = 2.515
    def line(x1, z1, x2, z2, width):
        dx, dz = x2-x1, z2-z1
        factor = width/(2*(dx*dx+dz*dz)**.5)
        tx, tz = -dz*factor, dx*factor
        depth = .073 + len(strokes)*.00025
        a.relief('益禾堂立体笔画',
                 [(x1-tx, base+z1-tz), (x2-tx, base+z2-tz),
                  (x2+tx, base+z2+tz), (x1+tx, base+z1+tz)],
                 -.366-depth, depth+.014+len(strokes)*.00014, '#F4F1E5')
        strokes.append(1)
    strokes = []
    # 益
    x = 7.766
    for sign in (-1, 1):
        line(x+sign*.211,.565,x+sign*.124,.454,.087)
        line(x+sign*.094,.420,x+sign*.303,.263,.087)
    line(x-.296,.454,x+.299,.454,.08)
    line(x-.248,.228,x+.248,.228,.074)
    for d in (-.211,-.070,.070,.211):
        line(x+d,.058,x+d,.211,.073)
    line(x-.319,.039,x+.319,.039,.078)
    # 禾
    x = 8.503
    line(x-.267,.492,x+.244,.542,.083)
    line(x-.321,.371,x+.319,.371,.082)
    line(x,.002,x,.506,.096)
    for sign in (-1,1):
        line(x+sign*.066,.337,x+sign*.303,.04,.097)
    # 堂
    x = 9.225
    line(x,.487,x,.608,.09)
    for sign in (-1,1):
        line(x+sign*.245,.59,x+sign*.186,.483,.077)
        line(x+sign*.291,.36,x+sign*.291,.506,.074)
        line(x+sign*.165,.258,x+sign*.165,.415,.067)
    line(x-.297,.487,x+.292,.487,.066)
    for z in (.285,.384):
        line(x-.163,z,x+.165,z,.05)
    line(x,.071,x,.272,.084)
    line(x-.268,.167,x+.269,.167,.058)
    line(x-.329,.046,x+.33,.046,.068)


def tea_bay(a):
    left, right = RED_END, TEA_END
    l, r = left+.472, left+5.332
    service_lining(a, l, r, '#736960', 1.862, 2.217)
    a.panel('茶饮白垛', left+.009, l, .091, -.014, 2.398, .212, OYSTER)
    for x1,x2 in ((r,10.468),(11.526,right-.018)):
        a.panel('茶饮白垛', x1,x2,.084,-.008,2.369,.194, OYSTER)
    lightbox(a, left+.015, right-.018, 2.338, 3.274, TEAL, '#F5F2E2', 10)
    tea_letters(a)
    # Small circular double rim framing the original sign's cup medallion.
    for i,(r0,k) in enumerate(((.327, OYSTER),(.296,'#23754C'),(.251,TEAL))):
        a.rod('茶饮圆章外圈', (6.952,-.430-i*.019,2.815),
              (6.952,-.352-i*.012,2.815), r0,k,24)
    a.relief('茶饮圆章杯形', [(7.102,2.827),(7.219,2.827),(7.252,3.101),(7.039,3.101)],
             -.506,.115,'#E9E9D9')
    a.bar('茶饮圆章吸管',(7.188,-.479,3.074),(7.221,-.479,3.213),.032,.034,OYSTER)
    # Sliding door and frame to the right of the open serving counter.
    a.panel('窄门深框', 10.421,11.575,.064,.005,2.166,.153, CHARCOAL)
    a.panel('茶饮窄门', 10.506,11.493,-.023,.031,2.074,.059, '#C08143')
    a.block('门框握边',10.526,-.065,1.058,.049,.047,.239,ALLOY)
    a.panel('门侧橱窗灯箱',11.886,12.938,-.07,.417,1.977,.152,'#A9C8D1')
    a.panel('灯箱下缘',11.893,12.931,-.152,.427,.781,.031,'#92B976')
    for x,z,h,k in [(12.112,.766,.432,'#EAB545'),(12.429,.781,.603,'#F5D878'),(12.725,.724,.479,'#C7986B')]:
        a.relief('灯片饮料轮廓', [(x-.082,z),(x+.082,z),(x+.107,z+h),(x-.107,z+h)],
                 -.186,.041,k)
        a.block('灯片杯口',x,-.189,z+h,.234,.028,.037,OYSTER)
    for x, h in [(10.763,.619),(11.172,.736)]:
        a.relief('门贴杯形',[(x-.105,.404),(x+.105,.404),(x+.146,h+.404),(x-.146,h+.404)],
                 -.076,.043,'#F7CA75')
        a.block('门贴杯盖',x,-.081,h+.417,.318,.021,.047,'#F9E4B6')
    # Scale tiles. Alternating courses overlap, leaving a curved edge in relief.
    a.panel('茶饮柜台', l+.008,r-.011,.302,-.002,.868,.605,'#266F5C')
    a.panel('铜色踢脚', l+.012,r-.024,.004,.002,.064,.092,'#A68042')
    a.panel('石英台面', l-.014,r+.012,.27,.846,.908,.679,'#EAE6D6')
    a.panel('杯台底灯', l+.051,r-.071,-.038,.817,.859,.072,'#FCE4AC')
    for j,tint in enumerate(('#15593D','#257760','#388874','#499C8E','#5CAC9C','#7EC1B1','#AACFC0','#CEDBD0')):
        for k in range(23):
            x = l+.145 + k*.203 + (j%2)*.1015
            if x+.102 > r-.02:
                continue
            z = .059 + j*.093
            edge = [(x-.099,z+.093),(x-.099,z+.056),(x-.067,z+.019),(x,z),
                    (x+.067,z+.019),(x+.099,z+.056),(x+.099,z+.093)]
            a.relief('弧鳞釉砖',edge,-.022-j*.003,.035+j*.004,tint)
    for radius, y, tone in ((.249,-.057,'#BFA16D'),(.219,-.072,'#E8DBAE')):
        a.rod('茶饮柜圆章',(7.615,y,.476),(7.615,y+.038,.476),radius,tone,20)
    a.block('圆章下短灯',7.615,-.058,.207,.628,.066,.071,LAMP)
    # Rear counters, lidded urns, menu screens and refrigerated equipment.
    a.panel('取杯台', l+.058,7.867,.353,.898,1.268,.105,OYSTER)
    a.panel('后台面', 5.454,9.842,1.396,.822,.917,.609,ALLOY)
    a.panel('后柜门板', 5.489,9.825,1.528,-.003,.841,.406,CHARCOAL)
    a.block('白色立柜',5.792,1.199,.98,.924,.662,1.972,'#D1CEC2')
    for j in range(8):
        x = 6.644+j*.283
        a.rod('保温茶桶',(x,1.289,.91),(x,1.289,1.439),.111, '#363838' if j%3 else '#686B64',12)
        a.rod('茶桶盖',(x,1.289,1.415),(x,1.289,1.472),.123, CHARCOAL,12)
        a.rod('茶桶出水口',(x,1.193,.994),(x,1.117,.994),.023, ALLOY,6)
        a.block('茶桶扣件', x,1.175,1.276,.079,.025,.091, '#D8C3A5')
    a.block('制饮机外壳',9.316,1.342,1.249,.764,.646,.681,ALLOY)
    for j in range(6):
        a.block('制饮机横槽',9.324,1.008,1.274+j*.047,.673,.051,.025,CHARCOAL)
    a.block('点单屏后座',9.36,.369,1.026,.134,.171,.315,CHARCOAL)
    a.block('点单屏',9.36,.312,1.267,.497,.108,.343,CHARCOAL)
    a.block('屏面',9.36,.251,1.267,.448,.036,.303,'#768889')
    for j in range(3):
        x = 6.979+j*.903
        a.block('悬挂餐牌', x,.817,1.946,.892,.122,.562,CHARCOAL)
        a.block('餐牌底色', x,.751,1.946,.853,.044,.521,('#7C4946','#B77352','#52705D')[j])
        for k in range(3):
            a.block('餐牌杯形', x-.223+.218*k,.717,1.924,.133,.039,.183+.054*(j==k),'#D7C29E')
