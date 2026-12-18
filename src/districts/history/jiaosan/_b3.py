# SPDX-License-Identifier: GPL-3.0-only

for lv in range(7):
    z=lv*H
    with K.tag(layer='RF' if lv==6 else f'{lv+1}F'):
        galleries(z)
        with K.tag(zone='北入口'):north_entry(z)
        wings(lv)
        observed(lv,z)
        K.east_offset=6.71
        if lv<6:
            with K.tag(zone='东圆厅'):rotunda(lv)
        if lv==5:

            slab(87,93.8,22,26.29,z,'paving')
            slab(93.8,98,22,33,z,'paving')
            slab(98,102.11,22,29.69,z,'paving')

        K.east_offset=0
        if lv<6:
            if lv==5:
                front((87,28.71),(87,33),z,1)
        else:
            for a,b in [((0,0),(0,SOUTH_DOOR)),((WEST_INSET,WEST_ENDS[0]),(WEST_INSET,WEST_ENDS[1])),((0,WEST_DOOR),(0,NORTH)),((93.8,33),(93.8,43.7)),((87,33),(93.8,33)),((87,28.71),(87,33)),((EAST_END,1),(EAST_END,11.16)),((42.75,0),(42.75,6)),((67.75,1),(67.75,6)),((45.25,41.37),(45.25,NORTH)),((64.25,41.37),(64.25,NORTH)),((45.25,39.96),(64.25,39.96))]:
                run(a,b,z,.23,.83,M)
            for x in (17.6,43.45,66.05):
                y=5 if x==40.95 else 38
                B(T,x,y,z,3.34,3.67,2.14,M)
                B(T,x,y,z+2.14,3.6,3.92,.14,P)
                B(F,x,y-1.85,z+.02,1,.048,2,'door_grey')

