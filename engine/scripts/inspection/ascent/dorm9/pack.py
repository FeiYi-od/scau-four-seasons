# SPDX-License-Identifier: MIT
"""Compile world contacts and the original 305 walkthrough from the R60/R79 rigid frame."""
from argparse import ArgumentParser
from hashlib import sha256
import json
import math
from pathlib import Path

X,Z,BASE=921.39,456.65,-8.0527
A=math.atan2(.543,46.5)
C,S=math.cos(A),math.sin(A)
H,P=3.15,3.875
DOOR,CORE=-2.5*P,-4.5*P
PACKET="2453a7fddad97d62d4b391f0840260b732b716273362ff3258749975704825bb"


def xyz(x,y,z):
    return [round(v,6) for v in (X+C*x-S*y,BASE+z,Z-S*x-C*y)]


def route(src):
    if src["collection"]!="R60 · 泰山公寓" or src["id"]!="dorm":
        raise ValueError("Unexpected dorm source")
    def convert(p,eye=0):
        return [round(p[0],6),round(p[2]-2.995+BASE-eye,6),round(-p[1],6)]
    points=[convert(t,1.6) for t in src["walk"]]
    if len(points)!=117 or math.dist(points[33],xyz(DOOR,-12.40,0))>.0001:
        raise ValueError("Check R60 to R79 datum")
    cameras=[dict(name=c["name"],eye=convert(c["eye"]),target=convert(c["at"]),lens=c["lens"])
             for c in src["cameras"]]
    cores={}
    for name,sign in [("west",1),("east",-1)]:
        def point(x,y,z):
            return xyz((CORE+x)*sign,y*sign,z)
        route=[point(.844,-.241,0)]
        for f in range(7):
            z=f*H
            if f:
                route.append(point(.844,-2.061,z))
            route.extend(point(.844,-2.875-k*.285,z+H*k/18) for k in range(10))
            route.extend(point(x,-6.301,z+H/2) for x in (.819,.0,-.819))
            route.extend(point(-.844,-5.44+k*.285,z+H*(9+k)/18) for k in range(10))
            route.append(point(-.844,-2.091,z+H))
        cores[name]=route
    return dict(points=points,cameras=cameras,cores=cores,packet=PACKET,base=BASE,sourceHeight=2.995,
                note="泰九三楼示范四人间。305 是 R60 作者叙事编号。")


