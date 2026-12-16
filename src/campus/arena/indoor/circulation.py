# SPDX-License-Identifier: GPL-3.0-only
"""Shared openings, concourses, courtside access and walk surfaces, in campus metres.

The public plans identify the wings and floor uses. This circulation geometry is
a game interpretation. Coordinates include the R74 east-wing ground offset.
"""
from math import atan2, ceil, cos, pi, sin
from kit import Parts

GROUND, LOW = .08, -4.81
# The terrain of the east wing is 2.09 m higher than the main hall. This comes
# from the R74 terrain; the published section shows the two floors nearly level.
EAST = 2.09
B, ONE, TWO, MID, FOUR = (-4.87+EAST, .08+EAST, 6.13+EAST, 11.47, 14.92+EAST)
LOBBY_X, LOBBY_Y = 146.5, -519.88
EAST_X, EAST_Y = 218.4, -506.45
WEST_X, WEST_Y = 117.4, -499.04

# Coordinates are local to a room, in its unrotated frame. Each entry holds
# x,y, normal direction in quarter turns from north, clear width, wall depth,
# name as seen from inside and name as seen from the concourse.
OPENINGS = {
    "lobby": [
        (-8, 6.16, 0, 3.50, .51, "北门   /   返回校园", "北侧门厅"),
        (-8, -6.19, 2, 2.96, .75, "竞赛馆   /   ARENA", "北侧门厅"),
        (25.92, 2.28, 3, 3.14, .44, "篮球  ·  羽毛球  ·  东馆", "北侧门厅"),
        (-25.92, 2.28, 1, 3.14, .44, "树伞广场  ·  游泳馆", "北侧门厅"),
    ],
    "main": [(-3.5, 15.94, 0, 2.64, .71, "北侧门厅", "竞赛馆")],
    "hoops": [(-4, 33.95, 0, 2.84, .65, "北廊   /   东馆", "篮球训练馆")],
    "bird": [(-4, 33.95, 0, 2.84, .65, "四层连廊", "羽毛球训练馆")],
    "net": [(-16, 19.255, 0, 2.71, .71, "负一层连廊", "下层网球馆")],
    "upper": [(-16, 19.255, 0, 2.71, .71, "二层连廊", "上层网球馆")],
    "table": [(0, 14.26, 0, 2.67, .71, "一层连廊", "多功能训练室")],
    "gym": [(-7.72, 4.30, 1, 2.54, .71, "二层连廊", "体能训练室")],
    "class": [(0, 14.26, 0, 2.67, .71, "四层连廊", "综合教学室")],
    "pool": [(29.09, 5.9, 3, 2.82, .72, "游泳馆门厅", "标准池   /   50 m")],
    "short": [(15.16, 0, 3, 2.63, .72, "游泳馆门厅", "训练池   /   25 m")],
    "cafe": [(-1.88, 9.24, 0, 2.45, .63, "泳馆长廊", "泳馆休闲吧")],
}

# Control points are on the walk surfaces. Start an activity from inside the
# room only. One room can have multiple destinations, or no sport at all.
DESTINATIONS = {
    "main": (-3.5, 6.65), "lobby": (-8, 1.7), "hoops": (-4, 26.7), "bird": (-4, 28.45),
    "table": (0, 8.64), "gym": (-4.61, -.66), "class": (0, 8.19),
    "net": (-16, 13.71), "upper": (-16, 13.71), "pool": (27.08, 5.9),
    "short": (13.85, 0), "cafe": (-.32, 5.19), "skate": (0, .78),
}


def boundary(room, x, y, z=0):
    a, b, h, angle = room["origin"]
    u = angle*pi/180
    return [a+x*cos(u)-y*sin(u), b+x*sin(u)+y*cos(u), h+z+(EAST if room["wing"]=="EAST" else 0)]


