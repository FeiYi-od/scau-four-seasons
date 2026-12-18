# SPDX-License-Identifier: GPL-3.0-only
# Layout interpreted from the repeated floors of the SCAU examination plan.
def brick_parapet(x,y,z,l,ang):
    B(F,x,y,z+.08,l,.255,.94,R,ang)
    B(F,x,y,z+1.02,l+.04,.295,.062,R,ang)
    for sg in (-1,1):
        B(F,*at(x,y,ang,sg*(l/2-.13),0),z,.27,.43,1.18,R,ang)
    pipe((*at(x,y,ang,-l/2,0),z+1.155),(*at(x,y,ang,l/2,0),z+1.155),.035,S)
# West service rooms are on opposite sides of the continuous north-south gallery.
def west_toilets(z):
    cy=WEST_CENTRE
    x0=WEST_INSET+.26
    x1=CROSS_RAIL
    with K.tag('西侧卫生间',zone='西端块'):
        # Outer skin and common partition. Do not blank off the high windows.
        B(I,(x0+x1-.23)/2,cy,z,x1-.23-x0,.16,H-.21,'bath_tile')
        for sg in (-1,1):
            def Y(d):return cy+sg*d
            B(F,(x0+x1)/2,Y(WEST_CORE/2-.11),z,x1-x0,.22,H-.21,R)
            B(I,(x0+x1)/2,Y(WEST_CORE/2-.231),z,x1-x0,.022,H-.21,'bath_tile')
            # A doorless 1.40 m entry at each end, with a return for privacy.
            for lo,hi in ((0,4.86),(6.26,WEST_CORE/2-.22)):
                B(F,x1-.115,Y((lo+hi)/2),z,.23,hi-lo,H-.21,P)
                B(F,x1-.114,Y((lo+hi)/2),z+.014,.234,hi-lo,1.08,R)
                B(F,x1-.111,Y((lo+hi)/2),z+.014,.239,hi-lo,.09,D)
            yc=Y(5.56)
            B(F,x1-.115,yc,z+2.49,.23,1.4,H-.21-2.49,P)
            B(F,x1+.02,yc,z+2.61,.041,.83,.24,'sign_blue')
            add_text('卫生间',.16,(x1+.044,yc,z+2.73),0,'sign_white')
            B(T,x1-.088,yc,z+.014,.239,1.40,.006,D)
            B(I,6.875,Y(5.738),z,.155,2.04,2.57,'bath_tile')
            B(I,6.875,Y(5.738),z+2.57,.166,2.04,.023,S)
            # Lavatories on the shared partition.
            B(I,5.828,Y(.34),z+.762,1.55,.52,.105,'stone_beige')
            B(I,5.828,Y(.108),z+1.147,1.55,.044,.903,'glass_dark')
            for xx in (5.475,6.181):
                K.cyl(E,xx,Y(.386),z+.867,.182,.026,'white_frame',24)
                pipe((xx,Y(.167),z+.859),(xx,Y(.167),z+1.038),.016)
                pipe((xx,Y(.167),z+1.038),(xx,Y(.34),z+1.038),.016)
                pipe((xx,Y(.386),z+.74),(xx,Y(.386),z+.015),.029)
            for i in range(4):
                B(I,4.112,Y(.234+i*1.14),z+.093,1.646,.067,1.96,'door_grey')
            for i in range(3):
                v=.804+i*1.14
                B(E,3.976,Y(v),z+.024,.72,.48,.109,'white_frame')
                B(I,4.921,Y(v),z+.15,.06,1.047,1.88,'door_cream')
                B(E,4.964,Y(v+.365),z+1.05,.047,.094,.133,S)
            light(7.623,yc,z+3.408)
            light(5.953,Y(2.18),z+3.408)