def pack(path):
    rows=[]
    def put(key,name,p,**kw):
        rows.append(dict(id='dorm9.'+key,name=name,p=p,**kw))
    def box(key,name,x1,x2,y1,y2,z1,z2,yaw=0.,slope=0.):
        size=[round(x2-x1,6),round(z2-z1,6),round((y2-y1)/math.cos(slope),6)]
        if min(size)<=0:
            raise ValueError(key)
        body=dict(mode='fixed',shape='box',size=size,friction=.75)
        if slope:
            body["rotation"]=[slope,A,0]
        put(key,name,xyz((x1+x2)/2,(y1+y2)/2,(z1+z2)/2),body=body,**({} if slope else dict(yaw=A+yaw)))

    put("building","泰山九栋 · R79", [0,0,0],view=dict(kind="model",asset="dorm9"))
    # Point 0 straddles the surveyed apron: the road sample is 29 cm below it.
    # Point 1 is the first supported capsule on the same recorded path.
    for key,name,n,k in [("south","泰山九栋 · 紫荆路",1,29),("lobby","泰山九栋 · 架空层",37,39),
                          ("hall","泰九 · 三楼公廊",104,108),("room","泰九 · 305 四人间",110,113),
                          ("balcony","泰九 · 305 阳台",116,112)]:
        p=path["points"][n].copy()
        p[1]+=.02
        put(key,name,p,anchor=dict(target=path["points"][k],travel=True))

    box("base","架空层地坪",-23.25,23.25,-10.6,10.6,-.84,0)
    box("office","架空层服务处",-7.825,7.825,-9.90,-2.61,0,2.94)
    box("notice","入口公告栏",DOOR-5.4,DOOR-2.58,-9.97,-9.69,0,2.07)
    for i in range(13):
        x=(i-6)*P
        for n,y in enumerate([-10.178,-5.58,-1.337,1.337,5.58,10.178]):
            box(f"post{i}.{n}","架空层方柱",x-.233,x+.233,y-.235,y+.235,0,H-.18)
    for i in (-1,1):
        x=DOOR+i*1.31
        box("pane"+str(i),"门厅玻璃",x-.30,x+.30,-9.81,-9.70,0,2.515)
        x=DOOR+i*.976
        box("leaf"+str(i),"入口开启玻璃扇",x-.04,x+.04,-9.755,-8.796,.021,2.493,-i*.023)
        x=DOOR+i*1.669
        box("pillar"+str(i),"雨棚立柱",x-.12,x+.12,-11.93,-11.67,0,2.824)
        x=DOOR+i*2.063
        box("rail"+str(i),"石阶栏杆",x-.038,x+.038,-13.43,-11.82,-.35,.72)
    box("canopy","门头雨棚",DOOR-2.44,DOOR+2.44,-12.56,-8.70,2.425,2.925)
    box("apron","门前平台",DOOR-2.27,DOOR+2.27,-12.417,-10.60,-.985,0)
    for i in range(3):
        y=-12.417-i*.343
        box("step"+str(i),"洗石台阶",DOOR-2.215,DOOR+2.215,y-.343,y,-.942,-.118*(i+1))
    # Original 102 flags share this continuously graded sub-base.
    slope=math.atan2(-.47268,23.515-13.448)
    mid=(-.363+.10968)/2
    box("path","紫荆路至门厅铺石",DOOR-1.802,DOOR+1.802,-23.515,-13.448,mid-.16,mid,slope=slope)

    for level in range(1,8):
        h=H*level
        prefix=f"f{level+1}."
        top=h+(.018 if level==7 else 0.)
        box(prefix+"hall","楼层公廊",-23.25,23.25,-2.875,2.875,top-.18,top)
        for sign in (-1,1):
            x=CORE*sign
            y0,y1=(-10.60,-2.875) if sign>0 else (2.875,10.60)
            for i,(a,b) in enumerate([(-23.25,x-1.8975),(x+1.8975,23.25)]):
                box(prefix+str(sign)+".wing"+str(i),"楼层侧翼",a,b,y0,y1,top-.18,top)
            if level<7:
                lo,hi=(-1.39,-1.187) if sign>0 else (1.187,1.39)
                openings=[(x-P/2,x+P/2)]
                if level==2 and sign>0:
                    openings.append((DOOR-.463,DOOR+.463))
                left=-23.25
                for i,(a,b) in enumerate(sorted(openings)+[(23.25,23.25)]):
                    box(prefix+str(sign)+".front"+str(i),"公寓门廊与双窗",left,a,lo,hi,h,h+H-.18)
                    left=b
            wall=sign*23.25
            box(prefix+"end"+str(sign),"公廊护栏",wall-.135,wall+.135,-1.208,1.208,h,h+1.206)

    for sign in [1,-1]:
        key="west." if sign==1 else "east."
        def local(name,title,x0,x1,y0,y1,z0,z1):
            if sign<0:
                x0,x1,y0,y1=-x1,-x0,-y1,-y0
            box(key+name,title,CORE*sign+x0,CORE*sign+x1,y0,y1,z0,z1)
        for side in [-1,1]:
            x=side*P/2
            local("wall"+str(side),"梯间侧墙",x-.084,x+.084,-10.60,-1.23,0,7*H+2.68)
        local("window","楼梯竖窗",-P/2,P/2,-10.60,-10.35,0,7*H+2.69)
        for f in range(7):
            h=f*H
            name=f"f{f+1}."
            local(name+"turn","折返平台",-1.8875,1.8875,-10.6,-5.44,h+H/2-.20,h+H/2)
            for j,x in enumerate([.872,-.872]):
                for i in range(9):
                    z=h+H/18*(9*j+i+1)
                    y=-2.875-.285*(i if j==0 else 8-i)
                    local(name+f"run{j}.t{i}","洗石踏步",x-.812,x+.812,y-.2875,y+.0025,z-.197,z)
                # Close the two slender rail lines up to the sloping handhold.
                # Leave the space above, below and beyond the runs open.
                for side in (-1,1):
                    u=sign*(CORE+x+side*.771)
                    v0,v1=sorted([-5.44*sign,-2.875*sign])
                    z0=h+H*(.25+j*.5)
                    slope=math.atan2(sign*(1 if j else -1)*H/2,2.565)
                    height=.973*math.cos(slope)
                    y=z0+.445
                    box(key+name+f"run{j}.rail{side}","梯段扶手",u-.023,u+.023,
                        v0,v1,y-height*.5,y+height*.5,slope=slope)
        local("roofdoor","原封闭梯房门",-P/2,P/2,-1.73,-1.445,7*H,7*H+2.59)
        local("hood","梯房顶盖",-2.20,2.20,-10.893,-1.307,7*H+2.589,7*H+2.827)

    def room(key,title,x1,x2,y1,y2,z1,z2):
        box("room."+key,title,DOOR+x1,DOOR+x2,y1,y2,2*H+z1,2*H+z2)
    room("head","305 门楣",-.53,.53,-1.411,-1.19,2.1185,2.79)
    room("sill","305 入户条",-.52,.52,-1.405,-1.209,0,.012)
    room("leaf","305 开启宿舍门",-.54,-.439,-2.232,-1.30,.016,2.121)
    room("handle","305 把手",-.60,-.393,-2.151,-1.98,.94,1.105)
    room("glass","305 阳台门扇",-.475,-.38,-8.602,-7.723,.015,2.196)
    room("balhead","305 阳台门楣",-.476,.495,-7.82,-7.64,2.202,2.79)
    room("balsill","305 阳台门槛",-.476,.495,-7.81,-7.625,0,.0285)
    room("rail","305 前栏板",-P/2,P/2,-10.60,-10.40,0,1.18)
    room("wash","卫浴隔间",-P/2,-.59,-10.40,-7.79,0,2.84)
    room("sink","洗漱台",1.11,1.82,-9.86,-7.94,0,.86)
    for sign in [-1,1]:
        x=sign*P/2
        room("side"+str(sign),"305 侧墙",x-.084,x+.084,-10.60,-1.23,0,2.966)
        lo,hi=(-P/2,-.429) if sign<0 else (.442,P/2)
        room("pane"+str(sign),"盥洗区窗框与玻璃",lo,hi,-7.821,-7.61,0,2.78)
        lo,hi=(-1.818,-.746) if sign<0 else (.746,1.818)
        room("beds"+str(sign),"两套上床下桌",lo,hi,-6.575,-1.968,0,2.622)
    room("case","行李箱",-1.514,-.773,-1.702,-1.438,0,.621)
    room("rack","运动鞋架",.91,1.63,-1.762,-1.455,0,.925)
    for i,(x,y) in enumerate([(-.615,-5.925),(.719,-5.114),(-.647,-3.395),(.732,-2.584)]):
        room("chair"+str(i+1),"原作者座椅",x-.21,x+.21,y-.203,y+.203,0,.45)
    return dict(schema=1,map="campus",id="campus.dorm9",requires=["campus.world"],
        title="泰山九栋 · 305 示范四人间",models=dict(dorm9="models/dorm9.glb.gz"),entities=rows)


def build(raw,study):
    data=(raw/"meta.json").read_bytes()
    path=route(json.loads(data))
    path["sourceSha256"]=sha256(data).hexdigest()
    for file,content in [("pack.json",pack(path)),("path.json",path)]:
        with (study/file).open("x") as out:
            json.dump(content,out,ensure_ascii=False,separators=(",",":"),allow_nan=False)


if __name__=="__main__":
    cli=ArgumentParser(description=__doc__)
    cli.add_argument("source",type=Path)
    cli.add_argument("study",type=Path)
    args=cli.parse_args()
    build(args.source,args.study)
