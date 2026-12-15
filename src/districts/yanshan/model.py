# SPDX-License-Identifier: MIT
"""Yan Shan, Wushan. Metres, X east, Y north, Z above the site's datum.

The R74.4 field datum is 3.10 m (legacy web 0.00). The dining hall uses
the 613936879 pad. Disable the previous isolated west bleacher as described
in evidence.md. No texture or external Python package is required.
"""
from math import atan2, cos, sin

# Reference positions are also used by the local geometry checks.
STAND = (-234.20, 626.657)
STORE = (-240.85, 706.30)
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


def _seats(f):
    # The old stadium fit puts its edge at local X=-2.88 to -3.11.
    # The CAD has a rectilinear eastern flight. Leave the track's white
    # outer margin entirely visible, including at the north and south ends.
    front = -2.24
    # The boundary bends to the west at the north end. The existing track
    # extends farther east than the raw way, leaving a tighter strip here.
    depth, rise = .610, .354
    rows, run = 7, 84.
    rear = front + rows*depth
    aisle = 1.46
    block = (run-7*aisle)/6
    # A narrow toe on the stadium side closes the first rise and leaves the
    # existing outside lane and the pale concrete ring untouched.
    for i in range(21):
        f.box("看台 · 踏道下承台",(front-.248,(i-10)*4,-.057),
              (.492,3.997,.268),"#A9A69C")
    for i in range(7):
        y0 = -.5*run+i*(block+aisle)
        y1 = y0+aisle
        # Intermediate half-steps, darker treads and a pale nosing.
        for j in range(rows*2):
            x = front+depth*.5*j
            z = .09+rise*.5*(j+1)
            f.box("看台 · 水泥半级踏道", (x+depth*.25,(y0+y1)*.5,(z-.24)*.5),
                  (depth*.5-.002,aisle-.008,z+.12), "#918D83")
            f.box("看台 · 混凝土踏面", (x+depth*.25,(y0+y1)*.5,z-.03),
                  (depth*.5-.003,aisle-.007,.06), "#C4BBB0")
            f.box("看台 · 防滑压条", (x+.046,(y0+y1)*.5,z+.003),
                  (.031,aisle-.08,.006), "#827D76")
        if i == 6:
            break
        y2 = y1+block
        for j in range(rows):
            x = front+j*depth
            z = .09+(j+1)*rise
            base = ("#98938B","#9A958E","#97938D","#9C9992")[(j+i*3)%4]
            f.box("看台 · 混凝土阶体", (x+depth*.5,(y1+y2)*.5,(z-.25)*.5),
                  (depth-.003,block-.009,z+.11), base)
            # Cast-in seat with a chamfered nose; the joints stay recessed.
            for k in range(2):
                ya = y1+block*.5*k+.008
                yb = ya+block*.5-.016
                profile = [(x-.012,z-.070),(x+depth-.005,z-.070),
                           (x+depth-.005,z),(x+.008,z),(x-.012,z-.021)]
                f.along_y("看台 · 混凝土倒角坐面",profile,ya,yb,
                          ("#C0BCB1","#B8B5A9","#BFBAAD")[(k+i+j)%3])
    # Rear landing ties each half-step flight to the back of the stand.
    z = .09+rows*rise
    back = 2.57
    for j in range(21):
        y = (j-10)*4.
        f.box("看台 · 水泥后侧通行带", ((rear+back)/2,y,(z-.20)*.5),
              (back-rear-.002,3.982,z+.20), ("#B4AEA2","#B1AC9F","#B7B2A7")[j%3])
        if j < 20:
            f.box("看台 · 后墙分缝", (back-.077,y+2,(z-.20)*.5),
                  (.128,.018,z+.172), "#797B73")
    f.box("看台 · 栏下压顶", (back-.117,0,z+.075),(.234,run,.15),"#C3BFB1")
    return back-.117,z+.15


