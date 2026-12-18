# SPDX-License-Identifier: GPL-3.0-only
# P28. Dimensions in metres. Local x increases towards the back of the class.
MAT_SPEC['beech']=dict(kind='plain',c='C39156',rough=.30,bump=.09)
MAT_SPEC['oak_top']=dict(kind='plain',c='985C2D',rough=.27,bump=.11)
MAT_SPEC['desk_grey']=dict(kind='metal',c='777B79',metal=.43,rough=.39)
MAT_SPEC['maple']=dict(kind='plain',c='E7C391',rough=.31,bump=.05)
MAT_SPEC['ivory_tube']=dict(kind='metal',c='EFEBDF',metal=.16,rough=.31)
def tilted(x,y,z,thick,w,h,tilt,mat):
    # tilt is radians towards the rear
    points=[(x+a*cos(tilt)+b*sin(tilt),y+c,z-a*sin(tilt)+b*cos(tilt)) for b in [0,h] for a,c in [(-thick/2,-w/2),(thick/2,-w/2),(thick/2,w/2),(-thick/2,w/2)]]
    for indices in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        K.face(E,[points[i] for i in indices],mat)
def class_rows(a,b,c,d,z):
    mid=(c+d)/2
    mats='desk_grey'
    pitch=.582
    # 2 lateral aisles, set back from both doors. Shorter rooms have fewer rows.
    rows=max(3,int((b-a-3.85)/1.055))
    if b-a>13:rows=8
    gap=min(1.13,(b-a-4.77)/(rows-1))
    nb=3 if d-c>9 else 2
    with K.tag('连排课桌椅'):
        for row in range(rows):
            x=a+2.95+gap*row
            for center,n in [(mid-2.54-pitch*nb/2,nb),(mid,5),(mid+2.54+pitch*nb/2,nb)]:
                w=n*pitch
                B(E,x,center,z+.752,.415,w,.036,'oak_top')
                B(E,x+.202,center,z+.748,.017,w,.027,'beech')
                B(E,x-.178,center,z+.596,.026,w-.027,.155,'desk_wood2')
                B(E,x-.006,center,z+.59,.34,w-.025,.024,'wood_dark')
                for side in (-1,1):
                    B(E,x,center+side*(w/2-.017),z+.595,.37,.029,.156,'oak_top')
                for j in range(n+1):
                    yy=center+(j-n/2)*pitch
                    # Linked frame, front post, rear fork, bolted foot and hinge
                    B(E,x+.285,yy,z+.026,.657,.042,.032,mats)
                    for dx in (-.042,.612):
                        B(E,x+dx,yy,z+.014,.124,.064,.025,mats)
                        K.cyl(E,x+dx-.028,yy,z+.039,.011,.009,S,6)
                    tilted(x-.008,yy,z+.047,.041,.039,.708,.065,mats)
                    tilted(x+.59,yy,z+.043,.042,.037,.562,.094,mats)
                    B(E,x+.637,yy,z+.506,.06,.037,.128,mats)
                    K.tube(E,(x+.64,yy-.03,z+.574),(x+.64,yy+.03,z+.574),.033,S,10)
                    B(E,x+.533,yy,z+.627,.29,.052,.045,'beech')
                for j in range(n):
                    yc=center+(j-(n-1)/2)*pitch
                    # Empty seats pivot up. Desk surface remains horizontal.
                    raised=(row==rows-1 or (3*j+row)%5==0)
                    if raised:
                        tilted(x+.503,yc,z+.178,.039,.492,.34,.29,'oak_top')
                    else:
                        B(E,x+.412,yc,z+.421,.363,.492,.037,'oak_top')
                    for side in (-1,1):
                        yy=yc+side*.253
                        tilted(x+.607,yy,z+.434,.044,.042,.454,.178,'beech')
                        K.tube(E,(x+.595,yy,z+.466),(x+.595,yy+side*.057,z+.466),.021,mats,10)
                        if not raised:B(E,x+.44,yy,z+.399,.312,.023,.023,mats)
                    for k in range(8):
                        yy=yc+(k-3.5)*.061
                        tilted(x+.62,yy,z+.511,.025,.045,.302,.178,'beech')
                    for h,ht in [(.462,.055),(.797,.078)]:
                        tilted(x+.611+(h-.46)*.18,yc,z+h,.047,.523,ht,.178,'beech')
    with K.tag('嵌入空调'):
        for k in range(3):
            x=a+(k+.5)*(b-a)/3
            for i in (-1,1):
                B(E,x+.448*i,mid,z+2.807,.062,.796,.032,'rail_dark')
                B(E,x,mid+.448*i,z+2.807,.794,.062,.032,'rail_dark')
            for u in range(-12,13):
                B(E,x+.024*u,mid,z+2.802,.009,.603,.012,'plaster_old')
            tube_pipe(E,[(x+.31,mid,z+3.35),(x+.61,mid,z+3.35),(x+.67,mid,z+3.55),(x+.67,d-.24,z+3.55)],.039,'pvc_white')
def table(x,y,z):
    # P03 and P25-26, each pair faces across the short side of a shared top.
    white='ivory_tube'
    B(E,x,y,z+.734,1.41,.76,.041,'maple')
    B(E,x,y,z+.695,1.28,.6,.048,white)
    for i in (-1,1):
        xx=x+i*.572
        tube_pipe(E,[(xx,y-.788,z+.061),(xx,y-.771,z+.034),(xx,y+.771,z+.034),(xx,y+.788,z+.061)],.023,white)
        for sg in (-1,1):
            xx=x+i*.574
            tube_pipe(E,[(xx,y+.735*sg,z+.04),(xx,y+.74*sg,z+.36),(xx,y+.68*sg,z+.403),(xx,y+.245*sg,z+.403),(xx,y+.198*sg,z+.472),(xx,y+.198*sg,z+.722)],.023,white)
            xx=x+i*.342
            ys=y+sg*.604
            B(E,xx,ys,z+.435,.512,.357,.037,'maple')
            B(E,xx,ys+sg*.177,z+.415,.504,.033,.041,'maple')
            B(E,xx,ys,z+.393,.51,.039,.042,white)
            for sd in (-1,1):
                u=xx+sd*.216
                tube_pipe(E,[(u,ys,z+.41),(u,ys+sg*.19,z+.412),(u,ys+sg*.239,z+.468),(u,ys+sg*.27,z+.771)],.015,white)
            B(E,xx,ys+sg*.271,z+.67,.492,.04,.128,white)
            for sd in (-1,1):
                K.tube(E,(xx+sd*.168,ys+sg*.286,z+.746),(xx+sd*.168,ys+sg*.299,z+.746),.009,'rail_dark',8)
    B(E,x,y,z+.307,1.16,.049,.065,white)
