# SPDX-License-Identifier: GPL-3.0-only
# Photo-specific permanent fittings
def display(x,y,z,t,k):
    a=t-pi/2
    def f(u,v,h,w,d,dh,m):FB(E,x,y,a,u,v,z+h,w,d,dh,m)
    for s in (-1,1):
        f(s*.41,0,.014,.029,.026,1.688,S)
        f(s*.41,0,.015,.049,.45,.024,S)
    f(0,0,1.69,.839,.028,.032,S)
    f(0,0,.16,.81,.027,1.48,'sign_red' if k%8 in [2,3,4,5] else 'door_cream')
    for side in (-1,1):
        f(0,side*.017,1.37,.62,.012,.036,'sign_gold')
        f(0,side*.017,.98,.28,.012,.29,'stone_beige')
        for j in range(10):f(0,side*.016,.36+.049*j,.64-.14*(j%4==0),.009,.013,'sign_gold')
        f(0,side*.018,.27,.71,.011,.042,'wood_dark')
def observed(lv,z):
    if lv==6:
        west_balconies(z,True)
        return
    commons(lv,z)
    if lv:
        with K.tag('阳台设备'):
            for y in (2.89,7.78,AC_FAR):
                ac(-.93,y-.209,z+.171,-pi/2,True)
                tube_pipe(E,[(-.92,y+.24,z+.55),(-.27,y+.74,z+.17),(-.23,y+.93,z-.54),(-.17,y+1.16,z-.77)],.026,'pole_dark')
    with K.tag('楼层栏板'):
        for x in (17.6,):
            for yy in (12.25,):
                B(F,x,yy,z+3.12,1.07,.11,.34,'green_frame')
                add_text('← 出口',.18,(x,yy+.067,z+3.29),pi/2,'sign_white')
        for i in range(3):
            y=41.2+i*1.19
            B(I,44.98,y,z+2.02+i*.55,.04,.805,.927,'pole_dark')
            B(I,44.95,y,z+2.06+i*.55,.025,.74,.85,'door_cream')


def drum_facade(lv,z):
    # photo 29 - radial service doors and projecting open brick screen
    def at_r(t,r):return 111+r*cos(t),27.5+r*sin(t)
    northeast(lv,z)
    if lv==5:
        with K.tag('屋顶护栏'):
            for j in range(476):
                a=pi-.326+j*(2*pi-.584)/475
                B(F,*at_r(a,10.9),z+.99,.032,.029,.63,S,a)
            for zz in (1.13,1.62):
                K.arc_solid(T,111,27.5,10.875,10.925,z+zz,z+zz+.041,pi-.326,3*pi-.91,S,240)
        return
    with K.tag('设备门'):
        for t in ([.22] if not lv else [.415,.617]):
            ang=t+pi/2
            x,y=at_r(t,8.69)
            col='door_grey' if lv else 'galvanized'
            def part(u,v,h,w,d,l,m):FB(F,x,y,ang,u,v,z+h,w,d,l,m)
            part(0,.015,0,1.25,.064,2.1,'pole_dark')
            for u in (-.613,.613):part(u,0,0,.07,.281,2.102,A)
            for sg in (-1,1):
                part(sg*.295,-.024,.04,.578,.047,1.985,col)
                part(sg*.067,-.061,.82,.026,.05,.175,S)
                if lv:part(sg*.34,-.052,1.44,.086,.025,.135,'rail_dark')
            part(0,-.05,2.06,1.37,.181,.061,'metal_white')
        if lv:
            for t in (.135,.9):
                ac(*at_r(t,9.105),z+1.91,t+pi/2,True)
                downpipe(T,*at_r(t+.06,8.887),z,z+H)
    for t in [-.535,1.71]:
        with K.tag('砖端墙'):
            x,y=at_r(t,10.35 if t<0 else 10.26)
            for d in (-1.34,1.34):
                B(F,*at(x,y,t,d,0),z-.12,.57,.4,H+.12,R,t)
            B(F,x,y,z+H-.59,3.03,.42,.54,R,t)
            if lv==4:
                B(F,x,y,z+H,3.22,.41,1.23,R,t)
                B(F,x,y,z+H+1.23,3.31,.52,.115,'granite_white',t)
