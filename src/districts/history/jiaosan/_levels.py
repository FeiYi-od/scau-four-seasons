# SPDX-License-Identifier: GPL-3.0-only
# All levels measured from the gate landing.
DROP=15*.16
COURT=-DROP
RIM=COURT+2*.144
LOW_ARCADE=(25.28,31.28)
def west_low_arcade():
    # The south arcade stands on the same two-step plinth as the rest of the perimeter.
    with K.tag('低位柱廊',zone='西天井'):
        for a,b,c,d in [(13,37,12,15),(13,37,30,33)]:
            slab(a,b,c,d,RIM-.014)
        for x in LOW_ARCADE:
            B(T,x,14.726,RIM,.50,.50,-RIM,P)
            B(T,x,14.726,RIM,.524,.524,.133,D)
        # Two returns onto the existing lower west passage. The old west entry heights stay put.
        for ya,yb in ((12,15),(30,33)):
            for j in range(2):
                a=12.34+.33*j
                rect(a,a+.33,ya,yb,COURT,.144+.144*j,'floor_tile')
                B(T,a+.021,(ya+yb)/2,COURT+.144*(j+1),.042,yb-ya,.003,D)
        # Keep the rear retaining edge under the higher path, away from the entry.
        run((37,4),(37,15),COURT,.16,-COURT,'ashlar')
        rail((37,4),(37,15),.014)
        # Lower apron to rear path: keep the change of grade outside the cycle bays.
        for xa,xb,ha,hb in ((0,15.8,COURT,COURT),(19.4,37,COURT,COURT)):
            K.quad(T,(xa,0,-.47),(xb,0,-.47),(xb,4,hb),(xa,4,ha),'grass')
            for j in range(round((xb-xa)/1.51)):
                x=xa+.74+j*1.51
                y=1.92+.57*sin(4.5*x)
                grade=ha+(hb-ha)*(x-xa)/(xb-xa)
                plant('竹丛',x,y,-.47+(grade+.47)*y/4-.055,.135+.031*cos(x),.247,x)
        for xx in (0.,15.79,19.41,37):
            B(T,xx,2.0,-DROP,.17,4.,DROP+.02,R if xx==0 else P)
        rect(15.8,19.4,4,7.7,COURT-.217,.217,'concrete')
        B(T,17.6,4.61,COURT,3.59,1.22,-COURT,P)
        for j in range(10):
            x=2.52+3.46*j
            plant('竹丛',x,-5.95-.72*cos(x),-.49,.54+.11*sin(x),.94,x)
        with K.tag('西门架空停车'):
            # Only the exterior access ramp changes grade. All bays share the court datum.
            lo=COURT
            street=COURT-.478
            def ramp(a,b,c,d,h0,h1):
                K.quad(T,(a,c,h0),(b,c,h1),(b,d,h1),(a,d,h0),'concrete')
                rect(a,b,c,d,h0-.22,.216,P)
                for y in (c,d):
                    K.quad(T,(a,y,h0-.01),(b,y,h0-.01),(b,y,h1),(a,y,h0),'concrete')
                B(T,b,(c+d)/2,h0-.02,.003,d-c,h1-h0+.02,'concrete')
            rect(0,.35,8.58,10.06,street-.19,.19,'concrete')
            ramp(.35,5.95,8.58,10.06,street,lo)
            for a,b,c,d in [(0,5.95,4,8.58),(0,5.95,10.06,12),(5.95,15.8,4,12),(19.4,37,4,12)]:
                rect(a,b,c,d,lo-.217,.217,'concrete')
            for y in (8.58,10.06):
                B(T,3.14,y,street-.05,5.64,.083,lo-street+.055,'step_nose')
            for a,b in [(12.34,15.8),(19.4,37)]:
                rect(a,b,11.67,12,lo,.144,'step_taupe')
                for y,h in ((11.691,lo+.144),(12.021,RIM)):
                    B(T,(a+b)/2,y,h,b-a,.042,.003,D)
                if b>13:
                    rect(max(13,a),b,12,12.04,lo,.274,'floor_tile')
            for a,b,y,z0 in ((1.25,10.23,7.27,lo),(20.08,24.42,7.27,lo),(25.62,29.78,7.27,lo),(30.86,36.18,7.27,lo)):
                B(T,(a+b)/2,y,z0+.001,b-a,.045,.003,'granite_white')
                for x in (a,b):B(T,x,y-1.12,z0+.001,.042,2.25,.003,'granite_white')
            for x in (3.8,10.4,23.3,31.8):
                B(T,x,9.92,3.57,1.31,.14,.09,'galvanized')
                B(T,x,9.92,3.54,1.24,.103,.033,'lamp_lens')
        # P01: the white stair enclosure meets the walking surface before
        # the first riser. Keep a recessed entrance and a full inside landing.
        with K.tag('西庭梯口'):
            rect(15.8,19.4,11.22,12,RIM-.185,.185,'floor_tile')
            for edge in (15.87,19.33):
                B(T,edge,9.85,COURT,.14,4.3,-COURT,P)
                B(T,edge,5.85,-.225,.14,3.7,.225,P)
                B(T,edge,12.38,RIM,.14,.76,H-.21-RIM,P)
                # Run the same plaster face over the cut edge of the interior landing.
                side=1 if edge>17.6 else -1
                B(T,edge+.080*side,10.245,COURT,.023,5.09,H-.21-COURT,'plaster_old')
                for y,h,d in ((9.685,COURT,3.97),(11.835,COURT+.144,.33),(12.395,RIM,.79)):
                    B(T,edge+.096*side,y,h,.019,d,.167,D)
            face=12.73
            for a,b in [(15.8,16.36),(18.24,19.4)]:
                B(T,(a+b)/2,face,RIM,b-a,.178,H-.21-RIM,'plaster_old')
                B(T,(a+b)/2,face+.092,RIM,b-a,.026,.157,D)
            B(T,17.3,face,RIM+2.36,1.88,.178,H-.21-RIM-2.36,'plaster_old')
            for x in (16.383,18.217):B(T,x,face,RIM,.046,.21,2.36,'galvanized')
            B(T,17.3,face,RIM+2.315,1.88,.21,.052,'galvanized')
            B(T,17.3,face,RIM+.001,1.88,.25,.008,D)
            B(E,18.82,face+.108,RIM+1.71,.37,.027,.16,'sign_blue')
            add_text('楼梯',.084,(18.82,face+.125,RIM+1.789),pi/2,'sign_white')
            pipe((19.446,12.07,RIM+.15),(19.446,12.07,3.65),.039,'pvc_white')
            for h in (-1.67,0,1.78,3.12):
                pipe((19.446,12.07,h),(19.385,12.07,h),.049,'galvanized')
            for j in range(13):
                yy=11.22-(j+.5)*.27
                top=RIM+(j+1)*(.014-RIM)/13
                B(T,17.6,yy,RIM-.23,3.32,.27,top-RIM+.23,'step_taupe')
                B(T,17.6,yy+.116,top,3.32,.031,.004,'step_nose')
                B(T,17.6,yy+.136,top-.018,3.32,.006,.018,'aluminium')
            for xx in (16.06,19.14):
                pipe((xx,11.22,RIM+1.07),(xx,7.71,1.086),.031)
                pipe((xx,11.22,RIM+1.07),(xx,11.48,RIM+1.07),.031)
                for k in range(5):
                    u=k/4
                    yy=11.22-3.51*u
                    h=RIM+1.07+u*(.014-RIM)
                    pipe((xx,yy,h),(xx+(-.12 if xx<17 else .12),yy,h),.02)
            B(T,17.6,9.13,3.61,.92,.122,.073,'lamp_lens')
            for y in (10.13,8.38):
                B(T,17.6,y,3.536,1.22,.18,.18,P)
                B(T,17.6,y,3.52,1.14,.124,.022,'lamp_lens')
            B(T,17.6,11.24,RIM,3.32,.042,.004,D)