def cut_layer(rows, x, y, turn, width, depth):
    """Split lintels and wall finishes only where the walkable doorway crosses."""
    result = []
    along = turn % 2
    mid, cross = (y, x) if along else (x, y)
    lo, hi = mid-width/2, mid+width/2
    for item in rows:
        if item[0]=="@" and item[2]=="door.pair":
            u,v = item[3:5]
            if along:
                u,v = v,u
            if abs(v-cross)<1 and abs(u-mid)<width/2+1.39:
                continue
        if item[0]!="b":
            result.append(item)
            continue
        _, mat, u, v, z, w, d, h, a = item
        if along:
            u, v = v, u
        flip = abs(sin(a))>.99
        if flip != bool(along):
            w,d = d,w
        bottom,top = z-h/2,z+h/2
        if (top<.06 or bottom>=2.88 or abs(cross-v)>depth+d*.5 or d>1.84 or
                u-w/2>=hi or u+w/2<=lo or abs(sin(2*a))>.001):
            result.append(item)
            continue
        def add(left,right,base,end):
            if right-left<.002 or end-base<.002:
                return
            p=(left+right)/2
            px,py,dx,dy=(v,p,d,right-left) if along else (p,v,right-left,d)
            result.append(["b",mat,px,py,(base+end)/2,dx,dy,end-base,0])
        add(u-w/2, min(lo,u+w/2), bottom, top)
        add(max(hi,u-w/2), u+w/2, bottom, top)
        add(max(u-w/2,lo),min(hi,u+w/2),2.88,top)
    return result


def trim(room, key, web):
    p = Parts(key, web)
    for x,y,turn,w,d,inside,outside in OPENINGS.get(key,[]):
        for label,rows in room["layers"].items():
            if label in ("building","fixed"):
                room["layers"][label]=cut_layer(rows,x,y,turn,w,d)
        with p.at(x,y,0,turn*pi/2):
            for side in (-1,1):
                p.box("iron", side*w/2, 0, 1.45, .123, .47, 2.90)
                p.box("aluminium", side*(w/2-.072), 0, 1.45, .023, .458, 2.9)
                p.box("gold",side*(w/2-.094),0,.52,.042,.463,1.026)
                # Door labels are readable from either side.
                p.box("teal", 0, side*.288, 2.607, w+.18, .135, .54)
                p.sign("chalk", inside if side<0 else outside,0,side*.366,2.617,
                       w-.17,.315,0 if side<0 else pi)
                p.box("warm", 0,side*.357,2.373,w,.024,.031)
            p.box("iron",0,0,2.73,w,.475,.34)
            p.box("inox",0,0,.012,w,.25,.019)
    if key=="main":
        for i in (-1,1):
            p.box("iron",-3.5+i*1.023,13.26,.542,.145,4.67,1.14)
            p.rod("aluminium",(-3.5+i*.97,10.99,1.124),(-3.5+i*.97,15.61,1.124),.046)
            p.box("gold",-3.5+i*.922,13.26,.034,.063,4.67,.038)
    if key=="lobby":
        p.box("sky",-8,6.18,1.18,3.45,.063,2.36)
        for side in (-1,1):
            p.box("iron",-8+side*.033,6.121,1.18,.064,.058,2.36)
            p.box("inox",-8+side*.208,6.05,1.09,.042,.06,.55)
            p.box("teal",-8+side*1.23,.03,.011,.06,11.79,.013)
        p.box("teal",0,-1.277,1.42,4.545,.20,1.33)
        p.box("oak",0,-1.206,.827,4.826,.58,.077)
        p.box("night",0,-1.136,1.515,4.23,.099,.956)
        p.sign("signal","趣味挑战    /    PLAY",0,-1.069,1.525,3.81,.421,pi)
        for i in (-1,0,1):
            p.box("gold",i*1.244,-1.046,.893,.483,.223,.079)
        p.box("iron",0,-1.277,.394,4.513,.347,.788)
    if key in OPENINGS:
        room["layers"]["access"]=p.group