def _mesh_fence(f, x, top):
    # The photo shows a dark green diamond chain-link barrier, not a wall.
    # Mesh pitch is coarser than the real wire to remain visible at road level.
    post_mat, link_mat = "#30705D", "#355F50"
    span = 4.0
    for i in range(22):
        y = -42+i*span
        f.tube("看台 · 绿网柱", (x,y,top), (x,y,top+1.114),.032,post_mat)
        f.tube("看台 · 柱帽", (x,y,top+1.114), (x,y,top+1.146),.04,"#628572")
        f.box("看台 · 柱脚", (x,y,top+.018), (.138,.139,.036),"#466355")
    for z, radius in ((.094,.017),(1.08,.032)):
        f.tube("看台 · 绿网横管", (x,-42.034,top+z), (x,42.034,top+z),radius,post_mat)
    for i in range(21):
        y = -42+i*span
        for side in (1,-1):
            # Two offset families. Each segment is clipped to a real panel.
            for j in range(-4,16):
                a, b = max(.025,j*.25), min(span-.025,j*.25+1.)
                if b-a<.04:
                    continue
                lo, hi = a-j*.25, b-j*.25
                t, u = (.094+.986*lo,.094+.986*hi) if side>0 else (1.08-.986*lo,1.08-.986*hi)
                f.beam("看台 · 金属菱形编网",(x+.006*side,y+a,top+t),
                       (x+.006*side,y+b,top+u),.012,.010,link_mat)


def _screen(f, deck):
    # The stadium photo shows a light unlettered face, deep dark returns,
    # two round supports and a smaller electrical enclosure centrally.
    x = 1.94
    width, height, depth = 8.16, 3.87, .76
    bottom = deck+2.065
    dark, inset = "#303C48","#43515A"
    for s in (-1,1):
        y = s*2.55
        f.box("大屏 · 锚台",(x,y,deck+.082),(.66,.72,.164),"#AFAAA0")
        f.tube("大屏 · 柱底板",(x,y,deck+.164),(x,y,deck+.218),.305,dark,14)
        f.tube("大屏 · 圆钢柱",(x,y,deck+.218),(x,y,bottom-.096),.216,inset,16)
        for sign in (-1,1):
            f.beam("大屏 · 肋撑",(x,y+sign*.109,bottom-.57),
                   (x,y+sign*.548,bottom-.069),.094,.104,dark)
    f.box("大屏 · 底架",(x,0,bottom-.057),(.58,width-.46,.114),dark)
    f.tube("大屏 · 中间线管",(x+.018,0,deck),(x+.018,0,bottom),.063,"#929D95")
    f.box("大屏 · 接线箱",(x-.09,0,bottom-.68),(.285,.424,.64),"#BEC6C6")
    f.box("大屏 · 盖板",(x-.246,0,bottom-.68),(.028,.39,.586),"#D2D5D0")
    z = bottom+.5*height
    f.box("大屏 · 箱体",(x,0,z),(depth,width,height),dark)
    f.box("大屏 · 收边",(x-.396,0,z),(.034,width-.108,height-.099),"#65717A")
    f.box("大屏 · 朝场面板",(x-.425,0,z),(.027,width-.241,height-.236),"#A8B7BE")
    f.box("大屏 · 顶部滴边",(x,0,bottom+height+.022),(.875,width+.095,.044),"#5C666B")
    # No source image of the reverse. Restrict inferred detailing to panel
    # seams, maintenance doors, hinges and a narrow set of ventilation slots.
    for j in range(8):
        y = (j-3.5)*.984
        f.box("大屏 · 金属背板",(x+.398,y,z),(.036,.955,height-.247),inset)
        for u in (-1,1):
            f.box("大屏 · 金属背板合页",(x+.432,y-.421,z+.906*u),
                  (.032,.046,.18),"#828E92")
        for k in range(5):
            f.box("大屏 · 下散热格栅",(x+.426,y,bottom+.372+.065*k),
                  (.026,.623,.027),"#24323A")


def _stand(m):
    m.site("yanshan-liuyi","六一运动场东看台与显示屏",STAND,pad="liuyi")
    f = Local(m,STAND,PITCH_YAW)
    fence_x, fence_z = _seats(f)
    _mesh_fence(f, fence_x, fence_z)
    _screen(f, fence_z-.15)


