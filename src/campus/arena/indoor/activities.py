# SPDX-License-Identifier: GPL-3.0-only
"""Variable teaching fit-outs and public spaces. Installed locations below are estimates."""
from math import pi, sin, cos, copysign
from random import Random

from kit import Parts
from training import gym_room


def inventory(lib, web):
    c = lib["cycle"] = Parts("cycle", web)
    for x in (-.51,.51):
        c.rod("rubber", (x,-.294,.045), (x,.294,.045), .045)
        c.rod("iron", (x,0,.066), (.038,0,.312), .043)
    c.rod("night", (.318,-.048,.336), (.318,.048,.336), .276)
    c.rod("flame", (.318,-.054,.336), (.318,.054,.336), .232)
    c.rod("rubber", (.318,-.057,.336), (.318,.057,.336), .192)
    for s in (-1,1):
        c.rod("iron", (.456,.074*s,.112), (.319,.074*s,.893), .034)
        c.rod("aluminium", (.311,.074*s,.863), (-.225,.074*s,.712), .026)
        c.rod("night", (.264,s*.235,1.031), (.373,s*.235,1.112), .023)
    c.rod("aluminium", (0,0,.334), (-.313,0,.947), .036)
    c.box("night", -.291,0,.961,.278,.196,.072)
    c.rod("aluminium", (.328,0,.79), (.267,0,1.043), .03)
    c.rod("night", (.255,-.241,1.039), (.255,.241,1.039), .025)
    c.box("black", .306,0,1.063,.078,.159,.124)
    c.box("signal", .265,0,1.075,.008,.128,.056)
    c.rod("pipe", (-.025,-.092,.327), (-.025,.092,.327), .102)
    c = lib["treadmill"] = Parts("treadmill", web)
    c.box("iron",0,0,.144,1.904,.821,.232)
    c.box("rubber",0,0,.262,1.868,.684,.023)
    for side in (-1,1):
        c.box("aluminium",0,side*.398,.26,1.912,.069,.055)
        c.rod("iron",(.638,side*.393,.202),(.55,side*.393,1.336),.05)
        c.rod("rubber",(.556,side*.388,1.19),(.08,side*.388,1.123),.043)
    c.box("night",.576,0,1.357,.196,.93,.2)
    c.box("signal",.474,0,1.36,.009,.39,.1)
    c.box("iron",.72,0,.296,.372,.86,.21)

    c = lib["cue.table"] = Parts("cue.table",web)
    c.box("rubber",0,0,.629,2.81,1.534,.292)
    c.box("grass",0,0,.786,2.58,1.315,.026)
    for s in (-1,1):
        for p in (-1,1):
            c.box("oak", s*1.05, p*.515,.253,.208,.208,.506)
            c.box("iron", s*1.05, p*.515,.034,.226,.226,.068)
            c.box("teal", p*.64,s*.666,.816,1.131,.069,.041)
            c.box("oak", p*.64,s*.726,.816,1.168,.085,.059)
        c.box("teal", s*1.299,0,.816,.065,1.142,.041)
        c.box("oak", s*1.37,0,.816,.093,1.168,.059)
        for k in (-1,0,1):
            x = k*1.264
            c.rod("gold",(x,s*.641,.775),(x,s*.641,.819),.091)
            c.rod("black",(x,s*.641,.818),(x,s*.641,.848),.078)
        for j in range(1,8):
            if j!=4:
                c.box("chalk",j*.3175-1.27,s*.721,.848,.016,.016,.006,pi/4)
    c = lib["class.mat"] = Parts("class.mat",web)
    c.box("court",0,0,.014,1.845,.759,.028)
    for s in (-1,1):
        c.box("mint",.794*s,0,.029,.031,.733,.004)
    c.rod("grass",(-.799,-.375,.064),(-.799,.375,.064),.061)
    c = lib["stool"] = Parts("stool", web)
    c.rod("oak",(0,0,.706),(0,0,.756),.419)
    c.rod("iron",(0,0,0),(0,0,.715),.057)
    c.rod("iron",(0,0,0),(0,0,.038),.286)
    for s in (-1,1):
        c.rod("panel",(.676*s,0,.39),(.676*s,0,.461),.18)
        for x in (-.126,.126):
            for y in (-.108,.108):
                c.rod("iron",(.676*s+x,y,.399),(.676*s+x*1.22,y*1.22,.016),.021)
    c.rod("porcelain",(.121,0,.756),(.121,0,.894),.055)
    c.rod("teal",(.121,0,.875),(.121,0,.912),.059)