# site. Keep the depression clear below the courtyard.
with K.tag('场地铺装',zone='场地'):
    for a,b,c,d in [(-130,-22,-100,150),(-22,37,-100,0),(-22,0,0,4),(15.8,19.4,0,4),(-22,37,42,150),(37,46,-100,25.9),(37,46,30,150),(63.5,228,-100,150),(46,63.5,-100,15),(46,63.5,30,150)]:
        rect(a,b,c,d,-1.6,1.1,'grass')
    for a,b,c,d in [(-21,0,0,4),(15.8,19.4,0,4),(-21,37,42,55.85),(37,46,0,25.9),(37,46,30,55.85),(63.5,100,0,55.85),(46,63.5,0,15),(46,63.5,38,56)]:
        rect(a,b,c,d,-.5,.022,'plaza_red')
    rect(-22,0,4,42,-DROP-.50,.022,'plaza_red')
    for y in (4,42):
        B(T,-11,y,-DROP-.5,22,.22,DROP+.05,'ashlar')
        rail((-21.95,y),(0,y),-.45,1.03)
    rect(-22,-21.9,4,42,-DROP-.50,DROP,'ashlar')
    for x in range(-10,98,4):
        if x<44 or x>66:B(T,x,50.92,-.478,.2,9.84,.006,'granite_white')
    for xx in (21,83):
        for y in (46.9,50.47,52.6):
            B(T,xx,y,-.475,40,.071,.007,'road_yellow')
    with K.tag('充电柜'):
        for x,y in [(46.4,CAB_Y-SETIN[1]),(63.1,CAB_Y-SETIN[-1]),(90.15,44.53)]:
            for j in range(4):
                u=x+(j-1.5)*.51
                for dx in [-.19,.19]:
                    for dy in [-.203,.203]:B(E,u+dx,y+dy,-.477,.065,.064,.13,'pole_dark')
                B(E,u,y,-.36,.504,.582,1.51,'green_frame')
                B(E,u,y+.296,.937,.454,.04,.19,'rail_dark')
                B(E,u-.057,y+.319,.97,.246,.016,.122,'sign_white')
                B(E,u+.146,y+.32,.99,.046,.016,.042,'road_yellow')
                for k in range(3):
                    h=-.34+k*.421
                    B(E,u,y+.292,h,.482,.029,.415,'pole_dark')
                    B(E,u,y+.313,h+.011,.46,.028,.389,'green_frame')
                    B(E,u+.14,y+.334,h+.14,.044,.021,.102,'steel')
                    B(E,u-.104,y+.332,h+.264,.152,.018,.051,'sign_white')
                    for g in range(3):B(E,u-.056,y+.332,h+.067+.027*g,.23,.01,.009,'rail_dark')
            B(E,x,y,1.144,2.088,.631,.053,'green_frame')
    with K.tag('门前花坛'):
        for edge,sg,end in [(45.25,1,NORTH),(64.25,-1,NORTH)]:
            def bed(a,b,c,d):
                x=edge+sg*(a+b)/2
                y=(c+d)/2
                B(T,x,y,-.478,b-a,d-c,.51,'white_tile')
                B(T,x,y,.032,b-a+.06,d-c+.07,.061,'granite_white')
                B(T,x,y,.093,b-a-.107,d-c-.106,.032,'soil')
                B(T,x,y,.112,b-a-.208,d-c-.21,.403,'hedge')
                for i in range(max(1,round((b-a)/.77))):
                    for j in range(max(1,round((d-c)/.72))):
                        u=edge+sg*(a+(b-a)*(i+.5)/max(1,round((b-a)/.77)))
                        v=c+(d-c)*(j+.5)/max(1,round((d-c)/.72))
                        plant('竹丛',u,v,.13,.111+.012*sin(u+v),.264,u+v)
            outer=BED_Y-SETIN[sg]
            bed(.05,2.27,40.99,outer)
            bed(.05,3.20,38.55,40.99)
            bed(3.2,4.18,38.55,38.99)
            bed(3.2,4.18,39.84,40.99)
            bed(3.94,4.18,38.99,39.84)
            lip=outer-(.34 if sg==1 else 0)
            bed(2.27,4.18,40.99,lip)
            bed(3.2,3.30,38.99,39.84)
            bed(-4.37,-.02,end+.06,BED_Y)
            x=edge+sg*3.38
            B(T,x,lip+.036,-.385,.97,.044,.364,'sign_blue')
            add_text('禁止停车',.179,(x,lip+.067,-.202),pi/2,'sign_white')
            K.cyl(E,edge+sg*2.46,lip+.162,-.477,.087,.54,'sign_red',16)
            B(E,edge+sg*2.46,lip+.162,.061,.145,.05,.081,'pole_dark')
    for k in range(3):
        B(T,-.17-.34*k,(12.19+NORTH_CLASS_FACE)/2,-DROP-.49,.34,NORTH_CLASS_FACE-12.19,.49-.16*k,'step_taupe')
        B(T,-.32-.34*k,(12.19+NORTH_CLASS_FACE)/2,-DROP-.16*k,.037,NORTH_CLASS_FACE-12.19,.005,'step_nose')
    rect(99,120,20.71,41.71,-.47,.421,'soil')
    for x in (43.45,66.05):
        rect(x-1.8,x+1.8,35,NORTH,-.5,.51,'ashlar')
    for x in (17.6,):
        rect(x-1.8,x+1.8,0,5.21,-.5,.51,'ashlar')
    rect(15.8,19.4,38.49,NORTH,-.5,.51,'ashlar')
    with K.tag('西门电单车',zone='场地'):
        def parked_bike(x,y,t,col,cycle=False,ground=-DROP-.477):
            def p(u,v,h):return (*at(x,y,t,u,v),h+ground)
            def bar(a,b,r=.016,m='rail_dark'):pipe(p(*a),p(*b),r,m,E,9)
            r=.323 if cycle else .237
            for u in (-.565,.565):
                def rim(a,dr):return (u+dr*cos(a),0,r+dr*sin(a))
                for k in range(32):
                    a=k*pi/16
                    bar(rim(a,r-.025),rim(a+pi/16,r-.025),.025 if cycle else .039,'tire')
                    bar(rim(a,r-.056),rim(a+pi/16,r-.056),.013,'aluminium')
                    if k%2==0:bar((u,.031*(-1)**(k//2),r),rim(a,r-.056),.004,'galvanized')
                bar((u,-.061,r),(u,.061,r),.039 if cycle else .084)
            bar((-.565,0,r),(-.246,0,.71))
            bar((-.565,0,r),(.03,0,.27))
            bar((-.23,0,.777),(.018,0,.23),.032,col)
            bar((.01,0,.256),(.427,0,.674),.041,col)
            bar((.565,0,r),(.397,0,.979),.034,col)
            if cycle:bar((-.18,0,.68),(.419,0,.79),.025,col)
            else:
                bar((-.465,0,.479),(-.22,0,.511),.153,col)
                bar((-.58,0,.476),(-.23,0,.493),.082,'black')
                bar((-.515,0,.61),(-.13,0,.61),.082,'tire')
                B(E,*p(.046,0,.21),.63,.276,.052,col,t)
                bar((.44,0,.761),(.55,0,.76),.073,'lamp_lens')
                bar((-.68,0,.48),(-.71,0,.48),.045,'sign_red')
            bar((-.315,0,.751),(-.165,0,.753),.076,'black')
            for side in (-1,1):
                bar((.395,0,.93),(.389,side*.206,1.049),.018,S)
                bar((.389,side*.206,1.049),(.31,side*.333,1.036),.025,'tire')
                bar((.56,.049*side,r),(.463,.046*side,.612),.022,col)
            bar((0,0,.267),(-.22,-.22,.009))
            if not cycle:
                for h in (.802,1.01):
                    for side in (-1,1):
                        bar((.49,side*.183,h),(.81,side*.183,h),.01)
                        bar((.65+side*.16,-.183,h),(.65+side*.16,.183,h),.01)
                for i in range(8):
                    for side in (-1,1):
                        bar((.49+i*.045,side*.183,.802),(.49+i*.045,side*.183,1.01),.005)
                        bar((.65+side*.16,-.183+i*.052,.802),(.65+side*.16,-.183+i*.052,1.01),.005)
        for i,(x,y,t) in enumerate([(-2.41,27.39,-.86),(-2.17,26.06,-.67),(-2.64,24.77,-1.06),(-2.39,20.55,.21),(-2.77,18.76,.49),(-2.4,17.58,.67),(-2.52,16.25,-.82),(-2.53,14.72,-.7)]):
            parked_bike(x,y,t,['scooter_grey','pole_dark','green_frame','scooter_blue','pole_dark','metal_white','scooter_grey','scooter_blue'][i],i in (4,5,6))
    with K.tag('架空单车',zone='西天井',layer='1F'):
        # Vehicles indicate use; their placement is not survey data.
        colors=['pole_dark','scooter_grey','metal_white','scooter_blue','black','green_frame']
        for j,x in enumerate((7.64,8.95,10.05,11.62,12.39)):
            parked_bike(x,10.23+.041*cos(j),1.53+.058*sin(j),colors[(j+2)%6],j in (0,2,4,5,8),COURT)
        for j,x in enumerate((1.85,2.76,3.7,5.49,6.39,9.17,20.63,21.59,22.48,24.05,26.28,27.14,29.15,31.58,32.42,33.39,35.69)):
            parked_bike(x,6.13+.15*sin(2.4*j),1.69+.23*cos(j*5.3),colors[j%6],j in (0,2,5,11,12,14),COURT)
        for j,(x,y,t) in enumerate(((14.12,11.04,1.67),(14.97,10.7,1.75),(20.01,10.55,1.56),(22.47,11.25,1.49),(23.35,11.18,1.71),(27.74,10.91,1.35),(28.73,11.13,1.58))):
            parked_bike(x,y-.59,t,colors[(j+4)%6],j in (1,2,3,5),COURT)
    for x0 in (-8.32,-6.52):
        for yy in (6.14,7.38,11.55):
            scooter(E,x0,yy,.38*sin(yy+x0),'scooter_grey' if yy<18 else 'scooter_yellow')
    for x0 in (44.52,65.03):
        for yy in [47.99,50.35]:
            scooter(E,x0,yy+.083*sin(x0),1.48+.25*sin(yy+x0),'scooter_grey' if x0<66 else 'scooter_blue')
    for x0 in (69.7,71.5,73.77,37.73,39.46,33.46,35.29,31.71):
        scooter(E,x0,53.31+.12*cos(x0),1.65+.24*sin(x0),'scooter_grey' if x0>70 else 'scooter_blue')
    for i in range(19):
        if i in (1,4,6,8,9,10,11,12,13,14,15,16,17,18):continue
        scooter(E,-4.1,8+i*1.33,.11*cos(i),'scooter_blue' if i%2 else 'scooter_grey')
    for y in (9,16,29,37):
        B(T,-6,y,-DROP-.477,11,.21,.007,'granite_white')
    B(T,-6.5,22.5,-DROP-.477,.09,33,.006,'road_yellow')
    for s in (-1,1):
        for i in range(4):
            B(T,54.75+9.63*s,40.06+i*.29,-.48,.24,.31,.66-i*.125,'granite_white')

    site_routes()
    with K.tag('西门入口',zone='西端块',layer='1F'):
        # Street opening leads to the cycle bays at the lower level.
        for a,b in ((4,8.58),(10.06,12.19),(NORTH_CLASS_FACE,42)):
            B(T,.16,(a+b)/2,-DROP-.478,.34,b-a,DROP+.48,R)
            B(T,-.018,(a+b)/2,-DROP-.478,.051,b-a,1.36,'ashlar')
        # Close the 0.48 m elevation change under the recessed window wall.
        B(T,.018,NORTH_CLASS_FACE+.056,-DROP-.489,.352,.112,1.364,'ashlar')
        B(T,.16,9.32,-.54,.34,1.48,.54,R)
        B(F,-.057,9.32,-.49,.04,1.05,.23,'sign_blue')
        add_text('入口',.146,(-.082,9.32,-.368),pi,'sign_white')
        B(F,-.054,8.21,-1.52,.058,.485,.61,'sign_blue')
        add_text('入口',.172,(-.093,8.21,-1.15),pi,'sign_white')
        for y in (8.3,10.31):
            B(F,.14,y,-DROP-.48,.38,.12,2.27,R)
        for y in (33.12,41.86):B(T,5.56,y,-DROP-.49,11,.18,DROP,'ashlar')
        for yy in (WEST_CENTRE-OUTER_PIER,WEST_CENTRE+OUTER_PIER):B(T,(WEST_INSET+10.755)/2,yy,3.13,10.755-WEST_INSET,.38,.58,P)
        for x in (3.97,5.97,7.97,9.97):light(x,WEST_CENTRE,3.68)


    for y in [47.74,49.55,51.62]:
        for i in range(96):
            if 43<i<66 or (i*23+int(y))%9<2:continue
            scooter(E,i+.4+.115*sin(y+i),y+.19*cos(i*16+y),pi/2+.19*sin(i+y),['scooter_blue','scooter_yellow','scooter_grey'][i%3])
    with K.tag('路灯'):
        for x in (12,30,70,84):street_lamp(T,x,50.4)
    for x in (38,72,20,86):
        B(T,x,NORTH+.48,-.48,4,.89,.82,'hedge')
# central roof and weathering details
with K.tag('圆形天窗',zone='方庭',layer='RF'):
    h=ROOF+3.1
    for x in (46,63.5):
        for y in (16.75,28.25):B(T,x,y,ROOF,.49,.49,3.1,P)
    def pt(t,r,z): return (54.75+r*cos(t),22.5+r*sin(t),z)
    def outer(t,z):return pt(t,min(9.2/max(.00001,abs(cos(t))),6.25/max(.00001,abs(sin(t)))),z)
    angles=sorted([k*2*pi/144 for k in range(144)]+[atan2(y,x)%(2*pi) for x in (-9.2,9.2) for y in (-6.25,6.25)])
    for t,u in zip(angles,angles[1:]+[2*pi]):
        K.quad(T,pt(t,5,h),outer(t,h),outer(u,h),pt(u,5,h),'concrete')
        K.quad(T,pt(u,5,h-.36),outer(u,h-.36),outer(t,h-.36),pt(t,5,h-.36),P)
        K.quad(T,outer(t,h-.36),outer(u,h-.36),outer(u,h),outer(t,h),P)
    K.arc_solid(T,54.75,22.5,4.9,5.005,h-.36,h+.18,0,2*pi,M,144)
    for x in (17.6,):
        y=0
        B(T,x,y,ROOF,3.6,.26,.76,M)
    B(T,17.6,NORTH,ROOF,3.6,.26,.76,M)
    B(T,43.45,NORTH,ROOF,3.6,.26,.76,M)
    B(T,66.05,NORTH,ROOF,3.6,.26,.76,M)
    for x in (.12,15.63,30.6,39.02,67.92,EAST_END-.19):
        downpipe(T,x,-.085 if x<44 else .92,-.32,ROOF+.1)
    for y in (SOUTH_DOOR-.40,WEST_DOOR+.233,AC_SPLIT+.85):
        downpipe(T,-.22,y,COURT-.478,ROOF+.1)
        # Sleeve and wall straps extend down to the west pavement.
        K.cyl(T,-.22,y,COURT-.478,.072,.27,'galvanized',24)
        for k in range(13):
            B(T,-.168,y,COURT+.522+2*k,.124,.083,.035,'galvanized')
with K.tag('标识',zone='西端块',layer='1F'):
    B(F,WEST_INSET-.381,WEST_CENTRE-OUTER_PIER,1.47-DROP,.055,.444,.307,'sign_red')
    add_text('第三教学楼',.077,(WEST_INSET-.416,WEST_CENTRE-OUTER_PIER,1.625-DROP),pi,'sign_white')
with K.tag('场地设施',zone='场地'):
    for x,y in [(39,47.5),(69,45.65)]:
        bench(E,x,y,0,.48 if x==27 else .01)
K.east_offset=6.71
east_planting()
K.east_offset=0
# GREENERY
obs=K.finish(coll)
place_garden(obs)
for o in obs:
    if '场地设施' in o.name or '场地_场地_路灯' in o.name:
        o.location.z-=.477
        if '场地设施' in o.name:
            for v in o.data.vertices:
                pt=o.location+v.co
                if pt.x<0 and 4<pt.y<42:v.co.z-=DROP
            o.data.update()
print('mesh objects',len(obs),'signs',len(text_objs),'verts',sum(len(o.data.vertices) for o in obs),'faces',sum(len(o.data.polygons) for o in obs))
scene.unit_settings.length_unit='METERS'
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.overlay.show_overlays=False
        space.clip_end=1000
        space.region_3d.view_location=(58,23,10)
        space.region_3d.view_distance=132
        space.region_3d.view_rotation=Vector((-46,-95,-46)).to_track_quat('-Z','Y')
        space.shading.color_type='MATERIAL'
        space.shading.show_cavity=True
bpy.ops.wm.save_as_mainfile(filepath=str(MODEL_PATH),compress=True)
