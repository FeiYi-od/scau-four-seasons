# SPDX-License-Identifier: GPL-3.0-only
"""Huize Pavilion, reconstruction from winter_24, six-column hypothesis.
Jingsi unchanged. See research/winter8 for the limits of the single-view fit.
"""
from architecture import Build,palette
from math import pi,sin,cos
palette.update({
 '朱漆亭柱':('A33621',.49,.01,'plaster'),
 '铁艺亭栏':('323E38',.49,.37,''),
 '仿木亭枋':('523521',.65,0,'plaster'),
 '绿漆梁':('2D5145',.49,.02,'plaster')})

def build_pavilion(white=False):
    n=6
    m=Build('静思亭' if white else '惠泽亭')
    P='走廊米白漆' if white else '朱漆亭柱'
    rail='走廊米白漆' if white else '铁艺亭栏'
    beam='乳白石漆' if white else '绿漆梁'
    r=2.29 if white else 2.026
    overhang=3.19 if white else 3.204
    eave=3.674 if white else 4.245
    rise=2.386 if white else 2.766
    m.g('多边台座与压顶')
    def a(i):return (i-.5)*2*pi/n+pi*.5+(0 if white else .21991)
    def radial(angle,radius,z):return (cos(angle)*radius,sin(angle)*radius,z)
    if white:
        for lo,hi,sz,col in [(-1.18,-.33,.244,'基座花岗石'),(-.33,.044,.257,'花岗岩铺地'),(.043,.155,.356,'浮雕石')]:
            m.skin([[radial(a(i),r+sz,j) for i in range(n)] for j in [lo,hi]],col,False,True,True)
    else:
        # Broad rectangular ashlar platform. The opposite flight meets the path.
        yaw=a(1.5)-pi
        def deck(u,v,z,w,d,h,mat):
            m.box(u*cos(yaw)-v*sin(yaw),u*sin(yaw)+v*cos(yaw),z,w,d,h,mat,yaw)
        m.g('石砌台身与压边',.004)
        deck(0,0,-.316,5.18,5.12,1.648,'基座花岗石')
        for side in [-1,1]:
            for j in range(10):
                q=(j-4.5)*.516
                face=m.rand.choice(['花岗岩铺地','花岗岩铺地','女儿墙收边','基座花岗石'])
                deck(side*2.604,q,.097,.054,.511,.819,face)
                deck(q,side*2.577,.097,.511,.051,.819,face)
        for j in range(9):
            for k in range(9):
                deck((j-4)*.594,(k-4)*.59,.56,.591,.587,.10,'花岗岩铺地')
        for j in range(3):
            h=.152*(3-j)
            deck(-2.838-.314*j,0,h*.5, .318,1.986,h,'花岗岩铺地')
            deck(-2.843-.314*j,0,h-.018,.329,2.007,.041,'带锈石')
        # Pale pier bases and sills rest on the same +0.61 m datum.
    lift=0. if white else .455
    for i in range(n):
        ca,sa=cos(a(i+.5)),sin(a(i+.5))
        pitch=pi/n
        half=r*sin(pitch);ap=r*cos(pitch)
        def pt(u,v,z):return (ca*v-sa*u,sa*v+ca*u,z)
        def bar(u,v,z,w,d,h,col):m.box(ca*v-sa*u,sa*v+ca*u,z,w,d,h,col,a(i+.5)+pi*.5)
        def cyl(z1,z2,r0,r1,col):m.rod(radial(a(i),r,z1),radial(a(i),r,z2),r0,col,24,r1)
        m.g('圆柱与柱础')
        for l,h,rb,rt,col in [(.15,.261,.236,.236,'基座花岗石'),(.261,.359,.218,.186,'浮雕石'),
            (.359,eave-.33,.183,.157,P),(eave-.502,eave-.442,.181,.181,beam),
            (eave-.441,eave-.294,.174,.244,beam),(eave-.299,eave-.189,.245,.245,'乳白石漆')]:
            cyl(l+(lift if l<.4 else 0),h+(lift if h<.4 else 0),rb*(1 if white else .878),rt*(1 if white else .878),col)
        m.g('圈梁与檐下承托',.005)
        bar(0,ap,eave-.319,2*half+.084,.254,.29,beam)
        bar(0,ap,eave-.192,2*half+.085,.311,.068,'乳白石漆')
        for side in (-1,1):
            bar(side*(half-.082),ap,eave-.514,.512,.294,.104,beam)
            m.rod(pt(side*half,ap,eave-.933),pt(side*(half-.564),ap,eave-.424),.064,beam,8)
        if i==(0 if white else 1):
            if white:bar(0,ap+.479,.038,half*2-.269,.343,.148,'花岗岩铺地')
        else:
            m.g('美人靠与欄杆')
            if white:
                bar(0,ap-.093,.594,half*2-.166,.394,.09,rail)
                bar(0,ap+.176,1.043,half*2-.083,.15,.112,rail)
                for k in range(11):
                    f=(k/10-.5)*(2*half-.232)
                    m.rod(pt(f,ap+.043,.621),pt(f,ap+.175,.99),.031,rail,6)
                for f in (-.666,0,.666):bar(f,ap-.117,.375,.091,.292,.436,'乳白石漆')
            else:
                for h,t in [(1.065,.054),(.87,.017),(.238,.036)]:
                    bar(0,ap,h+lift,2*half-.181,.062,t,rail)
                for j in range(13):
                    f=(j/12-.5)*(2*half-.282)
                    bar(f,ap,.646+lift,.019,.021,.815,rail)
                    if j%2==0:m.rod(pt(f,ap,1.095+lift),pt(f,ap,1.135+lift),.027,rail,10,.009)
                for k in range(4):
                    u=(k-1.5)*(2*half-.273)/4
                    m.stroke([pt(u+.145*cos(j*pi/8),ap,.681+lift+.145*sin(j*pi/8)) for j in range(17)],.011,rail,6)
        m.g('攒尖顶与弧状椽')
        edge=overhang*sin(pitch);center=overhang*cos(pitch)
        def surface(x,t,dz=0):
            top=eave+rise*(.144*t+.856*max(0,t)**1.74)+.291*(abs(x)/edge)**5
            return pt(x,center*(1-t),top+dz)
        def row(t,dz):return [surface(edge*(j/10-1)*(1-t),t,dz) for j in range(21)]
        m.skin([row(j*.999/14,0) for j in range(15)],'绿釉板瓦',True)
        m.skin([row(j*.999/14,-.146) for j in range(15)],beam,True,rev=True)
        m.skin([row(0,-.146),row(0,0)],'乳白石漆',True)
        rolls=6 if white else 9
        for j in range(-rolls,rolls+1):
            u=j*edge/(rolls+.5)
            end=1-abs(u/edge)
            col=m.rand.choice(['绿釉筒瓦','绿釉筒瓦','老化瓦'])
            ps=[surface(u,t*end/12) for t in range(13)]
            m.stroke(ps,.068 if white else .055,col,8)
            if not white:
                # Raised overlaps set out by slope length, alternating end caps.
                for l in range(1,16):
                    t=l/15.8
                    if t+.02>=end:break
                    m.rod(surface(u,t-.012,.005),surface(u,t+.007,.005),.062,col,9,.053)
                m.rod(surface(u,-.023),surface(u,-.029),.046,'带锈石',12,.038)
                m.rod(surface(u,-.029),surface(u,-.031),.021,'绿釉筒瓦',12,.018)
            m.rod(surface(u,0),surface(u,-.023),.073 if white else .061,'压脊瓦',14)
            m.stroke([surface(u,t*end/10,-.143) for t in range(11)],.052,beam,6)
        m.g('翘角与垂脊')
        m.stroke([surface(edge*(1-j/21),j/21,.088) for j in range(22)],.086,'压脊瓦',10)
        p,q=surface(edge,0,.089),surface(edge*1.035,-.028,.221)
        m.rod(p,q,.087,'压脊瓦',9,.038)
    m.g('攒尖宝顶')
    z=eave+rise
    for l,h,rb,rt in [(-.126,.026,.169,.162),(.026,.096,.164,.118),(.096,.158,.118,.154),(.158,.236,.154,.138),(.236,.372,.138,.045),(.372,.482,.045,.008)]:
        m.rod((0,0,z+l),(0,0,z+h),rb,'压脊瓦',19,rt)
    return m.finish()