def studio(c):
    """A single multipurpose room, with a traverse wall and a cardio zone."""
    gym_room(c,15.44,28.52,5.87,"体 能 训 练","slate","plaster")
    c.box("rubber",0,-5.13,.017,12.23,13.73,.034)
    c.border("gold",0,-5.13,12.23,13.73,.04,.061)
    for i in range(4):
        for j in range(3):
            if j==1 and i==1:
                c.layer("active-bike")
            c.use("cycle",(j-1)*2.71,(i-1)*1.91-4,.038)
            c.layer("building")
    for i in range(6):
        c.use("treadmill",(i-2.5)*1.79,-9.86,.038,-pi/2)
        c.use("locker",5.89,-6.34+i*.454,.034, -pi/2)
    for j in range(-4,5):
        c.line("grout",(-5.83,-5.2+j*1.49),(5.83,-5.2+j*1.49),.039,.016,True)
    c.line("gold",(-6.79,3.571),(6.79,3.571),.008,.075)
    # Bolt grid and asymmetrical volumes at the far end of the same training room.
    c.box("night",0,12.81,2.637,13.15,1.74,5.274)
    c.box("rubber",0,9.54,.097,13.24,5.53,.194)
    for k in range(-3,4):
        c.box("lapis" if k%2 else "hardcourt",k*1.878,9.449,.186,1.857,5.173,.086)
    rng = Random(16)
    for i in range(10):
        with c.at((i-4.5)*1.293,11.817,0):
            c.box(("porcelain","plaster","pale","tile")[i%4],0,0,2.723,1.286,.193,4.998)
            for j in range(10):
                for k in (-1,0,1):
                    x,z = k*.372,.447+j*.461
                    if rng.random()<.55:
                        c.rod("iron",(x,-.106,z),(x,-.096,z),.013,True)
                        continue
                    tint = rng.choice(("gold","flame","lapis","avocado","rubber","lacquer","teal"))
                    r = rng.uniform(.055,.146)
                    c.rod(tint,(x,-.088,z),(x+.021,-.161,z+.021),r)
                    c.rod("iron",(x,-.157,z),(x,-.184,z),.011,True)
            if i in (1,4,6,8):
                h = rng.uniform(1.2,3.7)
                base = [(-.516,-.12,h-.162),(.49,-.12,h-.343),(.069,-.12,h+.416)]
                for j in range(3):
                    c.face("flame" if i%3 else "night",base[j-1],base[j],(0,-.41,h+.09))
    c.box("teal",0,11.67,4.98,12.95,.183,.505)
    c.sign("chalk","S  C  A  U      /      攀 岩  练 习",0,11.551,4.972,6.235,.311)


def classes(c):
    """Alternative layouts occupy the same volume and never appear together."""
    gym_room(c,15.44,28.52,4.524,"综 合 教 学","maple","porcelain")
    for j in range(4):
        c.box("window",7.397,(j-1.5)*5.15,1.48,.071,5.11,2.45)
        c.rod("oak",(7.208,(j-2)*5.15,1.099),(7.208,(j-1)*5.15,1.099),.041)
    for j in range(12):
        c.use("locker",-6.41+j*.437,13.78,0)
    c.layer("mats")
    for x in (-4.67,-1.55,1.55,4.67):
        for y in range(-10,11,2):
            if y==0:
                continue
            c.use("class.mat",x,y,0)
    c.box("teal",0,0,.016,2.13,.983,.032)
    c.layer("tatami")
    for x in range(-6,6):
        for y in range(-6,6):
            c.box("hardcourt" if max(abs(x+.5),abs(y+.5))<4 else "lacquer",
                  x+.5,y+.5,.035,.989,.989,.07)
    c.layer("floor")
    c.border("teal",0,0,11.52,14.61,.013,.086)
    c.arc("teal",0,0,2.298,.015,width=.067)
    for s in (-1,1):
        for i in range(9):
            c.box("chalk",s*4.457,(i-4)*1.434,.008,1.15,.064,.014)
    c.layer("run")
    for x in range(-3,4):
        c.line("teal",(x*1.925,-10),(x*1.925,10),.014,.065)
    for y in (-10,0,10):
        c.line("lacquer",(-5.79,y),(5.79,y),.014,.088)
        for j in (-3,-2,-1,0,1,2,3):
            c.rod("flame",(j*1.925,y,.017),(j*1.925,y,.264),.069)
    c.layer("tables")
    for i in range(-2,3):
        for s in (-1,1):
            if i==0 and s<0:
                continue
            c.use("cue.table",3.295*s,i*5.318,0)
            c.use("light.strip",3.295*s,i*5.318,2.792)
            for k in (-1,1):
                c.rod("iron",(3.295*s+k*.58,i*5.318,2.79),(3.295*s+k*.58,i*5.318,4.5),.013)
    c.use("cue.table",-3.295,0,0)


