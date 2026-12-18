# SPDX-License-Identifier: GPL-3.0-only
def site_routes():
    with K.tag('门前道路',zone='场地',layer='场地'):
        # north. One 3.25 m lane each way; two 1.8 m cycle lanes.
        rect(-105,190,59,69.1,-.5,.053,'asphalt_dry')
        for y in [60.8,67.3]:B(T,42.5,y,-.447,295,.13,.005,'road_white')
        for y in [59.04,69.06]:
            B(T,42.5,y,-.5,295,.16,.142,'ashlar')
        for x in range(-102,188,6):
            if abs(x-54.75)>4.7:B(T,x,64.05,-.447,3,.116,.006,'road_yellow')
        for x in range(-94,186,22):
            for y,sg in [(59.9,1),(68.2,-1)]:
                def mark(u,v,p,q,w=.041):
                    run((x+sg*u,y+sg*v),(x+sg*p,y+sg*q),-.446,w,.004,'road_white',T)
                for u in [-.51,.51]:
                    for i in range(18):
                        def wheel(j):return u+.232*cos(j*pi/9),.232*sin(j*pi/9)
                        mark(*wheel(i),*wheel(i+1))
                for a,b in [((-.51,0),(-.22,.41)),((-.51,0),(-.03,0)),((-.03,0),(-.22,.41)),((-.22,.41),(.32,.41)),((.32,.41),(-.03,0)),((.51,0),(.29,.55)),((.29,.55),(.14,.55)),((-.39,.49),(-.1,.49)),((1.28,0),(2.72,0)),((2.72,0),(2.32,.24)),((2.72,0),(2.32,-.24))]:
                    mark(*a,*b)
        for i in range(9):
            B(T,52.34+.61*i,64.05,-.447,.32,6.16,.005,'road_white')
        rect(-44,152,69.14,71.6,-.5,.143,'plaza_tile')
        rect(-21,137,55.85,58.96,-.5,.143,'plaza_tile')
        # lowered kerb at the pedestrian crossing
        for x in [52.4,53,53.6,54.2,54.8,55.4,56,56.6,57.2]:
            B(T,x,58.82,-.357,.585,.27,.004,'stone_beige')
    with K.tag('后侧小道',zone='场地',layer='场地'):
        rect(-21,134,-4.3,-1.3,-.50,.046,'paving')
        for y in (-4.36,-1.24):
            B(T,56.5,y,-.499,155,.12,.082,'stone_beige')
        rect(-21,134,-1.18,0,-.5,.03,'plaza_tile')
        for a in (15.93,39.18):
            rect(a,a+3.31,-1.18,0,-.46,.145,'ashlar')
def commons(lv,z):
    if not lv:
        for x in (64.39,71.54):B(T,x,22.5,.015,.16,14.94,.006,D)
        for y in (15.53,22.27,28.96):B(T,68,y,.015,8.9,.16,.006,D)
        for i in range(8):B(T,71.19,15.55+1.28*i,.015,1.37,.113,.007,D)
        for x,y in [(64.38,25.43),(63.87,19.87)]:
            K.cyl(E,x,y,z+.016,.18,.526,'bin_blue',18,r_top=.223)
        return
    with K.tag('自习区'):
        for left,right in [(37,46),(63.5,72.5)]:
            # Two desk pairs per side, empty crossing on the north side.
            for x in ([left+1.54] if left>60 else [left+1.54,right-1.58]):
                for y in ((19.32,21.72,24.12) if left>60 else (19.31,22.84)):table(x,y,z)
            if left>60:
                pipe((71.6,28.1,z+3.24),(67.23,16.1,z+3.24),.032,'pole_dark')
            with K.tag('地面嵌条'):
                def trim(x0,x1,y0,y1):
                    rect(x0,x1,y0,y1,z+.013,.004,D)
                if left==37 and lv<5:
                    # One rail-side line all the way into the reading area, no jog at X=37.
                    trim(13,46,30.245,30.395)
                    trim(13,41.76,14.255,14.405)
                    trim(41.61,41.76,14.405,15.01)
                    trim(37,37.842,26.666,30.245)
                    trim(37.678,37.842,14.405,15.264)
                    trim(45.158,45.322,26.666,30.245)
                elif left==37:
                    trim(37,46,30.595,30.745)
                    trim(37,37.842,26.666,30.595)
                    trim(45.158,45.322,26.666,30.595)
                cross=26.58 if left==37 else 28.07
                for yy in (15.35,22.07,cross):
                    trim(left,right,yy-.086,yy+.086)
                for xx in (left+.76,right-.76):
                    for start,end in ((15.436,21.984),(22.156,cross-.086)):
                        trim(xx-.082,xx+.082,start,end)
            for x in (left+2.14,right-2.14):
                for y in (17,21.44,25.7):light(x,y,z+H-.217)
            for y in (16.65,31.07):pipe((left,y,z+3.159),(right,y,z+3.159),.036,'pole_dark')
            for x,y in [(left+.44,29.10) if left==37 else (left+1.02,27.24),(right-.75,28.65)]:
                K.cyl(E,x,y,z+.017 if left==37 and x<38 else z+.014,.185,.497,'bin_blue',24,r_top=.223)
                K.cyl(E,x,y,z+.51,.231,.061,'rail_dark',24)
        if lv==1:
            x,y=45.76,25.44
            for sg in (-1,1):
                for up in (0,1):
                    xx=x+sg*.125
                    B(F,xx,y+.274,z+1.31+up*.154,.241,.026,.149,'sign_red')
                    nos=([208,210,212] if not up else [207,209,211]) if sg==1 else ([202,204,206] if not up else [201,203,205])
                    for k,n in enumerate(nos):
                        add_text(str(n),.041,(xx+sg*.061,y+.293,z+1.429+up*.154-k*.045),pi/2,'sign_white')
                    add_text('←' if sg>0 else '→',.082,(xx-sg*.052,y+.293,z+1.386+up*.154),pi/2,'sign_white')
        for x,y in ((63.74,25.44),(37.35,25)):
            B(F,x,y+.288,z+1.27,.476,.032,.346,'sign_red')
            add_text('↑ %d11'%(lv+1),.084,(x,y+.309,z+1.523),pi/2,'sign_white')
            add_text('%d01 →'%(lv+1),.074,(x,y+.309,z+1.409),pi/2,'sign_white')
            add_text('← %d08'%(lv+1),.081,(x,y+.309,z+1.319),pi/2,'sign_white')
        for xx in [44.88]:
            B(E,xx,24.55,z+.02,.32,.26,.055,'road_yellow')
            for sg in (-1,1):
                B(E,xx,24.55+sg*.106,z+.151,.176,.033,.118,'pole_dark')
                for j in range(9): B(E,xx,24.55+sg*.14*(1-j/9),z+.045+j*.054,.286,.037,.056,'road_yellow')