def west_water(z):
    # The courtyard-facing bay is open on the gallery side. A single cooler
    # faces west from a recessed splashback, with access to both side windows.
    y=WEST_CENTRE
    with K.tag('饮水区',zone='西天井'):
        for sg in (-1,1):
            B(I,13.11,y+sg*3.825,z,.22,1.87,H-.21,P)
            B(F,13.109,y+sg*3.825,z+.014,.223,1.87,1.06,R)
            B(I,15.29,y+sg*4.743,z+.014,4.29,.033,1.06,'bath_tile')
            light(15.1,y+sg*2.55,z+3.68)
        B(I,13.11,y,z+3.1,.22,5.78,H-.21-3.1,P)
        B(I,14.74,y,z,.175,2.54,H-.21,'bath_tile')
        B(I,14.648,y,z+.017,.018,2.54,.092,D)
        B(F,14.63,y,z+2.26,.05,.78,.228,'sign_blue')
        add_text('饮水处',.144,(14.60,y,z+2.372),pi,'sign_white')
        light(13.75,y,z+3.68)
        for sg in (-1,1):
            B(T,10.735,y+sg*4.88,z+3.32,4.45,.17,.394,P)
    # Join the two long floor inlays to the classroom runs and the west landings.
    with K.tag('结构',zone='西端块'):
        low=y-8.17
        high=30.32 if z<5*H else 30.67
        for a,b in [(low,y-2.9),(y+2.9,high)]:
            rect(12.62,12.74,a,b,z+.014,.005,D)
        for yy in (low,high):
            rect(12.62,13.0,yy-.075,yy+.075,z+.014,.005,D)
        rect(CROSS_RAIL+.253,CROSS_RAIL+.367,WEST_ENDS[0]+.057,WEST_ENDS[1]-.057,z+.014,.005,D)
    dispenser(14.21,y,z)

def west(z):
    roof=z==ROOF
    with K.tag('树庭',zone='西天井'):
        if not z:
            west_drop()
            foyer_east()
            rect(13,37,15,30,COURT-.22,.22,'court_brick')
            # Central inlaid paving and pale stone borders around the six tree beds.
            rect(21.88,24.82,21.2,23.72,COURT+.002,.006,'step_nose')
            for rr in (.53,.68):
                K.arc_solid(T,23.35,22.46,rr,rr+.018,COURT+.008,COURT+.012,0,2*pi,'granite_white',60)
            for x in (20.3,26.4,32.5): B(T,x,22.5,-DROP-.004,.14,15,.012,'granite_white')
            for y in (19.35,25.55):B(T,25,y,-DROP-.004,24,.14,.012,'granite_white')
            for x in (20.3,26.4,32.5):
                for y in (19.35,25.55):
                    B(T,x,y,-DROP+.008,2.66,2.66,.16,'ashlar')
                    B(T,x,y,-DROP+.168,2.36,2.36,.21,'stone_beige')
                    B(T,x,y,-DROP+.378,1.56,1.56,.018,'soil')
            with K.tag('树庭两级周边'):
                for j in range(2):
                    x0,x1=13,37
                    y0,y1=15,30
                    b=.66-j*.33
                    for xa,xb,ya,yb in [(x0,x1,y0,y0+b),(x0,x1,y1-b,y1),(x1-b,x1,y0+b,25.85)]:
                        rect(xa,xb,ya,yb,COURT+j*.144,.144,'step_nose')
                    for yy in (15+b,30-b):
                        B(T,25,yy+(-.018 if yy<20 else .018),COURT+(j+1)*.144,24,.036,.004,'granite_white')
                    # Open west route, with a flush paving joint rather than a raised sill.
                rect(13,13.17,15.66,29.34,COURT,.009,'granite_white')
                # P01: keep the open span between the two pairs of corner supports.
                for xx in (13.43,17.18):B(T,xx,22.5,3.22,.52,9.58,.5,P)
            for x in (13.43,17.18):
                for y in (17.87,27.13):pier(x,y,z)
        else:
            # Projecting windowed block on four columns; open underneath
            slab(13,17.7,*WATER_ENDS,z,'paving' if roof else 'floor_tile')
            for ya,yb in [(15,WATER_ENDS[0]),(WATER_ENDS[1],30)]:fascia((13,ya),(13,yb),z)
            if not roof:
                for ya,yb in [(WATER_ENDS[0],18.35),(19.28,25.72),(26.65,WATER_ENDS[1])]:
                    B(F,17.57,(ya+yb)/2,z-.31,.26,yb-ya,H+.31,R)
                for y in (18.815,26.185):
                    B(F,17.57,y,z-.31,.26,.93,1.15,R)
                    win(F,I,17.57,y,z+.84,.93,2.47,pi/2,A,'glass_room',.081,2,2,None)
                    B(F,17.57,y,z+3.31,.26,.93,H-3.31,R)
                for y in (17.62,27.38):B(F,15.35,y,z-.31,4.7,.24,H+.31,R)
                west_water(z)
            else:
                for a,b in [((13,17.59),(17.62,17.59)),((17.62,17.59),(17.62,27.41)),((17.62,27.41),(13,27.41))]:
                    run(a,b,z,.18,.66,R)
        for y,sg in ((15,-1),(30,1)):
            if z:
                fascia((13,y),(37,y),z,False)
                for i in range(4):
                    u=13+6*i
                    rail((u,y),(u+3.62,y),z+.21,.958)
                    brick_parapet(u+4.81,y,z,2.38,0)
            # The arcade piers end at the first elevated slab. The two
            # long gallery edges above it carry only a parapet and rails.
            if not z and y==15:
                for x in LOW_ARCADE: pier(x,y+sg*.274,z)
        if z:
            recessed_edge(37,15,30,z,1,[(15.01,16.26),(19.02,20.98),(24.02,25.98)])
        for y in (15.35,20,25):
            if not roof:pier(37.35,y,z)

        if not roof:
            for y in (14.33,30.32 if 0<z<5*H else 30.67):
                if not z:B(T,25,y,RIM+.001,24,.15,.005,D)
                elif z>=5*H:B(T,25,y,z+.015,24,.15,.005,D)
                # Intermediate storeys share one run with commons() across x=37.
                for x in range(15,37,3):light(x,y,z+H-.23)