def _store_door(f, x, w):
    # The right-hand door in the survey has a lattice in two leaves separated
    # by a broad solid rail. Its handle is left of centre.
    steel = "#919494"
    h = 2.49
    f.box("附房 · 门内暗面",(x,-4.926,1.32),(w,.049,2.4),"#464D4D")
    for side in (-1,1):
        f.box("附房 · 门框",(x+side*(w*.5-.037),-5.057,1.32),
              (.074,.153,2.4),steel)
    f.box("附房 · 门楣",(x,-5.059,h),(w-.14,.148,.077),"#C1C1B8")
    f.box("附房 · 门槛",(x,-5.235,.083),(w+.13,.53,.166),"#99988F")
    f.box("附房 · 不锈钢门中梃",(x,-5.094,1.213),(w-.142,.068,.312),"#BCB9B0")
    for z in (.206,1.046,1.385,2.414):
        f.box("附房 · 门格边框",(x,-5.069,z),(w-.148,.064,.052),steel)
    n = round(w/.086)
    for j in range(n):
        xx = x+(w-.154)*((j+.5)/n-.5)
        for z,dz in ((.628,.798),(1.9,.992)):
            f.box("附房 · 不锈钢竖向门栅",(xx,-5.059,z),(.032,.044,dz),"#ACADA7")
    for j in range(20):
        z = .285+j*.077 if j<10 else 1.482+(j-10)*.095
        f.box("附房 · 不锈钢横向门栅",(x,-5.034,z),(w-.15,.018,.023),"#8C8F8A")
    xx = x-w*.279
    for z in (1.134,1.31):
        f.tube("附房 · 门拉手",(xx,-5.121,z),(xx,-5.22,z),.015,"#545F61")
    f.tube("附房 · 门拉手",(xx,-5.22,1.134),(xx,-5.22,1.31),.017,"#545F61")