def east_planting():
    rng=random.Random(29)
    with K.tag('东广场',zone='场地'):
        rect(100,137,-6.71,49.14,-.504,.031,'plaza_red')
        rect(100,122.32,15.1,38.77,-.471,.412,'soil')
        rect(122.32,125.49,15.1,32.21,-.471,.412,'grass')
        for a,b in [((125.49,15.1),(125.49,32.21)),((125.49,32.21),(122.32,32.21)),((122.32,32.21),(122.32,32.45))]:
            run(a,b,-.472,.17,.449,'ashlar')
            run(a,b,-.023,.2,.064,'stone_beige')
        rect(105.5,121.8,14.65,19.5,-.05,.063,'grass')
        for j in range(11):
            x=111.5+.62*j
            plant('散尾葵',x,16.57+.64*sin(j),.03,.12,.37,j)
        for j in range(8):
            B(T,120.9,15.31-j*.37,-.47,2.05,.37,.47+.149*j,'step_taupe')
            B(T,120.9,15.151-j*.37,.001+.149*j,2.05,.031,.006,D)
        for xx in (119.82,121.98):
            for j in range(8):B(T,xx,15.31-j*.37,-.47,.12,.37,.55+.149*j,'ashlar')
        rect(119.86,121.94,11.29,12.535,-.47,1.513,'step_taupe')
        for j in range(8):
            B(T,122.12+.34*j,11.87,-.47,.34,1.17,1.365-.185*j,'step_taupe')
        for x in (110.75,113.72,116.43):plant('乔木',x,14.83,-.47,1.31,.52,x)
        rect(115.3,119.83,14.5,15.02,-.46,.509,'ashlar')
        for j in range(6):plant('散尾葵',115.68+j*.686,14.24,-.46,.175,.38,j)

        for xx in [118.94,119.7]:
            for yy in [16.67,17.6]:
                plant('竹丛',xx,yy,.013,.14,.16,xx)
        for x in range(111,114):
            plant('散尾葵',x,15.65,-.017,.44,.29,x)
        for x in [112,114,116,118,120]:
            plant('竹丛',x,37.84,.04,.4,.29,x)
        rect(124.9,130.6,37.16,41.47,-.48,.28,'ashlar')
        rect(125,130.5,37.26,41.37,-.2,.055,'grass')
        for j in range(146):
            x,y=rng.uniform(125.1,130.4),rng.uniform(37.4,41.2)
            for k in range(9):
                t=k*2.4
                leaves((x,y,-.15),(x+.17*cos(t),y+.17*sin(t),rng.uniform(.02,.22)),.062,rng)
        with K.tag('路灯'):street_lamp(T,112.6,39.99,8.4)
        rect(106,122.35,32,39.62,-.047,.091,'grass')
        for a,b in [((122.4,32.45),(122.4,39.69)),((122.4,39.69),(103.2,39.69)),((122.4,32.45),(119,32.45))]:
            run(a,b,-.485,.181,.581,'ashlar')
            run(a,b,.095,.22,.064,'stone_beige')
        for yy in (40.29,43.65,48.21):
            B(T,117,yy,-.468,34,.21,.012,'granite_white')
        for xx in [125.56,130.72]:
            B(T,xx,33,-.458,.21,37,.012,'granite_white')
        for yy in (42.12,46.09):
            B(T,115,yy,-.464,30,.083,.01,'road_yellow')
        for x in range(101,116,2):scooter(E,x,46,pi/2+.19*sin(x),'scooter_grey')
        for x,y in [(120.89,36.1),(118.77,38.05)]:
            h=7.15+.41*sin(y)
            K.cyl(T,x,y,-.23,.174,h,'bark',16,r_top=.136)
            for j in range(31):K.cyl(T,x,y,.18*j+.7,.174,.042,'wood_dark',9)
            for j in range(26):
                t=j*2.4
                def fp(u,v):
                    r=u*(2.03-j*.018)
                    return (x+r*cos(t)-v*sin(t),y+r*sin(t)+v*cos(t),h-.24+u*(3.21-j*.139)-u*u*2.48)
                for k in range(8):pipe(fp(k/8,0),fp((k+1)/8,0),.019,'leaf_olive',T,5)
                for k in range(26):
                    u=.085+.034*k
                    for side in [-1,1]:
                        p=Vector(fp(u+.1,side*.42*sin(u*pi)**.5));p.z-=.34
                        leaves(fp(u,0),p,.057,rng)
        # split stone name marker
        x,y=117.27,38.91
        rings=[]
        for z,r in [(.04,.61),(.33,.68),(1.47,.56),(1.91,.65),(2.18,.52)]:
            row=[]
            for i in range(12):
                t=i*pi/6
                row.append((x+.69*r*cos(t)+rng.uniform(-.045,.045),y+r*sin(t),z+rng.uniform(-.06,.06)))
            rings.append(row)
        for row,nxt in zip(rings,rings[1:]):
            for j in range(12):
                K.quad(T,row[j-1],row[j],nxt[j],nxt[j-1],'stone_beige')
        K.face(T,rings[-1],'stone_beige')
        for i,ch in enumerate('第三教学楼'):add_text(ch,.269,(x+.492,y,1.861-i*.361),0,'black',extrude=.02)
        for j in range(54):
            xx=121.77+rng.uniform(-.35,.31);yy=32.9+j*.11
            for k in range(12):
                t=2.4*k
                leaves((xx,yy,.04),(xx+.26*cos(t),yy+.26*sin(t),rng.uniform(.25,.57)),.051,rng)
        for x,y in [(124.8,23.4),(125.1,25.8),(125.13,28.3),(124.61,30.68),(125.9,40.52),(127.66,39.5),(129.35,38.32)]:
            K.cyl(T,x,y,-.49,.26,.78,'bark',11)
            for k in range(84):
                t=2.4*k; r=.22+.92*k/84
                p=Vector((x,y,.265));q=Vector((x+r*cos(t),y+r*sin(t),1.53-r*.91))
                mid=p.lerp(q,.52);v=Vector((-.09*sin(t),.09*cos(t),0))
                for sg in [-1,1]:K.face(T,[tuple(p),tuple(mid+sg*v),tuple(q),tuple(mid+Vector((0,0,.083)))],'leaf_teal' if sg>0 else 'leaf_olive')