def atrium(z):
    roof=z==ROOF
    a,b=46,63.5
    with K.tag('方庭连廊',zone='方庭'):
        for xa,xb,ya,yb in [(a,b,15,16.75),(a,b,28.25,30),(a,49.35,16.75,17.54),(60.15,b,16.75,17.54),(a,49.35,27.46,28.25),(60.15,b,27.46,28.25)]:
            slab(xa,xb,ya,yb,z,'paving' if roof else 'floor_tile')
        if z:
            for y,ys in [(16.75,17.54),(28.25,27.46)]:
                for p,q in [((a,ys),(49.35,ys)),((49.35,ys),(49.35,y)),((49.35,y),(60.15,y)),((60.15,y),(60.15,ys)),((60.15,ys),(b,ys))]:
                    fascia(p,q,z)
            recessed_edge(46,17.54,27.46,z,-1,[(18.66,20.46),(24.54,26.34)])
            fascia((63.5,17.54),(63.5,27.46),z,False)
        if roof:
            rail((63.5,17.54),(63.5,27.46),z+.215,.93)
        if not roof:
            if z==0:
                for y in (19.56,25.44):
                    B(E,46.022,y,1.08,.017,.361,.619,'green_frame')
                    B(E,46.034,y,1.48,.009,.268,.08,'sign_white')
                pipe((45.91,17.52,3.11),(45.91,27.44,3.11),.046,'pole_dark')
                B(F,45.73,22.46,2.99,.25,9.97,.11,'galvanized')
                for yy in (18.51,21.56,24.63,26.9):B(F,45.73,yy,2.98,.31,.042,.76,'rail_dark')
            for x in (50.32,59.18):
                if z<5*H:pier(x,16.83,z,True)
            if z==0:
                B(T,63.75,16.69,0,.52,.52,3.71,'plaster_old')
                B(T,63.75,16.69,2.64,.53,.53,.076,D)
            for x in [a-.24,b+.24]:
                for y in ((19.56,) if not z and x>60 else (19.56,25.44)):pier(x,y,z)
            for y in ([16] if not z else [16,29.05]):
                for x in (47.26,50.7,54.75,58.8,62.24):light(x,y,z+H-.212)
            for x in (63.59,):
                for lo,hi in ((17.54,19.32),(19.8,25.2),(25.68,27.46)):
                    if z:rail((x,lo),(x,hi),z+.215,.93)
    if z:return
    with K.tag('跌水池',zone='方庭'):
        # P02. Sections from the east gallery down towards the camera.
        # Tops differ as well as invert levels. No common flat coping across the falls.
        rect(46,63.5,16.74,28.26,-2.10,.18,'pool')
        rect(60.2,63.5,16.75,28.25,-1.92,1.923,'plaza_tile')
        rect(46,60.2,25.14,28.25,-1.92,1.923,'floor_tile')
        rect(46,60.2,16.75,17.82,-1.92,1.923,'pool')
        with K.tag('跌水分池'):
            for lo,hi,h in [(46.26,48.82,-1.80),(48.82,50.42,-1.31),(50.42,59.11,-.82),(59.11,60.17,-.395)]:
                rect(lo,hi,17.82,25.14,-1.92,1.92+h,'pool')
            for x,h,w in [(46.14,-.006,.26),(48.82,-1.115,.16),(50.42,-.625,.16),(59.11,-.31,.15),(60.17,.012,.15)]:
                B(T,x,21.48,-1.92,w,7.32,h+1.92,'pool')
                B(T,x,21.48,h,w+.019,7.32,.033,'step_nose')
                for yy in (17.948,25.012):B(T,x,yy,h+.033,w+.067,.241,.066,'step_nose')
            for x,z0 in [(48.51,-1.80),(50.11,-1.31),(59.5,-.395)]:
                for j in range(7):
                    yy=18.49+j*.996
                    K.cyl(E,x,yy,z0,.041,.033,'tank_steel',12)
                    K.cyl(E,x,yy,z0,.017,.171,'galvanized',12)
            for x,y,z0 in [(47.97,19.02,-1.80),(54.09,21.31,-.82)]:
                B(E,x,y,z0,.49,.49,.014,'rail_dark')
                for k in range(15): B(E,x-.21+.03*k,y,z0+.014,.011,.48,.009,A)
            for k in range(6):
                t=k*2*pi/6
                K.cyl(E,53.03+1.52*cos(t),22.07+1.52*sin(t),-.82,.019,.63+.13*cos(t),A,10)
        for k in range(12):
            B(T,46.89+1.17*k,27.99,.005,.114,1.92,.006,D)
        for j in range(3):
            rect(60.19+j*.34,60.53+j*.34,17.79,23.78,-.34,.354+.112*(2-j),'stone_beige')
            B(T,60.50+j*.34,20.785,.014+.112*(2-j),.041,5.99,.007,D)
        for j in range(2):
            B(T,58.11,17.939+j*.19,-.85,1.89,.189,.871-.157*j,'pool')
        for yy in (17.79,25.16):
            B(T,53.24,yy,-.85,13.96,.097,.868,'pool')

        for j in range(16):display(46.53+j*.865,25.39,.009,pi/2,0 if j<9 else (j+1)%8)
        for j in range(8):display(46.05,18.64+j*.87,.021,pi,j)
        # recessed awning between paired red brick shear walls
        B(F,54.75,16.46,0,6.72,.18,3.33,M)
        B(F,54.75,17.04,3.19,6.77,1.35,.09,'ashlar')
        rail((51.35,17.37),(58.12,17.37),0)
        for xx in (51.61,53.6,55.65,57.86):
            pipe((xx,16.51,2.52),(xx,17.68,3.16),.032,'pole_dark')
        rect(60.58,62.19,23.8,26.6,.01,.17,'soil')
        for j in range(3):plant('竹丛',61.32,24.2+.78*j,.18,.23,.37,j)
