# SPDX-License-Identifier: GPL-3.0-only
NORTH=43.70
CAB_Y=44.61
BED_Y=CAB_Y-.39
# Measured relative to the previous cabinet backs. North is +Y.
SETIN={-1:2.,1:1.}
# The west door is the first opening of the north classroom, never a separate porch.
NORTH_CLASS_FACE=33.0
# Measured at the opposing faces of the west landing fascias.
WEST_CENTRE=22.50
WEST_OPENING=18.0
WEST_CORE=14.0
WATER_WIDTH=10.0
WATER_ENDS=tuple(WEST_CENTRE+sg*WATER_WIDTH/2 for sg in (-1,1))
WEST_INSET=3.0
WALK_CLEAR=2.05
WALK_SKIRT=.0345
WALK_EDGE=.105
LANDING_DEPTH=WALK_CLEAR+WALK_SKIRT+WALK_EDGE
CROSS_WALK=2*WALK_CLEAR
COURT_RAIL=13.
CROSS_RAIL=COURT_RAIL-2*.21-CROSS_WALK
WEST_START=3.12+1.50
LANDING_EDGE=WEST_CENTRE+WEST_OPENING/2+WALK_EDGE
WEST_DOOR=LANDING_EDGE+LANDING_DEPTH
SOUTH_DOOR=2*WEST_CENTRE-WEST_DOOR
AC_SPLIT=WEST_DOOR+3.21
EAST_END=78.86
WEST_BAYS=((SOUTH_DOOR,SOUTH_DOOR+LANDING_DEPTH),(LANDING_EDGE,WEST_DOOR))
AC_NEAR=WEST_DOOR+1.46
AC_FAR=AC_NEAR+4.50
# Keep the two flanking piers flush with the toilet side walls.
OUTER_PIER=WEST_CORE/2-.475
WEST_ENDS=tuple(WEST_CENTRE+sg*WEST_CORE/2 for sg in (-1,1))
WEST_STEP=.15
WEST_RISE=5*WEST_STEP
WEST_RUN=.28
WEST_APRON=WEST_START-4*WEST_RUN
def west_offset(x):
    return WEST_RISE*min(1,max(0,(WEST_START-x)/(WEST_START-WEST_APRON)))
def west_flight(ya,yb,z,inside=False):
    # Flat high landing, four intermediate treads and a fifth rise to the landing.
    for i in range(1,6):
        x1=(3.12 if inside else WEST_START)-(i-1)*WEST_RUN
        x0=x1-WEST_RUN if i<5 else (.14 if inside else -.085)
        zt=z+WEST_STEP*i
        if inside:
            rect(x0,x1,ya,yb,z+.014,i*WEST_STEP-.014,P)
        else:
            rect(x0,x1,ya,yb,zt-.242,.242,P)
        rect(x0,x1,ya,yb,zt,.014,'room_floor' if inside else ('floor_tile' if i==5 else 'step_taupe'))
        rect(x1-.045,x1-.012,ya+.01,yb-.01,zt+.014,.003,'step_nose')
def west_balconies(z,roof=False):
    for ya,yb in WEST_BAYS:
        near,far=(ya,yb) if ya>20 else (yb,ya)
        end=WEST_ENDS[int(ya>20)]
        x=-.085
        mid=(ya+yb)/2
        if roof:
            slab(x,WEST_START,ya,yb,z,'paving')
            for a,b in [((x,ya),(x,yb)),((x,near),(CROSS_RAIL,near)),((x,far),(0,far))]:
                run(a,b,z-.31,.21,.42,M)
                run(a,b,z+.1,.21,.62,R)
                run(a,b,z+.72,.28,.066,M)
        else:
            west_flight(ya,yb,z)
            top=z+WEST_RISE
            for a,b in [((x,ya),(x,yb)),((x,near),(WEST_APRON,near)),((x,far),(0,far))]:
                run(a,b,top-.31,.21,.42,M)
                run(a,b,top-.391,.136,.082,'granite_white')
            B(F,.076,mid,top+.096,.315,yb-ya-.11,.657,R)
            B(F,.076,mid,top+.753,.359,yb-ya-.067,.069,'stone_beige')
            B(F,.076,mid,top+.822,.263,yb-ya-.19,.023,'soil')
            rail((.126,near),(WEST_APRON,near),top+.098,.985)
            rail((x,far),(.19,far),top+.113,.93)
            B(F,.076,mid,top+.868,.052,yb-ya-.18,.043,'stone_beige')
            for y in (ya+.163,yb-.163):
                B(F,.076,y,top+.753,.033,.034,.129,S)
            B(T,1.35,far,top+.014,1.17,.234,.009,'granite_white')
            # Continuous inclined soffit, tiled string and metal balusters.
            def ramp(v0,v1,off,h,mat):
                p=[(WEST_APRON,v0,top+off),(WEST_START,v0,z+off),(WEST_START,v1,z+off),(WEST_APRON,v1,top+off)]
                q=[(u,v,w-h) for u,v,w in p]
                K.quad(T,*p,mat)
                K.quad(T,*reversed(q),mat)
                for j in range(4):K.quad(T,p[j-1],q[j-1],q[j],p[j],mat)
            ramp(ya,yb,-.092,.22,P)
            ramp(near-WALK_EDGE,near+WALK_EDGE,.11,.5,M)
            with K.tag('栏杆'):
                for dz,r in ((1.083,.028),(.903,.014),(.178,.014)):
                    pipe((WEST_APRON,near,top+dz),(WEST_START,near,z+dz),r)
                for j in range(1,10):
                    frac=j/10
                    xx=WEST_APRON+(WEST_START-WEST_APRON)*frac
                    B(F,xx,near,top-WEST_RISE*frac+.1,.018,.018,.983,S)
        level=z if roof else z+WEST_RISE
        K.cyl(F,.68,mid,level-.287,.173,.05,'metal_white',24)
        B(T,1.635,mid,level-.395,.17,yb-ya,.19,P)
        # The red-marked strip is open from the facade to the transverse gallery.
        slab(WEST_START,CROSS_RAIL,ya,yb,z,'paving' if roof else 'floor_tile')
        if not roof:
            run((WEST_START,near),(CROSS_RAIL,near),z-.31,.21,.42,M)
            run((WEST_START,near),(CROSS_RAIL,near),z-.391,.136,.082,'granite_white')
            rail((WEST_START,near),(CROSS_RAIL,near),z+.098,.985)
            for xx in (2.85,6.49):
                K.cyl(F,xx,mid,z+west_offset(xx)-.287,.139,.05,'metal_white',24)
            B(T,6.01,mid,z-.389,.17,yb-ya,.19,P)
        fascia((CROSS_RAIL,min(end,near)),(CROSS_RAIL,max(end,near)),z,not roof)
        run((WEST_INSET,end),(CROSS_RAIL,end),z-.34,.186,.41,M)
        if roof:
            for a,b in [((CROSS_RAIL,near),(CROSS_RAIL,end)),((CROSS_RAIL,end),(WEST_INSET,end))]:
                run(a,b,z+.07,.19,.67,M)
                run(a,b,z+.74,.245,.052,'granite_white')
        else:
            # Side wall closes this edge.
            # Finish the lower route to the first riser. Stop before the open edge.
            edge_sign=-1 if ya>20 else 1
            trim_y=near-edge_sign*.28
            B(T,(WEST_START+CROSS_RAIL+.31)/2,trim_y,z+.014,CROSS_RAIL+.31-WEST_START,.114,.005,D)
            for j in range(1,6):
                x1=WEST_START-(j-1)*WEST_RUN
                x0=x1-WEST_RUN if j<5 else .25
                B(T,(x0+x1)/2,trim_y,z+.014+j*WEST_STEP,x1-x0,.114,.005,D)
            B(T,CROSS_RAIL+.31,(end+trim_y)/2,z+.014,.114,abs(end-trim_y)+.114,.005,D)

