# SPDX-License-Identifier: GPL-3.0-only
def dispenser(x,y,z):
    with K.tag('饮水机'):
        # Local origin at cabinet centre. Taps face west.
        B(E,x,y,z+.11,.78,.984,1.356,'galvanized')
        B(E,x-0.384,y,z+.112,.062,.941,.577,'aluminium')
        B(E,x-0.414,y,z+.12,.045,.95,.558,S)
        for u in (-.232,.232):
            for v in (-.392,.392):B(E,x+0.068+u,y+v,z+.014,.043,.043,.106,'pole_dark')
        B(E,x-0.493,y-0.003,z+.678,.266,.973,.042,S)
        B(E,x-0.416,y-0.003,z+.729,.054,.946,.471,'rail_dark')
        B(E,x-0.418,y-0.003,z+1.208,.063,.964,.211,'pole_dark')
        B(E,x-0.018,y-0.003,z+1.461,.84,1.013,.038,S)
        for j in range(18):
            B(E,x-0.513,y-0.402+j*.047,z+.721,.169,.011,.006,'pole_dark')
        for yy in (y-0.292,y-0.003,y+0.286):
            pipe((x-0.447,yy,z+1.087),(x-0.566,yy,z+1.087),.024,S)
            pipe((x-0.566,yy,z+1.087),(x-0.566,yy,z+1.033),.024,S)
            B(E,x-0.453,yy,z+1.252,.021,.085,.04,'green_frame')

from math import sqrt
# P07 and P08 are photographed on the same landing at 212.
def northeast(lv,z):
    with K.tag('外梯北'):
        # P07. North flight at the open edge. No outer deck beyond the rising steps.
        slab(93.8,97.20,33,36.99,z)
        slab(98,103,29.69,33.11,z)
        slab(97.2,98,33,33.11,z)
        fascia((93.8,36.99),(97.20,36.99),z,True)
        if lv<5:
            stair(97.2,35.05,z,3.88,3.52,-pi/2,True)
            # Brick spine only between flights, ending before the half landing.
            B(F,98.75,35.05,z,3.10,.114,H,R)
            B(T,95.5,36.84,z+3.19,3.4,.27,.53,P)
            B(T,97.11,35,z+3.32,.18,4.05,.4,P)
            for yy in (34.35,36.38):light(96.14,yy,z+3.71)
        else:rail((97.2,35.05),(97.2,36.99),z)
        if lv:
            # Full-length front of the down stair, from the open mouth to the cooler.
            with K.tag('下行口长栏杆'):
                B(T,98.83,33.035,z+.014,3.32,.15,.103,'granite_white')
                for k in range(23):
                    x=97.2+3.26*k/22
                    pipe((x,33.035,z+.116),(x,33.035,z+1.11),.023 if k%11==0 else .014,S)
                for h,r in ((.191,.018),(.919,.017),(1.11,.036)):
                    pipe((97.18,33.035,z+h),(100.48,33.035,z+h),r,S)
            if lv!=1:
                rail((100.46,33.035),(102.95,33.035),z)
                rail((102.95,31.35),(102.95,33.04),z)
        if lv<5:
            # Long face parallel to the double flight and short stair run (+X).
            # The cooler stays against the north return. Bins are on the south face.
            with K.tag('梯侧平行砖墙'):
                for a,b in ((99.59,101.29),(101.55,102.34)):
                    B(F,(a+b)/2,31.79,z,b-a,.226,H-.21,R)
                B(F,101.42,31.79,z,.26,.226,1.02,R)
                B(F,101.42,31.79,z+1.75,.26,.226,H-1.96,R)
                B(F,101.42,31.872,z+1.02,.26,.062,.73,R)
                B(F,101.42,31.75,z+1.019,.263,.20,.035,'granite_white')
                B(F,100.965,31.657,z+.014,2.75,.044,.107,D)
                B(T,100.965,31.786,z+3.28,2.75,.35,.44,P)
                B(F,100.61,32.38,z,.18,1.2,3.72,R)
            B(E,100.197,32.158,z+1.59,.64,.448,.573,'galvanized')
            B(E,99.872,32.158,z+1.62,.024,.38,.51,'door_grey')
            for yy in (31.93,32.04):
                pipe((100.31,yy,z+1.18),(100.31,yy,z+1.59),.016,'galvanized')
            pipe((100.412,31.86,z+2.13),(100.412,31.86,z+3.72),.043,'pipe_red')
            dispenser(100.11,32.423,z)
            for xx in (99.86,100.304):
                K.cyl(E,xx,31.459,z+.015,.173,.51,'bin_blue',18,r_top=.206)
            B(T,96.16,33.04,z+.015,2.08,.153,.006,D)
            B(T,96.95,34.07,z+.015,.135,2.08,.006,D)
            B(T,97.04,33.04,z+.016,.118,.14,.006,D)
            B(T,100.53,33.05,z+3.1,1.02,.18,.62,P)