def span(p, a, b, facing, z, tint, outdoor=False):
    """Wall / railing along an exposed edge of a union of corridor rectangles."""
    x,y = a
    u,v = b
    size = abs(x-u)+abs(y-v)
    if size<.01:
        return
    with p.at((x+u)*.5,(y+v)*.5,z,facing):
        if outdoor:
            p.rail((-size/2,0),(size/2,0),0)
            return
        p.box("porcelain",0,.079,1.708,size+.015,.151,3.416)
        p.box(tint,0,-.013,.559,size,.058,1.122)
        p.box("iron",0,-.044,.067,size,.051,.132)
        p.box("oak",0,-.058,1.13,size,.095,.061)
        for i in range(ceil(size/5.7)):
            w = size/ceil(size/5.7)
            c = -size/2+(i+.5)*w
            if w>2.25:
                p.glazing(c,-.007,1.44,w-.47,1.56,"sky" if i%3!=1 else "window",1.4)
            p.box("plaster",c-w/2,-.047,1.669,.204,.19,3.322)


def gallery(web):
    decks, flights, chunks, signs = [], [], {}, []
    def piece(name):
        return chunks.setdefault(name, Parts(name,web))

    def deck(label, floor, h, areas, gaps, tint="teal", outdoor=False, low=False):
        """Areas are wall faces. A gap is (x1,y1,x2,y2) on that perimeter."""
        name = label+" · "+floor
        p = piece(name)
        decks.append(dict(name=label, level=floor, z=h, rects=areas, outdoor=outdoor))
        xs,ys=set(),set()
        for x,y,u,v in areas+gaps:
            xs.update([x,u])
            ys.update([y,v])
        xs,ys=sorted(xs),sorted(ys)
        cells={(i,j) for i,x in enumerate(xs[:-1]) for j,y in enumerate(ys[:-1])
               if any(x>=x1 and xs[i+1]<=x2 and y>=y1 and ys[j+1]<=y2 for x1,y1,x2,y2 in areas)}
        height = 3.03 if low else 3.37
        edges={}
        for i,j in sorted(cells):
            x,u,y,v=xs[i],xs[i+1],ys[j],ys[j+1]
            p.box("terrazzo" if not outdoor else "stone",(x+u)/2,(y+v)/2,h-.065,u-x,v-y,.13)
            if not outdoor:
                p.box("plaster",(x+u)/2,(y+v)/2,h+height+.06,u-x,v-y,.12)
            for k,(di,dj) in enumerate(((0,1),(-1,0),(0,-1),(1,0))):
                if (i+di,j+dj) in cells:
                    continue
                a,b,c,d=((x,v,u,v),(x,y,x,v),(x,y,u,y),(u,y,u,v))[k]
                if any(r<=a and s<=b and t>=c and w>=d for r,s,t,w in gaps):
                    continue
                edges.setdefault((k,a if di else b),[]).append((b,d) if di else (a,c))
        for (k,fixed),seq in edges.items():
            runs=[]
            for a,b in sorted(seq):
                if runs and runs[-1][1]==a:
                    runs[-1]=(runs[-1][0],b)
                else:
                    runs.append((a,b))
            for a,b in runs:
                span(p,(fixed,a) if k%2 else (a,fixed),(fixed,b) if k%2 else (b,fixed),k*pi/2,h,tint,outdoor)
        for x,y,u,v in areas:
            wide = u-x>=v-y
            length=max(u-x,v-y)
            n=max(1,round(length/4.5))
            for i in range(n):
                m=(i+.5)/n-.5
                a,b=(x+u)/2+(u-x)*m*wide,(y+v)/2+(v-y)*m*(not wide)
                if outdoor:
                    if length>15 and i%2==0:
                        p.rod("iron",(a,b+1.67,h),(a,b+1.67,h+3.31),.065)
                        p.rod("warm",(a,b+1.67,h+3.2),(a,b+1.67,h+3.58),.153)
                else:
                    p.box("porcelain",a,b,h+height-.067,2.83 if wide else .48,.48 if wide else 2.83,.134)
                    p.box("led",a,b,h+height-.143,2.34 if wide else .28,.28 if wide else 2.34,.021)
                    if length>6:
                        p.box("iron",a,b,h+height-.181,.051 if wide else 3.81,3.81 if wide else .051,.061)
            if length>=4:
                p.box(tint,(x+u)/2,(y+v)/2,h+.009,length if wide else .093,.093 if wide else length,.012)
                for end in (-1,1):
                    p.box("honey",(x+u)/2+(0 if wide else 1.16*end),(y+v)/2+(1.16*end if wide else 0),
                          h+.009,length if wide else .032,.032 if wide else length,.011)
        return p

    def board(label,x,y,h,angle,front,back=None,w=3.32):
        signs.append([label,x,y,h,angle,front,back,w])

    def stair(label,floor,x,y,u,v,z,top,width,solid=True):
        run=abs(u-x)+abs(v-y)
        steps=ceil(abs(top-z)/.176)
        angle=atan2(v-y,u-x)
        p=piece(label+" · "+floor)
        flights.append(dict(name=label,level=floor,a=[x,y,z],b=[u,v,top],width=width,steps=steps))
        with p.at(x,y,z,angle):
            for i in range(steps):
                s=run/steps
                high=(top-z)*(i+1)/steps
                p.box("terrazzo",(i+.5)*s,0,high-.095,s+.002,width,.19)
                p.box("iron",i*s+.037,0,high+.007,.065,width,.014)
                for side in (-1,1):
                    p.box("gold",(i+.5)*s,side*(width/2-.191),high+.012,s,.07,.012)
            for side in (-1,1):
                a=side*(width/2-.041)
                for dz in (.51,1.01):
                    p.rod("aluminium",(0,a,dz),(run,a,top-z+dz),.041)
                for i in range(0,steps+1,2):
                    f=i/steps
                    p.rod("iron",(run*f,a,(top-z)*f),(run*f,a,(top-z)*f+1.01),.024)
                if solid:
                    p.face("teal",(0,a,0),(run,a,top-z),(run,a,top-z+.44),(0,a,.44))

    # North foyer, the vomitory under the fixed bank, and the training gallery.
    deck("入场通道","1F",GROUND,[(145.04,-531.96,147.96,-528.35)],
         [(145.04,-531.96,147.96,-531.96),(145.04,-528.35,147.96,-528.35)],"teal",low=True)
    deck("北侧连廊","1F",GROUND,
         [(180.42,-522.04,186.91,-517.72),(182.59,-517.72,186.91,-504.29),
          (186.91,-508.61,208.25,-504.29),(198.65,-509.72,202.45,-507.11)],
         [(180.42,-521.45,180.42,-518.31),(199.13,-509.72,201.97,-509.72),
          (208.25,-508.43,208.25,-504.47)])
    board("北侧连廊",181.91,LOBBY_Y,GROUND,-pi/2,"篮球训练馆   ↰   东馆","北侧门厅   ↑")
    board("北侧连廊",184.75,-512.48,GROUND,0,"篮球训练馆   →    东馆","北侧门厅   →")
    board("北侧连廊",196.8,EAST_Y,GROUND,-pi/2,"篮球   →    东馆   ↑","北侧门厅   ↑")
    stair("东馆连接梯","1F",208.25,EAST_Y,214.25,EAST_Y,GROUND,ONE,3.96)
    for side in (-1,1):
        piece("东馆连接梯 · 1F").box("porcelain",211.25,EAST_Y+side*2.06,2.81,6.02,.16,5.72)
    piece("东馆连接梯 · 1F").box("plaster",211.25,EAST_Y,5.67,6.17,4.23,.19)
    piece("东馆连接梯 · 1F").box("led",211.25,EAST_Y,5.48,3.5,.28,.037)
    # A single, double-return stair stack serves the training galleries.
    # MID corresponds to the lower of the staggered fourth-floor thresholds.
    landings=[
        (B,"B1","下层网球馆"),(ONE,"1F","多功能训练室"),(TWO,"2F","体能  ·  上层网球馆"),
        (MID,"4F 西","羽毛球训练馆"),(FOUR,"4F 东","综合教学室"),
    ]
    # Enclose the stairwell continuously between the staggered landings.
    # The middle partition stops at each return, leaving its full width clear.
    shell=piece("东馆楼梯 · 竖井")
    H=FOUR+3.42-B
    for x in (214.627,221.914):
        shell.box("plaster",x,-515.42,B+H/2,.16,7,H)
        for i in range(5):
            with shell.at(x,-515.42,B+.673+i*4.69,pi/2 if x<218 else -pi/2):
                shell.glazing(0,-.117,0,6.26,3.54,"sky",1.34)
    shell.box("porcelain",218.265,-515.41,B+H/2,.282,6.95,H)
    shell.box("plaster",218.26,-522.24,B+H/2,7.39,.169,H)
    shell.box("porcelain",218.26,-517.05,FOUR+3.46,7.39,10.33,.177)
    shell.box("terrazzo",218.26,-517.05,B-.08,7.39,10.33,.16)
    for i in range(len(landings)-1):
        lo,hi=landings[i][0],landings[i+1][0]
        for x in (216.385,220.145):
            shell.box("led",x,-515.53,(lo+hi)/2+2.546,.31,2.65,.071)
        if hi-lo>3.43:
            shell.box("plaster",218.26,-511.82,(lo+hi+3.42)/2,7.85,.172,hi-lo-3.42)
    for x in (214.63,221.91):
        shell.box("plaster",x,-520.52,B+H/2,.16,3.2,H)
    for i,(z,level,title) in enumerate(landings):
        rects=[(214.25,-511.92,222.3,-502.35)]
        gaps=[]
        if i>0:
            gaps.append((214.72,-511.92,218.05,-511.92))
        if i<len(landings)-1:
            gaps.append((218.48,-511.92,221.81,-511.92))
        if i in (0,2):
            rects.extend([(222.3,-506.79,248.52,-502.35),(244.04,-506.865,248.28,-504.47)])
            gaps.append((244.805,-506.865,247.515,-506.865))
        if i==2:
            rects.extend([(220.14,-508.3,223.51,-504.65),(222.04,-526.25,223.51,-508.3)])
            gaps.append((223.51,-525.38,223.51,-522.84))
        if i in (1,4):
            rects.extend([(222.3,-511.92,235.39,-502.35),(228.95,-514.15,233.51,-509.99)])
            gaps.append((229.895,-514.15,232.565,-514.15))
        if i==1:
            gaps.append((214.25,-508.43,214.25,-504.47))
        if i==3:
            rects.extend([(198.46,-508.61,214.25,-504.29),(198.46,-509.72,202.64,-507.21)])
            gaps.append((199.13,-509.72,201.97,-509.72))
        p=deck("东馆连廊",level,z,rects,gaps,"teal" if i%2 else "poolblue",low=i==2)
        # At a split floor, the letter identifies the hallway, not a new room.
        board("东馆连廊",218.25,-510.74,z,pi,
              ("↓ 下楼" if i else "B1") + ("      上楼 ↑" if i<4 else "     4F"),
              ("←  " if i==3 else "→  ")+title,5.44)
        p.box("teal",218.24,-502.476,z+1.68,5.83,.12,2.11)
        p.sign("chalk",level+"   /   "+title,218.24,-502.551,z+1.698,5.33,.528)
        if i==1:
            board("东馆连廊",225.7,-507.71,z,-pi/2,"多功能训练室   →","北侧门厅   ↑")
        if i in (0,2):
            board("东馆连廊",234.49,-504.55,z,-pi/2,title+"   ↑","楼梯   ↑")
        if i<len(landings)-1:
            z2,level2,_=landings[i+1]
            zmid=(z+z2)/2
            stair("东馆楼梯",level+" → "+level2,220.145,-511.92,220.145,-518.92,z,zmid,3.33)
            stair("东馆楼梯",level+" → "+level2,216.385,-518.92,216.385,-511.92,zmid,z2,3.33)
            p=deck("楼梯转角",level+" · "+level2,zmid,[(214.72,-522.13,221.81,-518.92)],
                   [(214.72,-518.92,218.05,-518.92),(218.48,-518.92,221.81,-518.92)],
                   "teal",low=True)
            p.box("iron",218.26,-521.988,zmid+1.62,5.893,.174,1.28)
            p.sign("chalk",level2+"  →     /     ←  "+level,218.26,-521.883,zmid+1.64,5.15,.511,pi)
    # The north-side covered walk opens to the tree-canopy plaza.
    deck("西侧连廊","1F",GROUND,[(116.02,-522.04,128.58,-517.72),(116.02,-519,120.43,-501.44)],
         [(128.58,-521.45,128.58,-518.31),(116.02,-501.44,120.43,-501.44)],"poolblue")
    board("西侧连廊",124.35,LOBBY_Y,GROUND,pi/2,"树伞广场   ↱    泳馆","北侧门厅   ↑")
    deck("树伞步道","1F",.13,[(15.78,-501.44,120.43,-496.64),(39.94,-510.42,44.06,-501.38)],
         [(116.02,-501.44,120.43,-501.44),(16.15,-501.44,20.39,-501.44),
          (39.94,-510.42,44.06,-510.42)],"poolblue",outdoor=True)
    for x in (111,82,55,27):
        board("树伞步道",x,WEST_Y,.13,pi/2,"←  滑板     游泳馆  ↑" if x>42 else "游泳馆  ↑",
              "北侧门厅   ↑" if x>42 else "滑板   →    门厅   ↑")
    # In the R74 scene the bowl is an above-grade addition. Remove a short
    # segment of the bank to meet the north path at grade, without a step.
    stair("泳馆楼梯","B1 · 1F",18.27,-512.21,18.27,-501.44,LOW,.13,4.24)
    pool_stair=piece("泳馆楼梯 · B1 · 1F")
    for x in (16.098,20.449):
        pool_stair.box("tile",x,-506.83,-.86,.095,10.76,8.01)
        pool_stair.box("poolblue",x+(.065 if x<18 else -.065),-506.83,-1.86,.049,10.74,5.95)
    pool_stair.box("plaster",18.27,-506.83,3.13,4.47,10.92,.15)
    for y in (-503.0,-506.1,-509.2):
        pool_stair.box("led",18.27,y,3.024,2.93,.19,.053)
    pool_stair.box("poolblue",18.27,-512.16,.78,4.28,.16,4.84)
    deck("游泳馆门厅","B1",LOW,[(12.21,-518.64,24.51,-512.21),(18.22,-523.70,22.46,-518),
           (13.74,-515.64,16.15,-498.26),(-56,-502.42,16.15,-498.26),(-55.96,-504.36,-51.09,-502.42)],
         [(16.15,-512.21,20.39,-512.21),(12.21,-517.72,12.21,-514.90),
          (19.025,-523.70,21.655,-523.70),(-54.765,-504.36,-52.315,-504.36)],"poolblue")
    board("游泳馆门厅",18.27,-514.17,LOW,pi,"50 m 标准池   →    25 m   ↑","树伞广场   ↑",4.64)
    board("游泳馆门厅",14.92,-509.54,LOW,0,"休闲吧   ↰","游泳馆   ↑",2.15)
    for x in (2,-25,-47):
        board("游泳馆门厅",x,-500.34,LOW,pi/2,"休闲吧   ↑","泳馆门厅   ↑")
    for label,x,y,h,angle,front,back,w in signs:
        p=piece(label+" · 导视")
        with p.at(x,y,h,angle):
            p.box("night",0,0,2.705,w,.138,.539)
            p.box("gold",-w/2+.046,0,2.705,.089,.148,.539)
            p.box("warm",0,0,2.433,w,.161,.023)
            for side in (-1,1):
                if label=="树伞步道":
                    p.rod("iron",(side*(w/2-.03),0,0),(side*(w/2-.03),0,2.71),.047)
                else:
                    p.rod("iron",(side*(w/2-.29),0,2.942),(side*(w/2-.29),0,3.32),.024)
            p.sign("chalk",front,0,-.083,2.719,w-.31,.315)
            p.sign("chalk",back or front,0,.083,2.719,w-.31,.315,pi)
    return dict(decks=decks,stairs=flights,geometry={k:v.group for k,v in chunks.items()})


def connect(rooms,web):
    for key,room in rooms.items():
        trim(room,key,web)
        room["target"]=boundary(room,*DESTINATIONS[key])
        room["world"]=boundary(room,0,0)
        room["doors"]=[(x,y,q,w) for x,y,q,w,*_ in OPENINGS.get(key,[])]
    route=gallery(web)
    route["entry"]=[LOBBY_X,-517.44,.101]
    route["activity"]=[154.5,-522.11,.101]
    route["climb"]=boundary(rooms["gym"],-2.07,8.38)
    return route