def _store(m):
    m.site("yanshan-store","六一运动场东北角器材室",STORE,pad="liuyi")
    f = Local(m,STORE,0)
    tile, joint = "#E0DED2", "#B0ABA3"
    w, d = 12.6, 10.2
    # The long side faces the pitch. The survey photograph has a door at
    # each end and one continuous high window between the doors.
    f.box("附房 · 勒脚",(0,0,-.081),(w+.12,d+.12,.398),"#999891")
    f.box("附房 · 背墙",(0,5.01,1.63),(w,.18,3.024),tile)
    for s in (-1,1):
        f.box("附房 · 山墙",(6.21*s,0,1.63),(.18,9.84,3.024),tile)
    gaps = [(-5.79,-4.55,.118,2.53),(-3.39,.83,1.664,2.491),
            (3.402,4.978,.118,2.53)]
    def panel(x0,x1,z0,z1):
        if min(x1-x0,z1-z0)<.012:
            return
        f.box("附房 · 白瓷砖面",((x0+x1)/2,-5.01,(z0+z1)/2),
              (x1-x0,.18,z1-z0),tile)
        for j in range(1,84):
            x = -6.3+.15*j
            if x0+.006<x<x1-.006:
                f.box("附房 · 瓷砖竖缝",(x,-5.103,(z0+z1)/2),
                      (.009,.006,z1-z0),joint)
        for j in range(1,21):
            z = .118+j*.15
            if z0+.006<z<z1-.006:
                f.box("附房 · 瓷砖横缝",((x0+x1)/2,-5.107,z),
                      (x1-x0,.008,.009),joint)
    x = -6.30
    for a,b,c,e in gaps:
        panel(x,a,.118,3.142)
        panel(a,b,.118,c)
        panel(a,b,e,3.142)
        x = b
    panel(x,6.30,.118,3.142)
    for x0,x1,_,_ in (gaps[0],gaps[2]):
        _store_door(f,(x0+x1)/2,x1-x0)
    f.box("附房 · 条窗阴影",(-1.28,-4.952,2.0775),(4.22,.046,.827),"#394849")
    for z in (1.681,2.465):
        f.box("附房 · 条窗框",(-1.28,-5.014,z),(4.22,.095,.038),"#6F7778")
    for j in range(29):
        x = -3.36+j*4.16/28
        f.box("附房 · 条窗护栅",(x,-5.072,2.073),(.025,.032,.771),"#767A79")
    f.box("附房 · 设备暗箱",(2.217,-5.19,2.224),(.433,.16,.466),"#59605F")
    f.box("附房 · 箱体挡雨盖",(2.217,-5.212,2.49),(.564,.266,.067),"#8A8D87")
    f.tube("附房 · 明装线管",(2.217,-5.144,2.49),(2.217,-5.144,2.87),.019,"#6F7775")
    f.tube("附房 · 明装线管",(-5.95,-5.144,2.87),(5.72,-5.144,2.87),.019,"#6F7775")
    # The visible right side repeats only the ceramic finish and drainage.
    # The small photograph gives no reliable pattern of side openings.
    for j in range(1,21):
        f.box("附房 · 山墙横缝", (6.303,0,.118+j*.15), (.007,d,.009),joint)
    for j in range(1,68):
        f.box("附房 · 山墙竖缝", (6.309,-5.10+j*.15,1.63), (.007,.009,3.024),joint)
    f.box("附房 · 平屋面",(0,0,3.232),(w+.18,d+.15,.18),"#B8B8AE")
    f.box("附房 · 金属挑檐",(0,-5.645,3.132),(13.002,1.076,.096),"#BBC0BE")
    f.box("附房 · 挑檐折边",(0,-6.204,3.117),(13.026,.051,.163),"#727E80")
    for j in range(8):
        x = -6.077+j*12.154/7
        f.box("附房 · 檐底挑梁",(x,-5.64,3.049),(.058,1.079,.079),"#646D6E")
        f.beam("附房 · 檐下斜撑",(x,-5.114,2.649),(x,-5.963,3.049),.043,.045,"#697575")
    for side in (-1,1):
        x = side*6.455
        f.tube("附房 · 落水管",(x,-4.761,.138),(x,-4.761,3.205),.061,"#BDC0B9")
        f.tube("附房 · 管顶转角",(x,-4.761,3.205),(side*6.338,-4.761,3.205),.063,"#B5B7B1")
        for z in (.612,2.677):
            f.box("附房 · 管卡",(side*6.389,-4.761,z),(.16,.155,.035),"#858D88")
    for j in range(9):
        x = -6.17+1.5425*j
        f.tube("附房 · 屋面栏柱",(x,-5.019,3.32),(x,-5.019,4.242),.026,"#D4D7D2")
    for z in (3.59,3.891,4.233):
        f.tube("附房 · 屋面横栏",(-6.21,-5.019,z),(6.21,-5.019,z),.024,"#E1E1DA")
    for x in (-2.765,-1.411):
        f.box("附房 · 水箱支座",(x,-4.133,3.413),(.194,.79,.182),"#828D91")
    f.tube("附房 · 卧式屋顶水箱",(-3.156,-4.133,3.982),(-1.02,-4.133,3.982),
           .518,"#E2E4E2",20)
    for x in (-3.068,-1.124):
        f.tube("附房 · 水箱包带",(x-.041,-4.133,3.982),(x+.041,-4.133,3.982),
               .532,"#B2BFC1",20)
    f.tube("附房 · 水箱顶盖",(-2.02,-4.133,4.472),(-2.02,-4.133,4.57),.118,"#ADB6B3")
    f.tube("附房 · 水管",(-1.02,-4.133,3.765),(-.788,-4.133,3.765),.031,"#8F9D9C")
    f.tube("附房 · 水管",(-.788,-4.133,3.765),(-.788,-4.133,3.322),.031,"#8F9D9C")
    # The survey shows a continuous apron, and a drain under the right
    # door. Leave an actual opening in the apron so the bars are readable.
    for left,right,front,back in [(-6.45,6.45,-5.50,-5.16),
                                  (-6.45,3.114,-5.762,-5.50),
                                  (5.258,6.45,-5.762,-5.50),
                                  (-6.45,6.45,-6.65,-5.762)]:
        f.box("附房 · 檐下散水",((left+right)/2,(front+back)/2,-.028),
              (right-left,back-front,.252),"#8D9690")
    f.box("附房 · 沟槽内衬",(4.186,-5.631,-.026),(2.144,.262,.192),"#595B58")
    for j in range(26):
        f.box("附房 · 地沟格栅",(3.164+j*.0818,-5.631,.084),
              (.053,.262,.028),"#8C9392")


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