def recessed_edge(x,ya,yb,z,sg,slots):
    fascia((x,ya),(x,yb),z,False)
    pts=[(x,ya)]
    for a,b in slots:
        pts.extend([(x,a),(x+.375*sg,a),(x+.375*sg,b),(x,b)])
    pts.append((x,yb))
    for a,b in zip(pts,pts[1:]):
        run(a,b,z+.014,.16,.18,M)
        rail(a,b,z+.21,.947)
        run(a,b,z+.192,.258,.048,'white_tile')

def class_bay(z,lv):
    with K.tag('教室入口'):
        a,b=(41.76 if 0<lv<5 else 42.75),46.42
        y=14.76
        for x in (a+.086,b-.086):
            B(I,x,13.38,z,.172,2.76,H-.2,P)
            B(I,x,13.38,z,.19,2.76,.98,R)
        for x0,x1 in [(a,43.33),(44.93,b)]:
            B(I,(x0+x1)/2,y,z,x1-x0,.22,H-.21,P)
            B(I,(x0+x1)/2,y+.119,z,x1-x0,.027,1.01,R)
        B(I,44.13,y,z+2.32,1.6,.22,H-2.53,P)
        door_unit(E,44.53,y,z,pi,'door_grey',.8,2.25,0,True)
        door_unit(E,43.73,y,z,0,'door_grey',.8,2.25,-96,True)
        B(E,44.13,y+.129,z+2.46,.42,.04,.175,'sign_blue')
        add_text(str((lv+1)*100+7),.117,(44.13,y+.155,z+2.555),pi/2,'sign_white')
        B(T,(a+b)/2,14.94,z+.015,b-a+.02,.15,.009,D)
        light(44.11,13.53,z+3.682)
        B(E,44.33,9.48,z+.015,1.18,.77,.82,'desk_wood')
        B(E,44.36,9.48,z+.835,1.27,.84,.05,'maple')
        B(E,45.55,9.31,z+.42,.54,.48,.043,'maple')
        B(E,45.73,9.31,z+.455,.044,.48,.435,'maple')

