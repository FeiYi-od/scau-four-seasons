# SPDX-License-Identifier: GPL-3.0-only
"""P27 走廊凹位。挂架、挂钩、水平台面、立面砖和伞均为模型几何。"""
MAT_SPEC['rack_metal']=dict(kind='metal',c='BDC0C1',metal=.78,rough=.24)
MAT_SPEC['rack_edge']=dict(kind='metal',c='737776',metal=.75,rough=.32)
MAT_SPEC['base_grout']=dict(kind='plain',c='A38571',rough=.55)
MAT_SPEC['rain_cloth']=dict(kind='plain',c='21242F',rough=.43,coat=.17)
MAT_SPEC['rain_ash']=dict(kind='plain',c='B5B0A4',rough=.54)
for j,c in enumerate(('9F5842','A55B47','984F3F','AD6650')):
    MAT_SPEC['course_'+str(j)]=dict(kind='plain',c=c,rough=.39,coat=.22,bump=.055)
NO_BEVEL.update({'挂伞钩','折伞','地面嵌条'})
def loop_hook(u,wall,h):
    # Rolled bottom of the J, round section, small protective cap on its upturn.
    pts=[(u,wall-.035,h+.009),(u,wall-.057,h+.009),(u,wall-.057,h-.053)]
    for j in range(1,13):
        a=j*pi/12
        pts.append((u,wall-.090+.033*cos(a),h-.053-.033*sin(a)))
    pts.append((u,wall-.123,h-.019))
    tube_pipe(E,pts,.0055,'rack_metal',12)
    K.cyl(E,u,wall-.123,h-.025,.008,.012,'rack_metal',14,r_top=.009)
    K.cyl(E,u,wall-.123,h-.013,.009,.005,'rack_metal',14,r_top=.005)

def wet_umbrella(x,y,h,L,mat,twist):
    # Closed telescopic umbrella, hanging by its fabric wrist strap.
    with K.tag('折伞'):
        a=.028*cos(twist*2.7)
        b=.042*sin(twist*4)
        tube_pipe(E,[(x+a-.008,y+b,h-.283),(x+a*.37-.013,y+.012,h-.19),(x-.008,y+.007,h-.078),(x+.008,y+.007,h-.078),(x+a*.35+.014,y-.012,h-.19),(x+a+.008,y+b,h-.283)],.0025,'rail_dark')
        x,y=x+a,y+b
        K.cyl(E,x,y,h-.352,.023,.085,'rail_dark',18,r_top=.022)
        K.cyl(E,x,y,h-.285,.024,.006,'rack_metal',18)
        rings=[]
        for t,r in ((0,.015),(.08,.046),(.27,.046),(.38,.043),(.44,.043),(.67,.048),(.87,.044),(.98,.023),(1,.012)):
            ring=[]
            for k in range(32):
                a=k*pi/16+.83*t+twist
                rr=(1+.11*cos(4.12*twist))*r*(.93+.15*cos(k*pi/2)+.07*cos(3*a+twist)+.05*sin(5*a-t*9)) if not .38<=t<=.44 else r
                ring.append((x+rr*cos(a)+.015*t*sin(twist), y+rr*sin(a)-.016*t, h-.333-L*t-.012*t*sin(7*a+twist)))
            rings.append(ring)
        for j,(a,b) in enumerate(zip(rings,rings[1:])):
            for k in range(32):
                i=(k+1)%32
                K.quad(E,a[k],b[k],b[i],a[i],'pole_dark' if j==3 else mat)
        K.cyl(E,x+.015*sin(twist),y-.016,h-.367-L,.008,.047,'pole_dark',12)

def umbrella_niche(cx,y,z,w):
    # Local front at the classroom wall. Brick face remains behind the floor inlay.
    depth=.348
    back=y+depth
    left,right=cx-w/2+.166,cx+w/2-.166
    with K.tag('挂伞凹位'):
        for x0 in (cx-w/2+.083,cx+w/2-.083):
            B(I,x0,y+(depth+.224)/2,z+1.17,.166,depth+.224,H-1.38,P)
            B(I,x0,y+(depth+.208)/2,z,.166,depth+.24,1.17,R)
            B(I,x0,y-.021,z,.166,.027,.12,D)
        wy=back+.12
        B(I,cx,wy,z,w-.332,.209,1.80,P)
        B(I,cx,back+.0075,z,w-.332,.016,1.17,R)
        B(I,cx,wy,z+2.76,w-.332,.209,H-2.97,P)
        ww=1.89
        for side in (-1,1):
            B(I,cx+side*(ww+w-.332)/4,wy,z+1.80,(w-.332-ww)/2,.209,.96,P)
        win(F,I,cx,wy,z+1.8,ww,.96,0,A,'glass_room',.078,3,1,None)
    with K.tag('伞位砖座'):
        # Five staggered courses at 62 mm, with actual recessed joints.
        x0,x1=left+.006,right-.006
        front=y+.014
        floor=z+.014
        rise=.062
        B(I,cx,(front+back)/2+.004,floor,x1-x0,back-front-.008,5*rise-.006,'base_grout')
        for row in range(5):
            start=x0-.099*(row%2)
            for col in range(15):
                a,b=max(x0,start+.198*col),min(x1,start+.198*(col+1))
                if b-a<.011:continue
                B(I,(a+b)/2,front+.006,floor+row*rise+.0014,b-a-.003,.012,rise-.0028,'course_'+str((row+col*3)%4))
        B(I,cx,(front+back)/2+.006,floor+.304,x1-x0,back-front-.012,.006,R)
    with K.tag('挂伞架'):
        # The long metal rail is fixed to the wall directly under the high window.
        length=w-.504
        h=z+1.417
        B(E,cx,back-.020,h-.033,length,.043,.071,'rack_metal')
        B(E,cx,back-.044,h-.026,length-.036,.005,.023,'rack_edge')
        B(E,cx,back-.030,h+.035,length+.008,.062,.009,'rack_metal')
        for side in (-1,1):
            B(E,cx+side*length/2,back-.028,h-.036,.009,.058,.083,'rack_edge')
        for s in (-.47,-.235,0,.235,.47):
            p=cx+s*length
            pipe((p,back-.04,h+.026),(p,back-.046,h+.026),.0065,S,E,12)
        with K.tag('挂伞钩'):
            for j in range(13):
                u=cx+(j-6)*.174
                loop_hook(u,back,h)
                if z==H and j in (0,2,3,5,10):
                    wet_umbrella(u,back-.09,h,(.315,.38,.276,.397,.335,.351)[j%6],'rain_ash' if j==2 else 'rain_cloth',j+.3)