def hall(lv,z):
    # uninterrupted lobby floor meets the 212 door. The short stair serves the side access.
    with K.tag('东厅'):
        slab(87,93.8,22,26.29,z)
        slab(93.8,98,22,33,z)
        slab(98,102.11,22,29.69,z)
        for a,b in [((89.09,22.09),(102.11,22.09)),]:
            fascia(a,b,z)
        for x in ((87.11,91.8,96.41) if lv==1 else (87.11,91.8,96.41,101.91)):
            B(T,x,22.05,z,.31,.34,3.72,R) if x>89 else None
        B(T,94.55,22,z+3.12,15.1,.34,.60,P)
        for xx in (89.22,91.07,94.61,97.75):
            B(T,xx,24.14 if xx<95 else 27.49,z+3.32,.29,4.28 if xx<95 else 10.98,.40,P)
        for y in (23.55,27.5,31.3):
            B(T,93.52 if y<26 else 95.9,y,z+3.27,12.86 if y<26 else 4.2,.27,.45,P)
        if lv==1:
            for j in range(3):
                u=99.85+j*.32
                B(T,u,29.126,z+.012,.32,3.308,.136*(j+1),'terrazzo')
                B(T,u-.139,29.126,z+.014+.136*(j+1),.036,3.308,.005,D)
            # Splayed return of the three treads beside the low entrance to 212.
            for j in range(3):
                t=.012+.136*(j+1)
                a=99.69+j*.32
                b=101.10+j*.32
                pts=[(a,27.473),(b,26.78+.171*j),(102.28,26.78+.171*j),(102.28,27.473)]
                for h in (.013,t):K.face(T,[(x,y,z+h) for x,y in pts],'terrazzo')
                for u,v in zip(pts,pts[1:]+pts[:1]):
                    K.quad(T,(*u,z+.013),(*v,z+.013),(*v,z+t),(*u,z+t),'terrazzo')
                run(pts[0],pts[1],z+t,.03,.004,D)
                run(pts[1],pts[2],z+t,.03,.004,D)
            # Short steps rise to the outside gallery. Leave the north end open for the turn.
            rect(100.65,102.24,27.472,29.49,z+.012,.408,'terrazzo')
            rect(100.65,102.40,29.49,30.40,z+.012,.408,'terrazzo')
            rect(100.65,102.71,30.40,30.78,z+.012,.408,'terrazzo')
            # Splay the north corner around the low alcove at the bins.
            for j in range(3):
                xx=99.69+j*.32
                poly=[(xx,30.78),(101.4+.32*j,31.68),(103.12,31.68),(103.12,30.78)]
                high=.012+.136*(j+1)
                for h in (.013,high):K.face(T,[(x,y,z+h) for x,y in poly],'terrazzo')
                for u,v in zip(poly,poly[1:]+poly[:1]):
                    K.quad(T,(*u,z+.013),(*v,z+.013),(*v,z+high),(*u,z+high),'terrazzo')
                run(poly[0],poly[1],z+high,.029,.005,D)
            rect(102.02,103.21,31.68,31.79,z+.012,.408,'terrazzo')
            rect(100.58,103.21,31.79,33.09,z+.012,.408,'terrazzo')
            rail((100.65,33.08),(103.11,33.08),z+.42)
            # raised link, cut to follow the drum
            for j in range(32):
                y=27.48+(j+.5)*5.61/32
                end=111-sqrt(8.795**2-(y-27.5)**2)
                start=100.58 if y>31.79 else (100.65 if y<30.72 else min(102.04,100.65+1.53*(y-30.70)))
                rect(start,end,y-.0877,y+.0877,z+.418,.006,'floor_tile')
            pipe((102.05,26.502,z+.03),(102.05,26.502,z+3.68),.048,'pvc_white')
            for h in (.352,1.862,2.974):B(F,102.07,26.502,z+h,.144,.128,.036,S)
            B(T,102.08,28.46,z+.42,.42,1.976,.033,'floor_tile')


            B(T,100.26,27.12,z+3.22,4.16,.258,.477,P)
            B(T,98.72,25.29,z+3.135,7.057,.285,.565,P)
            pipe((94.65,25.175,z+3.152),(102.24,25.175,z+3.152),.026,'rail_dark')
            for x in (97.24,98.11):
                B(F,x,22.13,z+.22,.75,.28,.849,R)
            for y in (31.13,):
                B(F,97.63,y,z+3.36,4.35,.243,.36,P)
            pipe((93.47,30.21,z+3.29),(98.61,30.21,z+3.29),.055,'galvanized')
            B(E,96.37,30.28,z+3.05,.072,.072,.304,'pole_dark')
            B(E,96.37,30.28,z+3.01,.127,.112,.087,'rail_dark')
        if lv==1:
            # Additional entrance in the curved wall. Maintain arc openings to either side.
            for x,y,sg in [(102.63,25.33,1),(103.26,23.64,-1)]:
                t=pi+.36
                ang=t+pi/2+sg*1.925
                xx,yy=at(x,y,ang,sg*.433,0)
                B(E,xx,yy,z+.03,.87,.046,1.13,'galvanized',ang)
                B(E,xx,yy,z+1.7,.87,.046,.63,'galvanized',ang)
                for d in (-.29,.29):B(E,*at(xx,yy,ang,d,0),z+1.16,.29,.046,.54,'metal_white',ang)
                B(E,xx,yy,z+1.16,.29,.025,.54,'glass_room',ang)
            t=pi+.36
            x,y=111+8.86*cos(t),27.5+8.86*sin(t)
            B(F,x,y,z+2.52,.46,.069,.155,'rail_dark',t+pi/2)
            add_text('212',.118,(x+.05*cos(t),y+.05*sin(t),z+2.597),t,'sign_white')
            # interior elements visible through the 212 entrance
            B(I,108.42,23.73,z+.025,.14,4.99,3.686,'plaster')
            for y in (22.32,30.47):
                B(E,106.87,y,z+.04,.65,1.38,1.05,'door_grey')
                B(E,106.87,y,z+1.09,.72,1.45,.052,'desk_wood')
            for y in (23.18,25.41):
                light(105.61,y,z+3.71)
            B(E,107.28,23.57,z+.03,1.08,1.36,.92,'white_frame')
            B(E,107.28,23.57,z+.95,1.17,1.48,.045,'stone_beige')
        for y in (23.72,26.87,30.47):light(96.5,y,z+3.714)
