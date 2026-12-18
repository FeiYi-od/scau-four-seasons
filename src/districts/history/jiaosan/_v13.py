# SPDX-License-Identifier: GPL-3.0-only
# Measurements in metres, relative to the entrance landing.
MAT_SPEC['step_taupe']=dict(kind='plain',c='967D69',rough=.39,bump=.09)
MAT_SPEC['step_nose']=dict(kind='plain',c='544E49',rough=.31,bump=.04)
MAT_SPEC['frosted_window']=dict(kind='glass',c='C2D4CE',rough=.27,trans=.58)
def stair_portal(x,y,side):
    with K.tag('上楼梯厅'):
        for s in (-1,1):
            if side!=1 or s>0:B(I,x+s*1.368,y,0,.85,.21,3.72,'bath_tile')
            door_unit(E,x+.456*s,y,.016,0 if s<0 else pi,'door_cream',.912,2.23,-93 if s<0 else 96,True)
        B(I,x,y,2.3,1.91,.21,1.42,'bath_tile')
        B(T,x,y,.015,1.98,.37,.011,D)
        B(E,x,y-.123,2.45,.74,.044,.191,'sign_blue')
        add_text('楼梯 ↑',.119,(x,y-.15,2.551),-pi/2,'sign_white')
        if side==1:
            B(I,40.77,33.17,0,1.90,.21,3.72,'bath_tile')
            B(I,39.38,36.94,0,4.62,.22,3.72,'bath_tile')
            B(T,38.06,33.17,.027,1.87,.48,.016,D)
            B(T,40.18,35.61,.016,2.7,.12,.007,D)
        else:
            for u in (64.36,67.74):B(I,u,32.49,0,.22,1.26,3.72,'bath_tile')
            rect(64.47,67.63,32.045,38.45,.014,.14,'step_taupe')
            B(T,x,32.071,.014,1.79,.061,.14,D)
        light(x,y+1.43,3.705)
def tier_floor(a,b,c,d,z,sg,n):
    with K.tag('阶梯教室'):
        width=(b-a-2.82)/n if n==6 else (d-c-2.06)/n
        for j in range(n):
            h=(WEST_RISE/6 if n==6 else .143)*(j+1)
            if n==6:
                u=a+.19+width*(n-j-1)
                # flat cross aisle at the entrance
                lo,hi=(c+1.46,d-.29) if sg>0 else (c+.29,d-1.46)
                rect(u,u+width,lo,hi,z+.014,h,'room_floor')
                B(T,u+width-.031,(lo+hi)/2,z+.014+h,.055,hi-lo,.004,'step_nose')
            else:
                v=c+.3+(n-1-j)*width
                rect(a+.14,b-.14,v,v+width,z+.014,h,'room_floor')
                B(T,(a+b)/2,v+width-.032,z+.014+h,b-a-.28,.055,.004,'step_nose')
def study_return(lv,z):
    # P25. Extend the classroom into the former service bay. No intervening washstand.
    with K.tag('自习区教室入口'):
        return_x=41.76 if 0<lv<5 else 42.75
        B(I,return_x+.08 if 0<lv<5 else 42.65,6,z,.16,12,3.72,P)
        for a,b in ((39.15,40.29),(41.61,return_x)):
            B(I,(a+b)/2,11.61,z,b-a,.22,3.72,P)
            B(I,(a+b)/2,11.728,z,b-a,.022,1.13,R)
        B(I,40.95,11.61,z+2.36,1.32,.22,1.36,P)
        for x in (39.23,return_x-.08):
            B(I,x,11.82,z,.16,.48,3.72,P)
            B(I,x,11.82,z,.17,.48,1.12,R)
        door_unit(E,40.95,11.61,z,pi,'door_grey',1.32,2.32,91,True)
        B(E,40.95,11.76,z+2.46,.48,.05,.16,'sign_blue')
        add_text(str(100*(lv+1)+5),.11,(40.95,11.796,z+2.54),pi/2,'sign_white')
        B(T,40.95,11.82,z+.014,1.34,.18,.006,D)
        light(41,10.63,z+3.7)
        light(41,13.76,z+3.7)
def lab_exit(z):
    with K.tag('实验室与南出口'):
        # P10. One laboratory at the left of a daylight passage, no intermediate booth.
        for x in (63.88,67.64):
            B(I,x,9,0,.22,6,3.72,'bath_tile')
        front((55,6),(63.99,6),0,2)
        B(I,59.49,11.87,0,8.98,.26,3.72,'bath_tile')
        B(I,65.76,11.87,2.98,3.56,.24,.74,P)
        for ya in (7.5,10.5):light(64.91,ya,3.69)
        for j in range(3):
            B(T,65.76,5.82-.36*j,-.49,3.54,.36,.355-.152*j,'step_taupe')
        for a,b in ((67.75,68.29),(69.91,71.48)):
            B(I,(a+b)/2,11.87,0,b-a,.26,3.72,'bath_tile')
        B(I,69.10,11.87,2.26,1.62,.26,1.46,'bath_tile')
        for s in (-1,1):
            door_unit(E,69.1+s*.4,11.87,.015,0 if s<0 else pi,'door_grey',.8,2.19,93 if s<0 else -92,True)
        B(E,69.1,12.043,2.53,1.66,.086,.4,'stone_beige')
        add_text('实验室',.174,(69.1,12.096,2.731),pi/2,'rail_dark')
        B(T,71.37,10.51,0,.22,2.98,3.72,'bath_tile')
        B(I,69.15,6.03,0,2.32,.84,.86,'metal_white')
        B(I,69.15,6.03,.86,2.35,.89,.066,D)
        for j in range(6):B(T,70.14,13.06+1.57*j,.014,.87,.073,.005,D)

def north_glass(a,b):
    # Glazed screen is on the room side of the low gallery piers.
    with K.tag('西庭玻璃幕墙'):
        h=H-.225
        edge=33.16
        count=round((b-a)/1.44)
        pitch=(b-a)/count
        for k in range(count):
            xx=a+(k+.5)*pitch
            B(F,xx,edge,.015,pitch-.016,.027,h,'glass_blue')
            B(F,xx,edge,-2.106,pitch-.016,.027,1.59,'glass_strip')
        for j in range(count+1):B(F,a+j*pitch,edge-.022,-2.106,.051,.087,h+2.121,'aluminium')
        for hh in (-2.095,-.54,.017,.92,2.67,3.66):
            B(F,(a+b)/2,edge-.022,hh,b-a,.096,.058,'aluminium')