def east(z):
    # P04-07. North arm ends at the wet core; south arm continues onto a projecting return stair.
    roof=z==ROOF
    with K.tag('东院',zone='东天井'):
        for x0,x1,y0,y1 in [(72.5,74.34,27.46,30),(81.48,87,22,30),(81.48,84.12,19.71,22)]:
            slab(x0,x1,y0,y1,z,'paving' if roof else 'floor_tile')
        if z:
            for a,b in [((72.5,15),(73.92,15)),((72.5,15),(72.5,27.46)),((72.5,27.46),(74.34,27.46)),((74.34,27.46),(74.34,30)),((74.34,30),(81.48,30)),((81.48,30),(81.48,19.71)),((81.48,19.71),(84.12,19.71)),((84.12,19.71),(84.12,22)),((84.12,22),(87,22))]:
                fascia(a,b,z)
        slab(87,89.16,22,28.71,z,'paving' if roof else 'floor_tile')
        if not roof:
            # Side entry from the return behind the screened edge of the court.
            with K.tag('东厕'):
                for ya,yb in ((22,25.24),(26.64,30.06)):
                    B(I,84.12,(ya+yb)/2,z,.21,yb-ya,H-.21,'bath_tile')
                B(I,84.12,25.94,z+2.38,.21,1.4,H-2.59,'bath_tile')
                B(I,89.05,26.02,z,.21,8.08,H-.21,'bath_tile')
                for yy in (22.12,29.96):
                    B(I,86.57,yy,z,5.01,.21,H-.21,'bath_tile')
                if z:B(F,82.80,22.12,z,2.64,.24,H-.21,R)
                else:
                    # The two brick screens stop at the second-floor beam. The entire lower
                    # portico opens through to the tiled return, with its side-entry throat.
                    B(I,84.12,20.965,z,.21,2.49,H-.21,'bath_tile')
                    B(I,82.8,19.815,z,2.64,.21,H-.21,'bath_tile')
                    B(I,83.72,24.77,.014,.62,.13,2.54,'bath_tile')
                    B(I,83.72,27.05,.014,.62,.13,2.54,'bath_tile')
                    B(I,83.67,25.91,2.54,.7,2.41,.21,'bath_tile')
                    B(F,83.265,25.91,2.52,.065,1.12,.26,'sign_blue')
                    add_text('卫生间',.157,(83.229,25.91,2.65),pi,'sign_white')
                if z:B(F,82.8,22.12,z+2.96,2.65,.28,.75,P)
                B(F,83.98,25.94,z+2.52,.05,.63,.23,'sign_blue')
                add_text('WC' if z else '卫生间',.149,(83.948,25.94,z+2.63),pi,'sign_white')
                B(F,83.22,29.88,z+2.64,1.02,.062,.22,'sign_blue')
                add_text('WC →',.14,(83.22,29.925,z+2.75),pi/2,'sign_white')
                # Solid centre separates the two return passages. Basins face the lobby.
                B(I,87.62,25.92,z,2.81,2.55,H-.21,'bath_tile')
                B(E,86.003,25.92,z+.745,.434,2.27,.127,'stone_beige')
                B(E,86.197,25.92,z+1.15,.059,2.23,.831,'glass_dark')
                for yy in (25.34,26.5):
                    K.cyl(E,85.97,yy,z+.864,.18,.05,'white_frame',24)
                    pipe((86.14,yy,z+.87),(86.14,yy,z+1.04),.017)
                    pipe((86.14,yy,z+1.04),(86.01,yy,z+1.04),.017)
                for side in (-1,1):
                    y0=28.99 if side>0 else 23.01
                    for x in [85.69,86.8,87.91,88.96]:
                        B(I,x,y0,z+.08,.062,1.56,2.02,'door_grey')
                    for x in (86.25,87.36,88.44):
                        B(E,x,y0+side*.14,z+.017,.506,.706,.163,'white_frame')
                        B(I,x,y0-side*.768,z+.128,1.005,.057,1.93,'door_cream')
                        B(E,x+.32,y0-side*.81,z+1.01,.061,.034,.15,S)
                    light(85.18,y0-side*.99,z+3.69)
                B(T,84.1,25.94,z+.015,.28,1.36,.008,D)
            for y in (21.23,24.15):
                if not z:
                    B(F,81.46,y,3.61,.31,1.78,.11,'plaster_old')
                    continue
                for dy,w in [(-.59,.60),(0,.19),(.59,.60)]:
                    B(F,81.4,y+dy,z,.39,w,H,R if z else P)
                for dy in (-.193,.193):
                    for h0,h in [(0,1.55),(1.75,.186),(2.136,H-2.136)]:
                        B(F,81.4,y+dy,z+h0,.39,.198,h,R if z else P)

            # Short return wall alongside the bottom run
            B(T,73.93,13.08,z,.145,.25,3.72,R)
            if z:brick_parapet(77.19,30,z,1.36,0)
            for x in (74.07,78.42):pier(x,30.27,z)
            # At grade the perforated stone wall occupies the first two positions.
            for y in ((15.28,20.87,28.08) if z else (28.08,)):pier(72.16,y,z)

            if z:
                for x in (77.1,79.7): light(x,30.45,z+H-.21)
            if z:
                brick_parapet(74.34,28.73,z,2.54,pi/2)
                brick_parapet(74.03,27.46,z,.62,0)
                brick_parapet(75.36,30,z,2.04,0)
            if z:brick_parapet(72.5,15.79,z,1.48,pi/2)
            for y in (13.68,30.46):
                for x in ((73.32,) if y<15 else (74.8,78.2,81.23)):light(x,y,z+H-.22)
        if not z:
            rect(73.92,78.86,11.16,15,-.23,.225,'plaza_tile')
            rect(72.5,81.48,15,30,-.23,.225,'plaza_tile')
            rect(75.46,81.23,16.71,23.96,.001,.058,'soil')
            for a,b in [((75.46,23.96),(81.23,23.96)),((75.46,16.71),(75.46,23.96)),((75.46,16.71),(81.23,16.71))]:
                run(a,b,.001,.125,.09,'ashlar')
            rect(72.51,74.39,15,19.27,0,.01,'floor_tile')
            rect(72.52,74.39,19.27,29.95,0,.01,'floor_tile')
            for y in (20,23,26,29):B(T,73.42,y,.011,1.05,.096,.006,D)
            rect(74.39,78.01,15,17.45,0,.01,'floor_tile')
            for j in range(6):
                y=15.31+2.04*j
                B(T,72.49,y,0,.77,.58,3.72,'ashlar')
                B(T,72.49,y+1.02,0,.77,1.46,.75,'ashlar')
                B(T,72.49,y+1.02,.75,.82,1.46,.077,'stone_beige')
            B(T,72.49,21.62,2.61,.78,13.25,1.11,'ashlar')
            # Open gallery recess in front of the same WC entrance as the upper floors.
            for ya,yb in ((22.24,25.24),(26.64,29.8)):
                B(T,83.99,(ya+yb)/2,.013,.05,yb-ya,.13,D)
            # The entry from the north reaches the same side passage as upstairs.
            B(T,83.08,29.72,.014,1.85,.16,.006,D)
            rect(81.48,87,14.21,19.71,-.504,.12,'grass')
            rect(84.12,87,19.71,22,-.504,.12,'grass')
        if z<5*H:
            stair(73.92,13.08,z,3.84,3.46,-pi/2,True)
            B(F,75.62,13.08,z,3.4,.095,H,R)
            # Open turning landing beyond the spine
            for sg in (-1,1):
                B(F,74.01,13.08+sg*.071,z,.14,.064,H,'granite_white')
            for yy in (12.34,13.82):light(78.25,yy,z+H/2-.21)
        if z==5*H:
            rail((73.92,13.08),(73.92,15),z)
            # Top flight spine runs through to the canopy soffit.
            B(F,75.65,13.08,z,3.46,.10,H-.335,R)
        if roof:
            # Follow the stair pitch to its end landing. No rectangular canopy beyond the flight.
            for a,b,h1,h2 in ((73.92,77.38,0,1.56),(77.38,EAST_END,1.56,1.56)):
                ya,yb=11.16,15
                p=[(a,ya,z+h1),(b,ya,z+h2),(b,yb,z+h2),(a,yb,z+h1)]
                q=[(u,v,h-.335) for u,v,h in p]
                K.quad(T,*p,'paving')
                K.quad(T,*reversed(q),P)
                for i in (0,2)+( (1,) if b==EAST_END else () ):
                    K.quad(T,p[i],q[i],q[i+1],p[i+1],M)
                    u,v,h=p[i]; x,y,w=p[i+1]
                    K.quad(T,(u,v+.005,h-.087),(u,v+.005,h-.119),(x,y+.005,w-.119),(x,y+.005,w-.087),D)
            # Triangular infill, clipped to the underside of the sloped coping.
            for iy in (13.03,13.13):
                K.face(F,[(73.92,iy,z-.335),(77.38,iy,z-.335),(77.38,iy,z+1.225)],R)
            B(F,77.38,13.08,z-.335,.03,.10,1.56,R)
        else:
            rail((73.92,11.08),(EAST_END-.08,11.08),z)
            B(T,73.17,13.5,z+3.02,.29,3.01,.49,P)