def west_drop():
    with K.tag('下沉树庭',zone='西天井'):
        # Continuous low route from the west steps into the tree court
        west_low_arcade()
        for a,b,c,d in [(0,13,12,33)]:
            slab(a,b,c,d,COURT-.014)
        B(T,18.5,33.105,-.52,37,.21,.52,'ashlar')
        B(T,18.5,33.105,COURT,37,.21,.295,D)
        B(T,17.6,33.105,RIM,3.6,.21,-RIM,P)
        # Y=12 is the level, open connection between the passage and the cycle bays.
        # P23. Three unequal elevations at the returns, five risers per flight.
        for y1,y2 in [(15,25.9),(30,33)]:
            B(T,37,(y1+y2)/2,-DROP,.26,y2-y1,DROP,'ashlar')
            rail((37,y1),(37,y2),.014,1.09)
        # No wall and no guard along the low court edge.
        # Three sides of the deck opening. The initial descent is from the east only.
        for a,b in [((37,30.075),(46,30.075)),((37,25.84),(46,25.84))]:
            run(a,b,-DROP,.17,DROP,'ashlar')
            run(a,b,.014,.146,.092,D)
            rail(a,b,.106,1.014)
        # Close the short edge from the display pier to the stair guard.
        run((45.97,25.45),(45.97,25.86),.014,.146,.092,D)
        rail((45.97,25.45),(45.97,25.86),.106,1.014)
        def solid(x1,x2,y1,y2,h):
            rect(x1,x2,y1,y2,-DROP-.211,DROP+.225+h,'terrazzo')
        solid(38.4,39.8,28.65,30,-.8)
        solid(37,39.8,25.9,27.25,-1.6)
        solid(37,38.4,28.65,30,-2.4)
        # First flight at the edge of the displays. The intervening landing is below the gate.
        solid(39.8,44.60,25.9,30,-.8)
        run((39.8,25.9),(39.8,28.65),COURT,.08,.814,'white_tile')
        rail((39.85,25.96),(39.85,28.64),-.786,1.075)
        for i in range(5):
            x=46-i*.28
            y=28.65-i*.28
            v=27.25+i*.28
            h=-.16*(i+1)
            solid(x-.28,x,25.9,30,h)
            solid(38.4,39.8,y-.28,y,h-.8)
            solid(37,38.4,v,v+.28,h-1.6)
            for cx,cy,cz,w,d in [(x-.251,27.95,h,.041,4.10),(39.1,y-.251,h-.8,1.4,.031),(37.7,v+.251,h-1.6,1.4,.031)]:
                B(T,cx,cy,cz+.014,w,d,.004,'floor_border')
        # A continuous divider protects the high first landing from the lower return.
        for x0,x1,y0,y1,h in [(38.4,38.4,27.25,28.65,-1.6),(38.4,38.4,28.65,30,-.8)]:
            run((x0,y0),(x1,y1),-DROP,.084,DROP+h+.014,'white_tile')
        def ramprail(a,b):
            for high in [.28,.57,.94]:pipe((*a[:2],a[2]+high),(*b[:2],b[2]+high),.028 if high>.8 else .014)
            for k in range(9):
                x,y,h=[u+(v-u)*k/8 for u,v in zip(a,b)]
                pipe((x,y,h-.182),(x,y,h+.94),.019 if k%4==0 else .012)
        # Handrail returns meet the sloping runs with no lateral spur.
        for ya,yb in ((29.91,30.075),(26.01,25.84)):
            pipe((45.98,ya,.94),(46,yb,1.12),.028)
        ramprail((45.98,29.91,0),(44.60,29.91,-.8))
        ramprail((45.98,26.01,0),(44.60,26.01,-.8))
        ramprail((44.60,29.91,-.8),(39.8,29.91,-.8))
        ramprail((39.8,29.91,-.8),(38.4,29.91,-.8))
        ramprail((38.4,29.91,-.8),(38.4,28.65,-.8))
        ramprail((38.4,28.65,-.8),(38.4,27.25,-1.6))
        ramprail((39.72,28.65,-.8),(39.72,27.25,-1.6))
        ramprail((37.06,27.25,-1.6),(37.06,28.65,-2.4))
        ramprail((37.06,27.25,-1.6),(37.06,25.96,-1.6))
        ramprail((37.06,25.96,-1.6),(39.72,25.96,-1.6))
        ramprail((39.72,25.96,-1.6),(39.72,27.25,-1.6))
        run((37,25.9),(37,27.25),-DROP,.111,.816,'ashlar')
        for j in range(5):run((37,27.25+.28*j),(37,27.53+.28*j),-DROP,.088,.654-.16*j,'ashlar')
        B(T,37,31.51,.014,.18,3.02,.126,D)
        B(T,37.19,31.49,.014,.18,3,.015,D)
        B(T,38.41,30.09,.014,2.68,.162,.015,D)
        for i,m in enumerate(('pipe_red','pipe_blue','pvc_white')):
            pipe((10,32.09-i*.14,3.15),(42,32.09-i*.14,3.15),.042,m)
        B(T,26,31.55,3.14,32,.21,.14,'galvanized')
        B(T,26.8,31.2,RIM,20.4,.14,.006,D)
        for x in (34,37.09):
            B(T,x,31.49,3.04,.21,3.07,.67,P)
        stair_portal(38.04,33.17,1)
        for x in (13.43,17.18):
            for y in (17.87,27.13):B(T,x,y,-DROP,.52,.52,DROP,P)
        for yy in (15.87,29.13):B(T,25,yy,COURT+.001,23.98,.146,.006,'granite_white')
        for x in (20.3,26.4,32.5):
            for y in (19.35,25.55):
                for side in (-1,1):
                    B(E,x,y+side*1.174,-DROP+.36,2.39,.25,.05,'stone_beige')
def foyer_east():
    with K.tag('东楼梯入口',zone='北翼'):
        stair_portal(66.05,31.92,-1)
        for x in (62.71,64.08,65.48,66.82,68.15,69.53):
            B(T,x,30.51,3.094,.057,.65,.048,'galvanized')
            for y in (30.19,30.84):B(T,x,y,3.1,.032,.033,.63,'pole_dark')
        for i,m in enumerate(('pipe_red','pipe_blue','pvc_white')):
            pipe((62,30.63-i*.142,3.17),(73,30.63-i*.142,3.17),.043,m)
        B(T,68.46,30.16,3.17,10.32,.216,.15,'galvanized')
        B(T,63.27,29.42,.016,.165,2.67,.01,D)
        B(T,63.98,27.81,0,.5,.5,3.72,'plaster_old')
        B(T,63.98,27.81,2.58,.51,.51,.077,D)
        for i in range(4):display(63.25-.84*i,27.73,.014,pi/2,i)
