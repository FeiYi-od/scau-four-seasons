# SPDX-License-Identifier: MIT
"""Shared chrome frames, trophy and book shelving. Each placement belongs to its own address."""
from joinery import *

def trophy(q):
    gold='e6b44d'
    q.box(0,0,.019,.101,.084,.038,'553a30','wood')
    q.box(0,-.043,.021,.067,.004,.021,'caa65c','metal')
    for h,r,t,h2 in [(0,.046,.026,.028),(.028,.021,.016,.084),(.112,.021,.062,.057),(.169,.062,.076,.069),(.238,.079,.078,.011)]:
        q.pole(0,0,h+.038,r,h2,gold,n=10,top=t)
    for k in (-1,1):
        for j in range(5):
            def at(a):return [k*(.041+.061*sin(a*.57)),0,.167+a*.022]
            q.pipe(at(j),at(j+1),.0053,gold,n=5,caps=False)
    q.pole(0,0,.287,.061,.034,gold,n=10,top=.006)
    q.pole(0,0,.319,.009,.021,gold,n=7)

def open_shelf(s,w,d,h,levels,finish='242b2e',top='695643',sides=1):
    s.box(0,0,h*.5,w,d,h,None,hit='shell')
    for x in np.linspace(-w/2+.017,w/2-.017,sides+1):
        for k in (-1,1):s.box(x,k*(d/2-.016),h*.5,.03,.032,h,finish,'metal')
    for z in np.linspace(.055,h-.018,levels+1):
        s.box(0,0,z,w,d,.032,top,'wood')
        s.box(0,-d/2,z-.011,w,.012,.034,finish,'metal')

def awards(s):
    # 8 cups above the cabinet, two open lower bays behind a movable whiteboard.
    open_shelf(s,2.103,.369,1.821,4,sides=3)
    for i in range(8):
        linked(s.at((i-3.5)*.244,0,1.821,name='奖杯 '+str(i+1),role='detail'),'award',trophy,27)
    for i in range(3):
        for j in range(3):
            u=s.at((i-1)*.692,.053,.299+j*.437,name='框装荣誉证书',role='detail')
            u.box(0,0,0,.461,.042,.283,'392b29','wood')
            u.box(0,-.023,0,.429,.011,.249,'b79a71'if(i+j)%3 else 'efe5cd','metal')
    for i in (-1,1):
        u=s.at(i*.698,0,1.386,name='架内奖杯',role='detail')
        linked(u,'award',trophy,27)

def volumes(s,w=1.011):
    open_shelf(s,w,.396,2.082,5,top='403d38')
    palette=('456366','6e4842','a1916b','424a61','c7b993','e0dcca','39516c','aeb4ac')
    for j in range(5):
        z=.073+.4016*j
        for i in range(8):
            seed=(4*j+5*i+j*i)
            h=.241+.021*(seed%4)
            x=(i-3.5)*(w-.097)/8
            if i<4 and j%2:
                d=.037+.014*((j+i)%3)
                s.box(-.229,-.02,z+.024+.063*i,.396,.26,d,palette[seed%8])
                s.box(-.225,-.028,z+.022+.063*i,.367,.261,d-.011,'e9e3cf')
            else:
                s.box(x,-.032,z+h/2,.083,.231,h,palette[seed%8])
                s.box(x,-.149,z+.069,.071,.007,.029,'f0ecd9')
                s.box(x,-.149,z+.183,.06,.006,.005,'dfd4bd')

def event_chair(s,key):
    # Black, rounded vinyl with a bent steel runner, as visible in Life Sciences 2026/06.
    def make(q):
        for k in (-1,1):
            x=k*.204
            a=[x,.233,.018];b=[x,-.194,.018];c=[x,-.192,.387]
            e=[x,.173,.405];f=[x,.224,.694]
            for u,v in zip((a,b,c,e),(b,c,e,f)):
                q.pipe(u,v,.013,'a2a8a2',n=8)
            q.pipe([x,.19,.022],[x,.19,.376],.011,'6c6f72',n=8)
        q.box(0,.004,.405,.448,.421,.069,'242b31')
        q.box(0,0,.442,.434,.384,.026,'30363b')
        q.pipe([-.208,-.201,.406],[.208,-.201,.406],.039,'252a30','paint',12)
        # Arched padded back, narrow binding across the edge.
        for j in range(-5,6):
            x=.04*j;top=.886-.102*(j/5)**4;y=.239-.027*(j/5)**2
            q.box(x,y,(top+.553)*.5,.042,.052,top-.553,'252b31',rot=-.045*j)
            q.box(x,y-.028,(top+.551)*.5,.042,.012,top-.572,'30353a',rot=-.045*j)
    linked(s,'conference-vinyl',make,35)
    s.site.bench(s,key,.46,.43,.455)