def galleries(z):
    roof=z==ROOF
    m='paving' if roof else 'floor_tile'
    for ya,yb,ranges in [(12,15,[(0,13),(13,37),(37,46),(46,63.5),(63.5,72.5),(72.5,73.92)]),(30,33,[(0,13),(13,37),(37,41.65),(67.85,87)])]:
        for a,b in ranges:
            if a==0:
                # The west end only has a single-width walk along each outer classroom.
                if z:slab(CROSS_RAIL,13,ya,yb,z,m)
                if not roof:coffers(CROSS_RAIL,b,ya,yb,z)
            else:
                if z or a>=37:slab(a,b,ya,yb,z,m)
                if not roof:coffers(a,b,ya,yb,z,37<=a<69 or (z==H and a==13 and ya==30))
    for a,b in [(37,46),(63.5,72.5),(0,13)]:
        if not z and a==37:
            slab(37,46,15,25.9,z,m)
            # Slab terminates at the first tread and the handrail.
        elif a==0:
            if z:
                slab(CROSS_RAIL,13,15,30,z,m)
                slab(WEST_INSET,CROSS_RAIL,*WEST_ENDS,z,m)
            if not roof:
                coffers(CROSS_RAIL,13,15,30,z)
                coffers(WEST_INSET+.33,CROSS_RAIL,*WEST_ENDS,z)
        else:slab(a,b,15,30,z,m)
        if not roof and a!=0:coffers(a+.49 if a==37 else a,b-.49 if a==37 else b,15,30,z,z==0 or z>=2*H or (z==H and a==37))
    west(z)
    atrium(z)
    east(z)
    if roof:return
    if z:
        west_toilets(z)
    with K.tag('管线'):
        for yy in [WEST_CENTRE+4.45,WEST_CENTRE+5.15]:
            tube_pipe(F,[(a,yy,z+h) for a,h in [(8.84,3.74),(8.84,3.29),(8.91,3.22),(12.45,3.22),(12.52,3.29),(12.52,3.74)]],.044,'pipe_red',12)
        for xx in (9.56,11.76):
            B(I,xx,WEST_CENTRE+4.80,z+3.145,.041,1.04,.035,'pole_dark')
            for dy in (4.33,5.27):
                B(I,xx,WEST_CENTRE+dy,z+3.15,.017,.017,.57,'galvanized')
    # P14–16: both upper gallery returns are open above the parapet.
    west_passage(z)