def coffee(c):
    # West of the standard pool, within the angled footprint.
    c.box("terrazzo",0,0,-.077,7.45,18.66,.154)
    c.box("porcelain",0,0,4.291,7.45,18.66,.192)
    for s in (-1,1):
        with c.at(s*3.681,0,0,-s*pi/2):
            c.glazing(0,0,0,18.53,4.23,"sky" if s<0 else "window")
            for i in range(-1,2):
                c.box("porcelain",6.25*i,-.07,2.124,.48,.326,4.248)
                c.use("light.strip",i*6.22,-2.18,3.648)
        with c.at(0,9.24*s,0,0 if s>0 else pi):
            c.box("tile",0,0,2.109,7.44,.148,4.218)
            c.use("door.pair",-1.88,-.145,0)
    for i in range(34):
        c.box("oak",0,(i-16.5)*.541,4.041,7.301,.097,.286)
    for i in range(5):
        c.use("stool",-2,(i-2)*3.07,0,pi/2)
    c.box("oak",3.071,1,1.894,.671,9.078,3.788)
    c.box("tile",2.67,1,1.992,.281,8.026,2.903)
    c.box("teal",2.488,1,2.862,.103,6.212,.968)
    c.sign("chalk","休 闲 吧    /    C A F É",2.417,1,2.857,4.719,.469,-pi/2)
    for j in range(2):
        c.box("oak",2.38,1,1.369+j*.46,.414,7.63,.058)
        for i in range(27):
            z = 1.398+j*.46
            c.rod(("chalk","honey","poolblue","lacquer")[i%4],
                  (2.351,i*.261-2.41,z),(2.351,i*.261-2.41,z+.228),.062)
    c.box("teal",1.071,1,.513,.693,8.666,1.026)
    c.box("deck",1.071,1,1.057,.866,8.794,.062)
    for i in range(47):
        c.box("court",.698,i*.182-3.17,.51,.05,.051,.961)
    for i in range(-2,3):
        y = 1+1.69*i
        c.rod("iron",(1.07,y,2.231),(1.07,y,4.15),.018)
        c.rod("teal",(1.07,y,2.19),(1.07,y,2.383),.182)
        c.rod("warm",(1.07,y,2.175),(1.07,y,2.193),.169)
    for i in range(7):
        c.use("locker",3.007,-7.129+i*.451,0,-pi/2)


def skatepark(c):
    # The pink concrete bowl has a shallow, rounded bank. Section heights,
    # planted islands and patterns are estimated from the Xu Mian photographs.
    n = 100 if c.web else 176
    angles = [j*2*pi/n for j in range(n)]
    def rim(a,offset=0,z=0):
        x = copysign(abs(cos(a))**.57,cos(a))
        y = copysign(abs(sin(a))**.65,sin(a))
        return (x*(8.62+offset),y*(2.894+offset)+.36*sin(3*a-.68),z)
    def join(inside,outside,mat):
        for j in range(n):
            if inside[j][1]>0 and abs(inside[j][0])<2.12:
                continue
            c.face(mat,inside[j-1],outside[j-1],outside[j],inside[j])
    prev = [rim(a) for a in angles]
    for j in range(n):
        c.face("coral",(0,0,0),prev[j-1],prev[j])
    steps = 6 if c.web else 14
    for k in range(1,steps+1):
        f = k/steps
        high = .719*(1-cos(f*pi/2))
        cur = [rim(a,1.21*f,high) for a in angles]
        join(prev,cur,"cement")
        prev=cur
    for width,z in [(1.256,.738),(1.578,.738),(1.596,.716),(1.596,-.051)]:
        cur = [rim(a,width,z) for a in angles]
        join(prev,cur,"cement")
        prev = cur
    c.box("coral",0,2.7,-.042,4.33,1.54,.084)
    for x,y,w,h in [(-4.49,.369,2.807,1.641),(3.74,-.561,3.191,1.72)]:
        def pt(a,r,z):
            k = r*(1+.167*cos(3*a+x)+.068*sin(4*a))
            return x+w*cos(a)*k,y+h*sin(a)*k,z
        prev = [pt(a,.53,.006) for a in angles]
        for j in range(n):
            c.face("berry",(x,y,.006),prev[j-1],prev[j])
        for r,mat in ((.545,"chalk"),(.975,"pink"),(.988,"chalk")):
            cur = [pt(a,r,.006) for a in angles]
            join(prev,cur,mat)
            prev=cur
        c.arc("coral",x,y,.351,.011,width=.033)
    rng = Random(34)
    for x,y in [(-8.6,4.9),(3.7,4.9),(-2.30,-5.67),(13,-.5)]:
        c.rod("cement",(x,y,-.05),(x,y,.682),1.26)
        c.rod("leaf",(x,y,.679),(x,y,.717),1.135)
        for j in range(61 if c.web else 211):
            a = j*2.399
            r = rng.uniform(.33,1.05)
            p,q=x+cos(a)*r,y+sin(a)*r
            b=a+rng.uniform(-1.35,1.35)
            c.face(("leaf","sprout","avocado")[j%3],(p-.046,q,.716),(p+.013,q+.047,.718),
                   (p+cos(b)*.16,q+sin(b)*.146,rng.uniform(.839,1.087)))
        c.rod("warm",(x,y,6.04),(x,y,6.128),.398)
        c.rod("porcelain",(x,y,6.13),(x,y,6.225),.454)