def west_passage(z):
    piers=tuple((WEST_CENTRE+dy,w) for dy,w in ((-OUTER_PIER,.95),(-4.215,1.03),(4.215,1.03),(OUTER_PIER,.95)))
    if z>0:
        B(F,.13,SOUTH_DOOR-.15,z,.26,.30,H,R)
        for lo,hi in ((WEST_DOOR,AC_NEAR-.63),(AC_NEAR+.63,AC_SPLIT)):
            B(F,0,(lo+hi)/2,z,.28,hi-lo,H,R)
        B(F,0,AC_NEAR,z+2.65,.28,1.26,H-2.65,R)
        win(F,I,0,AC_NEAR,z+.014,1.26,2.64,-pi/2,A,'glass_room',.083,2,2,None)
        B(F,-.475,AC_NEAR,z-.154,.834,1.96,.184,M)
        rail((-.855,AC_NEAR-.95),(-.855,AC_NEAR+.95),z+.037,.85)
        for y in (AC_NEAR-.95,AC_NEAR+.95):rail((-.803,y),(0,y),z+.039,.85)
        ac(-.49,AC_NEAR-.18,z+.095,-pi/2)
        tube_pipe(E,[(x,AC_NEAR+dy,z+dz) for x,dy,dz in [
            (-.49,-.57,.28),(-.35,-.64,.37),(-.23,-.74,.64),(-.2,-.89,1.31),
            (-.19,-.95,1.78),(-.11,-.99,1.86)]],.031,'pole_dark')
        for y in (SOUTH_DOOR-.16,WEST_DOOR+.16):B(F,-.054,y,z,.19,.43,H,R)
        for y in (WEST_CENTRE-5.39,WEST_CENTRE+5.39):
            B(F,WEST_INSET+(.14),y,z+.17,.1,1.32,3.53,'glassblock')
            for h in (0,3.7):B(F,WEST_INSET+(.14),y,z+h,.28,1.32,.23,R)
            B(F,WEST_INSET+(.01),y,z+.06,.13,1.32,.09,M)
        B(F,WEST_INSET+(.085),WEST_CENTRE,z,.28,7.40,2.32,R)
        win(F,I,WEST_INSET+(.11),WEST_CENTRE,z+2.32,7.40,.68,-pi/2,A,'glass_room',.055,8,1,None)
        for y in (WEST_CENTRE-3.23,WEST_CENTRE+3.23):
            B(F,WEST_INSET+(.051),y,z+2.37,.052,.377,.42,'rail_dark')
            for j in range(7):B(F,WEST_INSET+(.018),y,z+2.39+.055*j,.026,.377,.014,A)
        B(F,WEST_INSET+(.085),WEST_CENTRE,z+3,.28,7.40,H-3,R)
        B(F,WEST_INSET+(-.113),WEST_CENTRE,z+3.02,.15,8.43,.105,M)
        for y,w in piers:B(T,WEST_INSET+(.07),y,z,.38,w,H,R)
        west_balconies(z)
        if z==H:
            B(F,WEST_INSET+(-.079),WEST_CENTRE,z+.233,.06,8.43,.106,M)
            B(T,WEST_INSET+(.25),WEST_CENTRE,z-.356,.50,7.68,.35,R)
            for yy in (WEST_CENTRE-3.49,WEST_CENTRE,WEST_CENTRE+3.49):
                B(T,WEST_INSET+(1.846),yy,z-.437,2.772,.167,.233,P)
            pipe((WEST_INSET+.084,WEST_CENTRE-3.70,z-.459),(WEST_INSET+.084,WEST_CENTRE+3.70,z-.459),.039,'metal_white')
    else:
        for y,w in piers[:-1]:
            B(F,WEST_INSET+(.07),y,-DROP,.84,w+.09,H+DROP,R)
            B(F,WEST_INSET+(.07),y,-DROP,.87,w+.126,.94,'ashlar')
        B(T,WEST_INSET+(.181),WEST_CENTRE+OUTER_PIER,-DROP,.82,.82,H+DROP,'concrete')
        B(T,WEST_INSET+(.195),WEST_CENTRE+5.39,-DROP,.388,1.32,.96,'ashlar')
        B(T,WEST_INSET+(.195),WEST_CENTRE+5.39,-DROP+.96,.434,1.34,.043,'granite_white')
        for y in (SOUTH_DOOR+1.29,WEST_DOOR-1.49):
            pipe((.01,y,2.74),(11,y,2.74),.052,'pipe_red')
            pipe((.01,y-.16,2.76),(11,y-.16,2.76),.031,'galvanized')
            for x in (.3,1.36,2.41,4.07,5.82,7.19,9.8):
                for dy in (-.241,.12):B(T,x,y+dy,2.654,.02,.021,1.076+west_offset(x),'rail_dark')
                B(T,x,y-.06,2.644,.033,.391,.031,'rail_dark')
        # Curtain wall turns into the entrance, perpendicular to the street.
        Y=NORTH_CLASS_FACE
        for h,ht in ((0,.78),(2.67,.94),(5.41,.92)):
            B(F,5.56,Y,-DROP+h,11.12,.25,ht,P)
        for left,right in ((.21,3.32),(3.94,7.23),(7.85,10.84)):
            xx=(left+right)/2
            for h,ht in ((.78,1.89),(3.61,1.80)):
                win(F,I,xx,Y,-DROP+h,right-left,ht,0,A,'glass_room',.085,4,1,None)
                B(F,xx,Y-.067,-DROP+h+ht-.49,right-left,.061,.055,A)
                if h<1:
                    for j in range(34):
                        B(I,left+(j+.5)*(right-left)/34,Y+.135+.014*sin(j*2),-DROP+h+.04,(right-left)/34+.007,.061,ht-.097,'fabric_dark' if j%3 else 'galvanized')
        for x,w in ((.105,.21),(3.63,.62),(7.54,.62),(10.98,.28)):
            B(T,x,Y,-DROP,w,.39,H+DROP,'plaster_old')
        for x in (2.62,6.58):
            ac(x,Y-.35,-DROP+2.817,0)
            pipe((x+.51,Y-.223,-DROP+3.03),(x+.51,Y-.223,2.75),.022,'pvc_white')
        # The ground-floor window wall now meets the same outside brick corner.
        # Its south face borders the covered passage instead of crossing it.
        B(T,5.56,Y,-DROP,11.12,.265,.16,D)
        # Align the machines with the first square support and leave the side bay open.
        for x in (3.65,7.80,11.95):
            B(T,x,12.445,-DROP,.75,.75,H+DROP,'plaster_old')
            B(T,x,12.445,-DROP,.769,.769,.134,D)
            for dh in (1.24,2.48,3.72,4.96):
                B(T,x,12.445,-DROP+dh,.755,.755,.011,'ashlar')
        with K.tag('售卖机'):
            B(E,4.52,12.53,COURT+.003,.97,.74,1.94,'metal_white')
            B(E,4.52,12.911,COURT+.406,.87,.021,1.39,'sign_red')
            B(E,4.52,12.926,COURT+1.266,.76,.015,.45,'glass_dark')
            for xx,yy in ((2.85,12.54),):
                B(E,xx,yy,COURT+.006,.84,1.08,1.97,'metal_white')
                # Shelves, panel and bottle labels are geometry so they remain legible obliquely.
                B(E,xx-.431,yy,COURT-.014+.743,.024,.984,1.118,'tank_steel')
                for dy in (-.507,.507):B(E,xx-.476,yy+dy,COURT-.014+.05,.126,.065,1.94,'metal_white')
                for j in range(5):
                    h=COURT-.014+.746+.224*j
                    B(E,xx-.485,yy,h,.124,.979,.049,'granite_white')
                    for k in range(10):
                        y0=yy-.431+k*.096
                        m=['sign_blue','sign_red','green_frame','sign_white','road_yellow','sign_white'][(j*3+k//2)%6]
                        K.cyl(E,xx-.483,y0,h+.049,.032,.121,'frosted_window',12)
                        K.cyl(E,xx-.483,y0,h+.082,.033,.062,m,12)
                        K.cyl(E,xx-.483,y0,h+.17,.032,.021,'frosted_window',12,r_top=.015)
                        K.cyl(E,xx-.483,y0,h+.191,.016,.017,m,12)
                        B(E,xx-.549,y0,h+.012,.01,.062,.026,'rail_dark')
                        B(E,xx-.555,y0,h+.018,.006,.034,.013,'lamp_lens')
                B(E,xx-.49,yy,COURT-.014+1.864,.134,.991,.124,'metal_white')
                B(E,xx-.49,yy,COURT-.014+.052,.134,.99,.695,'metal_white')
                B(E,xx-.561,yy,COURT-.014+.199,.017,.795,.16,'rail_dark')
                B(E,xx-.571,yy,COURT-.014+.331,.021,.78,.032,A)
                B(E,xx-.558,yy+.273,COURT-.014+.49,.02,.172,.19,'tank_steel')
                B(E,xx-.57,yy+.273,COURT-.014+.51,.013,.14,.14,'glass_dark')
                for j in range(6):B(E,xx-.56,yy-.215,COURT-.014+.54+.017*j,.008,.267,.005,A)

def north_entry(z):
    # blade towers either side of the recessed gallery
    roof=z==ROOF
    for x,sg,yend in [(41.65,1,NORTH),(67.85,-1,NORTH)]:
        xx=x+1.8*sg
        if roof:
            slab(xx-1.8,xx+1.8,30,yend,z,'paving')
            continue
        slab(xx-1.8,xx+1.8,30,yend-5.25,z)
        if z<5*H:
            stair(xx,yend-5.25,z,3.12,3.52)
            light(xx,yend-5.85,z+H-.21)
            for j in range(0 if x<50 else 3):
                B(I,xx-1.54*sg,yend-4.8+j*1.17,z+1.91+.52*j,.053,.78,.94,D)
                B(I,xx-1.504*sg,yend-4.8+j*1.17,z+1.946+.52*j,.024,.71,.868,'door_cream')
        else: rail((xx+(1.6 if x<50 else -1.6),yend-5.25),(xx,yend-5.25),z)
        startwall=37 if x<50 and not z else 33
        B(F,x+.12*sg,(yend+startwall)/2,z,.24,yend-startwall,H,M)
        if z==0:
            B(F,xx,yend-.105,-.3,2.82,.25,.67,M)
        B(I,x+.253*sg,(yend+startwall)/2,z,.026,yend-startwall,H,P)
        if x>50:B(F,xx,yend-.24,z+H-.36,3.6,.38,.36,P)
        xi=x+sg*3.49
        if x<50:
            B(F,xi,(34+yend)/2,z,.22,yend-34,H,M)
            B(I,xi-.122*sg,(34+yend)/2,z,.025,yend-34,H,P)
        yc=yend-3.6
        for ya,yb in ([(34,yc-.53),(yc+.53,yend)] if x>50 else []):
            B(F,xi,(ya+yb)/2,z,.22,yb-ya,H,M)
            B(I,xi-.122*sg,(ya+yb)/2,z,.025,yb-ya,H,P)
        if x>50:
            B(F,xi,yc,z,.22,1.06,1.5,M)
            win(F,I,xi,yc,z+1.5,1.06,.62,0.5*pi*sg,A,'glass_dark',.07,1,1,None)
            B(F,xi,yc,z+2.12,.22,1.06,H-2.12,M)
        for du in (.2,3.4):B(F,x+du*sg,yend-.13,z,.4,.26,H,M)
        if x<50:
            win(F,I,xx,yend-.14,z,2.8,H,pi,A,'clear_day',.13,1,5,None,False,False)
            for dx in (-.97,.91):
                B(F,xx+dx,yend-.21,z,.052,.11,H,A)
            for j in range(4):
                B(F,xx,yend-.256,z+H/2+.115+.226*j,2.7,.048,.044,A)
            B(F,xx,yend-.31,z+H/2+1.008,2.69,.092,.061,A)
            if z==0:light(xx,yend-1.08,z+H+1.71)
            else:light(xx,yend-1.08,z+H-.11)
        else:win(F,I,xx,yend-.14,z,2.8,H,pi,A,'glass_strip',.13,1,5,None,False,False)
        for d in (-1.16,1.16):
            if x<50:continue
            B(F,xx+d,yend-.014,z,.055,.17,H,A)
        for i in range(5 if x>50 else 0):
            B(F,xx,yend-.01,z+i*H/5,2.82,.14,.053,A)
    # Clear opening measured BETWEEN tower faces, at x = 45.25 and 64.25.
    a,b=45.25,64.25
    extension=2.96
    slab(a,b,30,37,z,'paving' if roof else 'floor_tile')
    slab(a,b,37,37+extension,z,'paving' if roof else 'floor_tile')
    for xa,xb,side in [(a,49.05,1),(60.45,b,-1)]:
        if z>0:
            slab(xa,xb,39.96,41.37,z)
            fascia((xa,41.28),(xb,41.28),z,not roof)
            x=xb if side>0 else xa
            fascia((x,39.96),(x,41.28),z,not roof)
        if not roof:
            light((xa+xb)/2,40.48,z+H-.21)
            if z:ac((xa+.33 if side==1 else xb-.33),40.5,z+1.84,side*pi/2)
    if z:
        fascia((49.05,39.87),(60.45,39.87),z,not roof)
        B(T,54.75,39.74,z-.68,11.4,.43,.14,M)
    if roof:return
    for xx in (48.86,60.64):
        B(T,xx,39.41,z,.56,.73,H,R if z else 'white_tile')
        if z==0:
            for i in range(1,5):B(F,xx,39.41,z+.68*i,.572,.736,.012,'granite_white')
    for xx in (46.9,50.68,54.75,58.82,62.6):
        for yy in (38.66,36.56,33.6):light(xx,yy,z+H-.21)
    for xx in (48.86,52.79,56.71,60.64):
        B(T,xx,34.89,z+H-.46,.2,9.78,.25,P)
    if z:
        for x in (45.42,49.02,52.71,56.79,60.48,64.08):
            B(F,x,32.95,z,.34,.34,H-.21,R)
        for x,w in [(47.22,3.26),(50.865,3.35),(58.635,3.35),(62.28,3.26)]:
            win(F,I,x,32.95,z+.91,w,2.08,pi,A,'glass_room',.08,4,2)
            B(F,x,32.95,z,w,.24,.91,P)
            B(F,x,32.95,z+2.99,w,.24,H-3.2,P)
        B(F,54.75,32.95,z+2.74,3.74,.24,H-2.95,P)
        for x in (52.08,57.42):
            B(I,x,30.58,z+2.96,.19,.17,.46,'aluminium')
    else:
        for k in range(3):
            B(T,54.75,40.14+.36*k,-.49,19,.36,.37-.12*k,'granite_white')
            B(T,54.75,40.291+.36*k,-.121-.12*k,19,.036,.006,D)
        for x in (47.1,62.4):
            B(T,x,34.16,z,.65,.65,3.72,P)
        for k in range(13):
            B(I,54.75,30.68+.714*k,.015,18.9,.048,.004,'floor_border')
        B(E,54.75,40.27,-.073,.47,.028,.105,'road_yellow')


def stairs_wing(a,y,depth,sg,z):
    x=a+1.8;t=0 if sg==1 else pi
    def v(d):return y+sg*d
    def deck(i,j):
        slab(a,a+3.6,*sorted((v(i),v(j))),z,'paving' if z==ROOF else 'floor_tile')
    if z==ROOF:
        deck(0,depth)
        return
    start=depth-5.21
    deck(0 if z or sg>0 else 4.29,start)
    if z<5*H:stair(x,v(start),z,3.36,3.52,t,out=(not z and sg<0))
    else:rail((x,v(start)),(x-1.66*sg,v(start)),z)
    for edge in [a+.07,a+3.53]:
        if sg<0 and not z:
            B(T,edge,9.85,z,.14,4.3,H,P)
            rail((edge,4.05),(edge,7.70),.014,1.09)
        else:B(T,edge,v(depth/2),z,.14,depth,H,P)
    if x==17.6 and sg==1:
        B(F,x,v(depth-.12),z-.21,3.32,.22,1.08,R)
        rail((x-1.59,v(depth-.06)),(x+1.59,v(depth-.06)),z+.87,.47)
        if z:ac(x-1.04,v(depth-.46),z+.87,pi)
    else:win(F,I,x,v(depth-.13),z,3.32,H,pi-t,A,'glass_room',.11,3,4,None)
    for dx in (-1.69,1.69):
        B(F,x+dx,v(depth),z,.25,.45,H,R)
    B(F,x,v(depth+.125),z-.31,3.38,.28,.43,M)
    light(x,v(start-1),z+H-.21)
    for j in range(4):
        B(I,a+.16,v(start+.4+j*1.04),z+1.95+.21*j,.04,.74,.81,D)
        B(I,a+.186,v(start+.4+j*1.04),z+1.98+.21*j,.03,.68,.75,'door_cream')

def wings(lv):
    z=lv*H; roof=lv==6
    for sg,y,zone in [(1,NORTH_CLASS_FACE,'北翼'),(-1,12,'南翼')]:
        with K.tag(zone=zone):
            spans=([(0,15.8,NORTH,2),(19.4,29.4,NORTH,4),(29.4,41.65,NORTH,6),(67.85,81.5,NORTH,8),(81.5,93.8,NORTH,10)]
                   if sg==1 else [(0,15.8,0,1),(19.4,30.6,0,3),(30.6,39.15,0,5),(42.75,55,6,7),(55,67.75,6,9),(67.75,EAST_END,1,11)])
            if lv==5:
                spans=([(0,7.9,NORTH,2),(7.9,15.8,NORTH,4),(19.4,29.4,NORTH,6),(29.4,41.65,NORTH,8),(67.85,81.5,NORTH,10),(81.5,93.8,NORTH,12)]
                        if sg==1 else [(0,7.9,0,1),(7.9,15.8,0,3),(19.4,30.6,0,5),(30.6,39.15,0,7),(42.75,51.6,6,9),(51.6,59.7,6,11),(59.7,67.75,6,13),(67.75,EAST_END,1,15)])
            stairs_wing(15.8,y,abs(y-(NORTH if sg==1 else 0)),sg,z)
            if sg==-1:
                slab(39.15,42.75,0,12,z,'paving' if roof else 'room_floor')
                if not roof:
                    front((39.15,0),(42.75,0),z,1)
                    study_return(lv,z)
            normal_y=y
            for a,b,end,no in spans:
                y=normal_y
                if lv and b<=15.8:
                    y=WEST_DOOR if sg>0 else SOUTH_DOOR
                    slab(max(CROSS_RAIL,a),b,*sorted((normal_y,y)),z,'paving' if roof else 'floor_tile')
                c,d=sorted((y,end))
                if sg<0 and a==67.75:
                    # Court-facing stair edge and south gallery share Y=15.00.
                    d=9.02
                    slab(a,b,c,d,z,'paving' if roof else 'room_floor')
                    slab(a,b,d,11.16,z,'paving' if roof else 'floor_tile')
                    slab(a,73.92,11.16,12,z,'paving' if roof else 'floor_tile')
                elif not lv and sg<0 and a<39:
                    if b>37:slab(37,b,0,4,z,'room_floor')
                    # The west parking floor is built at the level of the lower plaza.
                    if b>37:slab(37,b,4,12,z,'room_floor')
                else:slab(a,b,c,d,z,'paving' if roof else 'room_floor')
                left,right=((b,end),(a,end)) if sg>0 else ((a,end),(b,end))
                if roof:
                    run(left,right,z,.23,.79,R if a<16 or sg<0 else M)
                    run(left,right,z+.79,.31,.075,M)
                    continue
                if not lv and sg<0 and a<39:
                    # No second colonnade behind the vending machines or against
                    # the stair enclosure. Adjacent spans share one support.
                    for xx in {0:(7.90,),19.4:(25,30.28),30.6:(34.875,38.83)}[a]:
                        pier(xx,1.1,z)
                        if xx<37:B(T,xx,1.1,-1.24,.50,.50,1.24,P)
                    for yy in (1.1,6.37,11.76):B(T,(a+b)/2,yy,3.17,b-a,.34,.56,P)
                    # Open above the sloped verge to the rear path.
                    continue
                if not lv and sg<0 and a in (42.75,55,67.75):
                    if a==55:
                        lab_exit(z)
                        continue
                    if a==42.75:
                        front(left,right,z,3)
                        B(I,48.87,11.86,0,12.25,.26,H,P)
                        continue
                front(left,right,z,max(2,round((b-a)/3.65)),'fin' if sg==1 and a>16 else 'brick')
                # East teaching room set back behind the column line. The last bay abuts the open stairs.
                if sg>0 and a<37 and not z:
                    # Keep the service rooms set back from the high edge of the west court
                    if a==29.4:
                        north_glass(a,37)
                        B(I,37.08,38.35,0,.16,10.7,H-.21,P)
                        B(I,41.53,40.35,0,.16,6.70,H-.21,P)
                    else:north_glass(11.12 if a==0 else a,b)
                elif sg>0 and 0<lv<5 and a in (19.4,29.4):
                    # P27. Only the brick umbrella niche returns into the room. Keep the door
                    # faces and classroom windows on a single wall along the three tile aisle.
                    line=32.30
                    teaching(a,b,line,sg,d-line-.25,z,(lv+1)*100+no)
                    if a==19.4:
                        B(I,a+.08,32.65,z,.16,.70,H-.21,P)
                        B(I,a+.08,32.65,z,.19,.70,1.17,R)
                elif sg<0 and a==67.75:
                    teaching(a,b,9.02,sg,7.77,z,(lv+1)*100+no if lv else None)
                    for xx in (67.83,EAST_END-.08):B(I,xx,10.09,z,.16,2.14,H-.21,P)
                    B(T,(67.75+EAST_END)/2,10.925,z+.014,EAST_END-67.91,.132,.006,D)
                    for xx in (69.08,73.26,77.04):light(xx,10.25,z+3.69)
                    for x0 in (71.37,76.54):
                        B(I,x0,9.48,z,.23,.88,3.72,P)
                        B(I,x0,9.48,z,.26,.9,1.13,R)
                    B(I,73.955,10.32,z+2.98,5.37,.34,.74,P)
                    B(F,71.02,9.14,z,.11,.12,H-.21,'pipe_red')
                    if not z:continue
                    B(F,69.11,9.19,z+2.51,.48,.064,.16,'green_frame')
                    add_text('← 出口',.091,(69.11,9.234,z+2.59),pi/2,'sign_white')
                    B(F,71.29,8.83,z+.47,.61,.12,.45,'door_grey')
                elif sg<0 and a==42.75 and z>0 and lv<5:
                    # P25. Two adjoining classrooms sharing the tiered classroom return.
                    teaching(a,b,y,sg,d-c-.25,z,(lv+1)*100+no)
                    class_bay(z,lv)
                else:
                    teaching(a,b,y,sg,d-c-.25,z,(lv+1)*100+no if lv else None)
                if (a==0 and lv and lv<5) or (sg<0 and a in (42.75,55) and 0<lv<5):
                    tier_floor(a,b,c,d,z,sg,6 if a==0 else 5)
                elif (lv,no) in [(2,5),(1,6),(1,4),(2,8),(3,6),(4,11)]:
                    classroom(a,b,c+(.48 if a==29.4 else .71) if sg>0 and a in (19.4,29.4) else c,d,z)
                else:
                    for k in range(1,round((b-a)/3.5)):
                        B(I,a+k*3.5,(c+d)/2,z+H-.49,.24,d-c,.28,P)
            y=normal_y
            if sg>0 and not z:
                # The glazed base protects the north edge. No rail through the windows.
                for x in (21.25,27.19,33.26):
                    B(T,x,32.82,RIM,.45,.36,H-RIM-.21,'plaster_old')
                    B(T,x,32.82,RIM,.46,.37,.138,D)
            if roof:continue
            for xx,end,angle in [(0,NORTH if sg>0 else 0,-pi/2),(93.8 if sg>0 else EAST_END,43.7 if sg>0 else 1,pi/2)]:
                # external wrap of end wall, narrow projecting balconies
                for k in range(3):
                    start=11.16 if xx==EAST_END else y
                    yy=start+(end-start)*(k+.5)/3
                    s=-1 if xx==0 else 1
                    width=abs(end-start)/3
                    if xx==EAST_END:
                        B(F,xx,yy,z,.26,width,H,R)
                        continue
                    if xx==0 and sg>0:
                        # Two service platforms in total. The nearer one is on the door return.
                        if not z or k!=1:
                            if k==0 and not z:
                                # Full brick return. The single slit is above the stone base.
                                sill=COURT+2.96
                                ya=NORTH_CLASS_FACE+1.25
                                yb=ya+.77
                                B(F,0,(NORTH+NORTH_CLASS_FACE)/2,0,.28,NORTH-NORTH_CLASS_FACE,sill,R)
                                for aa,bb in [(NORTH_CLASS_FACE,ya),(yb,NORTH)]:
                                    B(F,0,(aa+bb)/2,sill,.28,bb-aa,1.43,R)
                                B(F,0,(NORTH+NORTH_CLASS_FACE)/2,sill+1.43,.28,NORTH-NORTH_CLASS_FACE,H-sill-1.43,R)
                                win(F,I,0,(ya+yb)/2,sill,.77,1.43,-pi/2,A,'glass_room',.075,1,2,None)
                            if z:
                                a0,b0=(AC_SPLIT,AC_FAR-1.74) if k==0 else (AC_FAR+1.74,NORTH)
                                B(F,0,(a0+b0)/2,z,.28,b0-a0,H,R)
                            continue
                        yy=AC_FAR
                        width=3.48
                    if xx==0 and sg<0:
                        ya,yb=[(9.78,SOUTH_DOOR if lv else 12),(5.78,9.78),(0,5.78)][k]
                        width=yb-ya
                        yy=(ya+yb)/2
                    if xx==93.8 and k!=0:
                        B(F,xx,yy,z,.28,width,H,R)
                        continue
                    if k==0 and xx==93.8:
                        B(F,93.8,yy,z,.28,width,H,R)
                    elif k==0 or not z:
                        B(F,xx,yy,z,.28,width,H,R)
                    else:
                        for dy in (-1,1):B(F,xx,yy+dy*(width+1.4)/4,z,.28,(width-1.4)/2,H,R)
                        B(F,xx,yy,z+2.83,.28,1.4,H-2.83,R)
                    if z>0 and k!=0:
                        win(F,I,xx,yy,z+.014,1.4,2.82,angle,A,'glass_room',.08,2,2,None)
                        B(T,xx+.69*s,yy,z-.18,1.3,2.04,.18,M)
                        rail((xx+1.29*s,yy-1),(xx+1.29*s,yy+1),z)
                        for dy in (-1,1):rail((xx,yy+dy),(xx+1.29*s,yy+dy),z)
    if not roof:
        for x in (42.63,67.87):B(F,x,3.5,z,.24,5,H,R)
        B(F,42.63,.5,z,.24,1,H,R)

def rotunda(lv):
    z=lv*H;cx,cy=111,27.5;rw=8.8;rg=11.05
    def arc(a,b,h,k,u,v,m,group=F):
        K.arc_solid(group,cx,cy,a,b,z+h,z+k,u,v,m,max(6,round(42*(v-u))))
    def polar(r,t):return cx+r*cos(t),cy+r*sin(t)
    def ring(a,b,h,k,m):
        arc(a,b,h,k,0,2*pi,m)
    drum_facade(lv,z)
    if lv==5:
        K.cyl(T,cx,cy,z-.23,9,.23,P,256)
        K.disc(T,cx,cy,z+.006,9,'paving',256)
        arc(9,rg+.05,-.23,0,pi-.326,3*pi-.91,P,T)
        arc(9,rg-.26,0,.006,pi-.326,3*pi-.91,'paving',T)
        arc(rg-.27,rg+.05,0,.95,pi-.326,3*pi-.91,M)
        arc(rg-.30,rg+.09,.95,1.03,pi-.326,3*pi-.91,M)
        for a in [pi-.326,pi-.8]:rail(polar(9,a),polar(rg-.26,a),z)
        for j in range(12):
            a=pi-.91+.048667*j
            rail(polar(8.99,a),polar(8.99,a+.048667),z)
        return
    # slab and real radial openings
    K.cyl(T,cx,cy,z-.205,rw,.205,P,256)
    K.disc(T,cx,cy,z+.013,rw,'room_floor',256)
    last=0
    for i in range(24):
        t=i*pi/12
        if i==(2 if lv else 1):
            for theta in ([.415,.617] if lv else [.22]):
                left,right=theta-.069,theta+.069
                arc(rw-.29,rw,-.2,H-.21,last,left,R)
                arc(rw-.32,rw-.29,0,H-.21,last,left,P,I)
                arc(rw-.32,rw,2.09,H-.21,left,right,R)
                last=right
            continue
        if lv==1 and i==12:
            # Narrow glazed bay between the two existing gallery windows.
            tw=pi-.134
            lo,hi=tw-.046,tw+.046
            arc(rw-.29,rw,-.2,H-.21,last,lo,R)
            arc(rw-.32,rw-.29,0,H-.21,last,lo,P,I)
            arc(rw-.32,rw,-.2,.69,lo,hi,R)
            arc(rw-.32,rw,2.97,H-.21,lo,hi,R)
            win(F,I,*polar(rw-.14,tw),z+.69,.805,2.28,tw+pi/2,A,'glass_room',.064,3,1,None)
            B(F,*polar(rw-.128,tw),z+2.54,.805,.112,.066,A,tw+pi/2)
            last=hi
        if lv==1 and i==14:continue
        if lv==1 and i==13:
            tw=pi+.152
            lo,hi=tw-.055,tw+.055
            arc(rw-.29,rw,-.2,H-.21,last,lo,R)
            arc(rw-.32,rw-.29,0,H-.21,last,lo,P,I)
            arc(rw-.32,rw,-.2,.69,lo,hi,R)
            arc(rw-.32,rw,2.97,H-.21,lo,hi,R)
            win(F,I,*polar(rw-.14,tw),z+.69,.95,2.28,tw+pi/2,A,'glass_room',.065,3,1,None)
            B(F,*polar(rw-.128,tw),z+2.54,.95,.112,.066,A,tw+pi/2)
            last=hi
        extra=lv==1 and i==13
        if extra:t=pi+.36
        door=(i==12 and lv!=1) or extra
        if not door and (lv==0 or i in (0,1,2,3,6,4,8,16,20)):continue
        half=.104 if extra else (.132 if door else .061 if lv==1 and i in [11,12] else .077)
        left=t-half;right=t+half
        arc(rw-.29,rw,-.2,H-.21,last,left,R)
        arc(rw-.32,rw-.29,0,H-.21,last,left,P,I)
        low=0 if door else (.69 if lv==1 and i in [11,12] else .72)
        if low:arc(rw-.32,rw,-.2,low,left,right,R)
        arc(rw-.32,rw,2.97,H-.21,left,right,R)
        w=2*(rw-.13)*sin(half)
        if extra:
            for sg in (-1,1):B(F,*polar(rw-.13,t+sg*half),z,.082,.32,2.4,A,t+pi/2)
            arc(rw-.32,rw,2.38,2.97,left,right,R)
        elif not door:
            if lv==1 and i in [11,12]:
                win(F,I,*polar((rw-.13)*cos(half),t),z+low,w,2.97-low,t+pi/2,A,'glass_room',.065,3,1,None)
                B(F,*polar(rw-.128,t),z+2.54,w,.112,.066,A,t+pi/2)
            else:win(F,I,*polar((rw-.13)*cos(half),t),z+low,w,2.97-low,t+pi/2,A,'glass_room',.09,2,2,None)
        else:
            for sg in (-1,1):
                B(F,*polar(rw-.13,t+sg*half),z,.09,.32,2.98,A,t+pi/2)
            B(F,cx-rw+.2,cy,z+2.9,.29,w,.09,A)
            if lv>1:
                B(F,cx-rw-.02,cy,z+3.05,.09,.72,.25,'sign_blue')
                add_text(str(100*(lv+1)+12),.19,(cx-rw-.08,cy,z+3.17),pi,'sign_white')
        last=right
    arc(rw-.29,rw,-.2,H-.21,last,2*pi,R)
    arc(rw-.32,rw-.29,0,H-.21,last,2*pi,P,I)
    if not lv:
        for i in (6,8,16,20):
            t=i*pi/12
            downpipe(E,*polar(rw+.094,t+.095),z,z+H)
        arc(rw,rw+.045,0,1.32,pi+.132,2*pi+.151,'ashlar')
        arc(rw,rw+.045,0,1.32,.289,pi-.132,'ashlar')
    else:
        ring_start=pi+1.43 if lv==1 else pi+.75
        arc(rw-.015,rg,-.21,0,ring_start,3*pi-.91,P,T)
        arc(rw,rg-.17,0,.011,ring_start,3*pi-.91,'floor_tile')
        if lv==1:
            # Close the outside edge at the classroom, without a bypass at the rear.
            arc(8.78,9.18,-.21,0,pi-.326,pi+.588,P,T)
            arc(8.78,9.18,0,.012,pi-.326,pi+.588,'floor_tile')
            for j in range(29):
                ya=22.09+.16*j
                xb=111-sqrt(8.71**2-(ya-27.5)**2)
                if xb>103.09:
                    rect(103.09,xb,ya,ya+.161,z-.21,.21,P)
                    rect(103.09,xb,ya,ya+.161,z,.012,'floor_tile')
            rect(102.11,103.09,22.09,26.71,z-.21,.21,P)
            rect(102.11,103.09,22.09,26.71,z,.012,'floor_tile')
            for v in (22.09,22.24):
                run((102.05,v),(103.63,v),z,.15,.214,M)
            rail((102.08,22.09),(103.61,22.09),z+.21,.89)
        arc(rw-.015,9.03,-.21,0,pi-.91,pi-.326,P,T)
        arc(rw,9.03,0,.011,pi-.91,pi-.326,'floor_tile')
        if lv==1:
            # P08. The ring rises with the short stair. Tight radius beside the stairwell.
            arc(8.8,rg-.17,.006,.42,pi+1.43,3*pi-.91,'floor_tile',T)
            arc(8.8,10.42,-.21,.42,pi-.91,pi-.525,'floor_tile',T)
            arc(8.8,9.56,.006,.42,pi-.525,pi-.325,'floor_tile',T)
            rail(polar(10.42,pi-.91),polar(rg-.16,pi-.91),z+.42)
            for j in range(14):
                t=pi-.91+j*.0275
                rail(polar(10.4,t),polar(10.4,t+.0275),z+.42)
            # End the elevated walk behind the solid return beside 212.
            a=pi+1.43
            run(polar(8.72,a),polar(9.65,a),z+.008,.204,H-.225,R)
            run(polar(9.65,a),polar(rg-.09,a),z+.008,.19,.47,R)
            rail(polar(9.65,a),polar(rg-.09,a),z+.48)
            B(F,103.37,22.24,z,.55,.39,3.71,R)
            B(F,103.73,22.24,z,.32,.39,3.71,R)
            B(F,*polar(8.82,pi+.531),z+.515,.49,.072,.79,'galvanized',pi+.531+pi/2)
            for i in range(15):
                B(F,*polar(8.87,pi+.531),z+.59+i*.043,.39,.037,.021,'rail_dark',pi+.531+pi/2)
        else:
            arc(8.79,9.42,-.21,0,pi-.326,pi+.75,P,T)
            arc(8.79,9.42,0,.011,pi-.326,pi+.75,'floor_tile')
            for j in range(24):
                t=pi+.26+j*.49/24
                rail(polar(9.33,t),polar(9.33,t+.49/24),z)
            rail(polar(9.33,pi+.75),polar(rg-.19,pi+.75),z)
            a=pi-.91
            rail(polar(9.02,a),polar(rg-.19,a),z)
            for j in range(12):
                t=a+.045*j
                rail(polar(8.98,t),polar(8.98,t+.045),z)
            slab(102.11,102.94,30.16,31.49,z)
        lift=.42 if lv==1 else 0
        start_angle=pi+1.43 if lv==1 else pi+.75
        for h,k,r,m in [(-.51,-.18,rg-.05,M),(-.18,-.1,rg-.1,D),(-.1,.2+lift,rg,M),(.2+lift,.25+lift,rg+.02,'white_tile')]:
            arc(rg-.3,r,h,k,start_angle,3*pi-.91,m)
        with K.tag('栏杆'):
            for j in range(551):
                t=start_angle+(3*pi-.91-start_angle)*j/550
                w=.043 if j%10==0 else .023
                B(F,*polar(rg-.13,t),z+.25+lift,w,w,.94,S,t)
            for h,r in [(1.19,.026),(1,.012),(.33,.012)]:
                arc(rg-.13-r,rg-.13+r,h-r+lift,h+r+lift,start_angle,3*pi-.91,S)
        for i in (6,8,16,20):
            t=i*pi/12
            ac(*polar(rw+.31,t),z+1.96,t+pi/2,True)
            downpipe(E,*polar(rw+.075,t+.095),z,z+H)
    for i in range(18):
        t=i*pi/9
        if (lv==1 and 3.26<t<3.91) or 2.21<t<2.88 or (lv==0 and 2.88<t<3.73):continue
        light(*polar(9.96,t+.12),z+H-.21)
        run(polar(rw,t),polar(rg-.22,t),z+H-.47,.21,.26,P)
    hall(lv,z)
