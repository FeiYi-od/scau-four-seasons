# SPDX-License-Identifier: GPL-3.0-only
"""South front of the library. Build once into the global campus collection.
The work is layered in front of design.library, in local metres. See libdetail.md.
"""
from math import radians,cos,sin,pi
from random import Random
import bpy
from archkit import Build,palette,material
from mathutils import Vector
A=radians(11.73)
def world(x,y,z):
    return (-496+(x-9.92)*cos(A)-y*sin(A),19+(x-9.92)*sin(A)+y*cos(A),z)

red='馆舍赤陶';brown='馆舍褐陶';frame='馆舍白铝';sill='馆舍檐板';dark='馆舍暗缝'
steel='不锈钢';ink='馆舍墨色';pale='馆舍石材';grey='馆舍深石';tile='馆舍米灰'
palette.update({
 red:('BD664E',.71,0,'brick'),brown:('A95440',.7,0,'brick'),
 frame:('E8E4D9',.37,.22,'plaster'),sill:('F0EDE4',.58,.04,'plaster'),
 dark:('443E3A',.62,.17,''),ink:('201B19',.71,.03,''),
 pale:('CBC1B1',.67,0,'stone'),grey:('8E877C',.71,0,'stone'),tile:('B9B3AC',.66,0,'stone'),
 '楣窗':('9DA9A5',.12,.16,'glass'),'廊窗':('65999F',.08,.25,'glass'),
 '紫檀窗芯':('5C3530',.38,.11,''),'暗窗芯':('35302B',.31,.1,''),
 '茶窗芯':('714944',.32,.1,''),'门玻璃':('243337',.11,.21,'glass'),
 '馆名石':('A39C8D',.84,0,'stone'),'檐口透光板':('D8D4C9',.35,.2,''),
 '反光条':('B7BDB6',.43,.15,''),'门扇铝材':('AEB3AA',.28,.47,''),
})
def front(m):
    b=m.box; r=Random(24901)
    m.g('陶砖壁柱与白色格栅',.007)
    # Recess the backing and set the square lattice in individual bays.
    for side in (-1,1):
        for x,w,lo,hi,key in [(15.8,1.,4.67,22.96,red),(11,.96,4.67,22.96,red),
                                (13.43,.56,4.67,19.56,brown),(6,.65,4.67,19.56,brown)]:
            if x==6:w=.86
            b(side*x,-15.31,(lo+hi)*.5,w,.47,hi-lo,key)
            b(side*x,-15.30,4.89,w+.05,.57,.43,grey)
        b(side*14.09,-14.69,7.02,4.72,.26,4.73,red)
        b(side*14.08,-14.95,6.45,4.47,.14,3.19,'楣窗')
        for j in range(19): b(side*(11.79+.253*j),-15.04,6.45,.023,.038,3.16,frame)
        for j in range(14): b(side*14.08,-15.05,4.87+.244*j,4.6,.042,.023,frame)
    b(0,-14.83,13.45,31.61,.096,10.72,brown)
    for x0,x1,n,k in [(-5.59,5.59,19,0),(6.38,10.55,7,1),(11.44,13.21,3,1),(13.66,15.36,3,1)]:
        for s in ([-1,1] if k else [1]):
            w=x1-x0;mid=s*(x1+x0)/2;dx=w/n;z0=8.26 if x0<11 else 8.02;z1=18.37
            b(mid,-14.94,(z0+z1)*.5,w,.085,z1-z0,'紫檀窗芯')
            for i in range(n):
                x=s*(x0+(i+.5)*dx)
                key=r.choice(['暗窗芯','茶窗芯','紫檀窗芯','紫檀窗芯'])
                b(x,-14.996,(z0+z1)*.5,dx-.011,.042,z1-z0,key)
                b(x,-15.036,(z0+z1)*.5,.026,.033,z1-z0,'紫檀窗芯')
                b(s*(x0+dx*i),-15.151,(z0+z1)*.5,.075,.234,z1-z0+.046,frame)
            b(s*x1,-15.151,(z0+z1)*.5,.075,.234,z1-z0+.046,frame)
            for j in range(19):
                z=z0+(z1-z0)*j/18
                b(mid,-15.154,z,w+.04,.236,.09 if j in (0,18) else .065,frame)
            b(mid,-15.11,z0-.082,w+.14,.445,.099,sill)
    m.g('楣窗与通高采光带',.006)
    b(0,-14.64,19.06,31.92,.465,1.35,red)
    for i in range(15):
        x=(i-7)*1.398
        b(x,-14.947,19.11,1.36,.099,1.11,'楣窗')
        b(x-.69,-15.034,19.11,.066,.11,1.13,frame)
    for h in (18.51,19.7):b(0,-15.03,h,21,.25,.087,frame)
    b(0,-14.337,21.31,32.31,.136,3.06,'廊窗')
    b(0,-14.508,20.12,32.21,.14,.729,'楣窗')
    for i in range(143):
        b(-15.979+i*.225,-14.605,20.12,.026,.052,.697,frame)
    for j in range(4):b(0,-14.593,19.79+.221*j,32.22,.051,.029,frame)
    for i in range(23):
        x=1.444*(i-11)
        b(x,-14.528,21.36,.078,.14,3.02,frame)
        for z in (20.63,21.38,22.13):b(x,-14.627,z,.052,.51,.062,steel)
    for z in (20.52,21.28,22.04,22.79):b(0,-14.49,z,32.28,.127,.074,frame)
    m.g('出檐拼板与滴水边',.011)
    b(0,-18.556,23.36,39.02,.145,.876,sill)
    b(0,-18.66,23.732,39.184,.21,.138,'女儿墙收边')
    b(0,-18.658,23.46,39.08,.072,.037,grey)
    for j in range(-9,10):b(j*2,-18.637,23.304,.018,.024,.779,grey)
    b(0,-16.454,22.801,39.02,4.262,.112,sill)
    for j in range(-9,10):b(j*2,-16.46,22.742,.023,4.26,.018,grey)
    for j in range(3):b(0,-14.755-1.72*j,22.743,39,.023,.018,grey)
    for s in (-1,1):
        for y in (-13.688,-4.21):
            b(s*19.47,y,23.69,.17,9.47,.149,'女儿墙收边')
    for j in range(-9,10):b(j*2,-9,23.758,.022,18.92,.016,grey)
    for j in range(7):b(0,-17.5+2.75*j,23.761,38.85,.028,.016,grey)

def lobby(m):
    b=m.box
    m.g('玻璃门扇与拉手',.006)
    b(0,-15.355,6.25,21.6,.10,3.14,'门玻璃')
    for i in range(17):
        x=(i-8)*1.292
        b(x,-15.436,6.23,.076,.101,3.101,'门扇铝材')
        if i in (3,7,9,13):
            for s in (-1,1):
                u=x+.13*s
                m.rod((u,-15.602,5.236),(u,-15.602,6.278),.023,steel)
                for z in (5.347,6.167):m.rod((u,-15.6,z),(u,-15.43,z),.019,steel)
        if i<16:
            b(x+.646,-15.43,5.782,1.22,.034,.08,'反光条')
            b(x+.646,-15.43,4.77,1.22,.061,.13,'门扇铝材')
    for z in (4.705,7.143,7.785):b(0,-15.462,z,21.02,.101,.13,'门扇铝材')
    b(0,-15.514,7.369,12.11,.17,.34,'门扇铝材')
    for x in (-5.98,5.98,-10.94,10.94):b(x,-15.65,6.32,.78,.74,3.284,red)
    m.g('入口雨篷与吊顶',.01)
    b(0,-19.391,8.102,23.22,.18,.725,sill)
    b(0,-19.463,8.489,23.29,.27,.093,'黑色龙骨')
    b(0,-17.51,8.459,23.19,4.15,.091,'女儿墙收边')
    b(0,-17.486,7.818,23.12,3.94,.184,sill)
    for x in (-10.77,-5.95,5.95,10.77):b(x,-17.52,7.701,.46,3.92,.25,frame)
    for i in range(-6,7):b(1.68*i,-17.51,7.721,.016,3.84,.016,grey)
    for j in range(-5,6):
        x=1.914*j
        b(x,-19.494,8.105,.016,.029,.735,'女儿墙收边')
        if j%2==0:
            m.rod((x,-18.91,7.692),(x,-18.91,7.733),.151,'黑色龙骨',14)
            m.rod((x,-18.91,7.689),(x,-18.91,7.705),.128,'檐口透光板',14)

def stairs(m):
    b=m.box; r=Random(7)
    m.g('石阶拼缝与防滑边',.0045)
    b(0,-16.53,4.456,29.32,2.44,.445,grey)
    b(0,-16.563,4.682,27.85,2.287,.04,pale)
    for k in range(32):
        y=-33.8+k*.512;z=(k+1)*.146
        b(0,y-.248,z-.046,27.84,.056,.135,grey)
        for j in range(14):b((j-6.5)*1.985,y-.013,z+.012,1.977,.513,.034,r.choice([pale,tile,pale]))
        b(0,y-.214,z+.031,27.775,.021,.01,grey)
    m.g('双侧花池与不锈钢扶手',.004)
    for side in (1,-1):
        for k in range(33):
            y=-33.8+k*.512;z=(k+1)*.146
            b(side*14.4,y,z+.198,1.03,.52,.051,'石材分缝')
            for x in [13.919,14.862]:b(side*x,y,z+.11,.11,.522,.32,tile)
            b(side*14.841,y,.5*z,.168,.526,z+.02,red)
        for x in (13.93,14.87):
            x*=side
            def pt(k,z):return (x,-33.8+.512*k,.146*(k+1)+z)
            for k in range(0,33,2):
                m.rod(pt(k,.237),pt(k,1.267),.039,'沟沿铁件',8)
                m.rod(pt(k,.23),pt(k,.297),.083,steel)
            for z in (.457,.659,.868,1.073,1.27):
                m.rod(pt(-.457,z),pt(32.37,z),.038 if z>1.2 else .019,steel,8)
            m.rod(pt(-.457,1.27),pt(-.457,.265),.039,steel)
        for x in (15.4,16.4):
            b(x*side,-16.2,2.295,1,3.21,4.788,red)
        # Coping slopes continuously behind the existing stepped kerb.
        x=14.398*side
        def pt(k,z):return (x,-33.8+.512*k,.146*(k+1)+z)
        m.rod(pt(-.5,1.135),pt(32.5,1.135),.046,steel)
    m.g('前坪铺地与分格',.004)
    for k in range(20):
        y=-34.432-.75*k
        for j in range(15):
            x=-5.25+j*1.5
            b(x,y,.039,1.491,.741,.114,r.choice([pale,tile,tile]) if j%5 else grey)
        if k<2:
            for j in range(6):b(-6.75-j*1.5,y,.039,1.491,.741,.114,tile)
    for j in range(11):
        for k in range(6):b(.05+1.5*k,-49.56-j,.039,1.488,.99,.114,tile if k in (1,2,3,4) else grey)
    for x in (-6.18,16.68):b(x,-41.55,.069,.345,14.98,.17,grey)
    for y in (-35.18,-38.18,-41.18,-44.18,-47.18):
        b(5.25,y,.094,22.49,.126,.014,grey)
    for y in (-25.2,-31.6):
        x=19.6
        for j in [-1,1]:b(x+j*1.15,y,.215,.244,.56,.5,grey)
        b(x,y,.456,2.71,.61,.134,tile)
    for j in range(5):
        for k in range(15):b(16.056+1.798*j,-17.98-1.273*k,.035,1.784,1.263,.109,tile if j%2 else pale)
def plaque(m):
    from entrance import typeface
    x,y=13.47,-39.64
    m.g('馆名石',0)
    profile=[(-1.36,-.14),(1.36,-.14),(1.29,.46),(1.31,1.634),(1.207,1.96),(.92,2.08),(.49,2.242),(.32,2.43),(-.234,2.377),(-.978,2.488),(-1.301,2.342),(-1.318,1.922),(-1.382,.816)]
    rows=[[(x+u*scale,y+dy,z*scale+.112) for u,z in profile] for scale,dy in ((.947,-.476),(1.,-.295),(1.032,.162),(.91,.55))]
    m.skin([row[::-1] for row in rows],'馆名石',False,True,True)
    font=typeface(True)
    if not font:return
    cu=bpy.data.curves.new('馆名','FONT');cu.font=font;cu.body='圖書館';cu.resolution_u=4
    cu.size=.68;cu.extrude=.008;cu.align_x='CENTER';cu.align_y='CENTER'
    ob=bpy.data.objects.new('馆名',cu);bpy.context.collection.objects.link(ob)
    mesh=bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    offset=len(m.verts)
    m.verts.extend((x+v.co.x,y-.484-v.co.z,1.313+v.co.y) for v in mesh.vertices)
    for f in mesh.polygons:m.face(tuple(offset+i for i in f.vertices),ink)
    bpy.data.objects.remove(ob,do_unlink=True);bpy.data.meshes.remove(mesh);bpy.data.curves.remove(cu)
    if not font.users:bpy.data.fonts.remove(font)

def build(parent_collection):
    m=Build('图书馆 · 南入口')
    front(m);lobby(m);stairs(m);plaque(m)
    objs=m.finish()
    for ob in objs:
        for c in list(ob.users_collection):
            if c!=parent_collection:c.objects.unlink(ob)
        if ob.name not in parent_collection.objects:parent_collection.objects.link(ob)
        ob.location=world(0,0,0);ob.rotation_euler.z=A
        ob['参考']='华南农业大学图书馆《图书馆风貌》'
        ob['依据']='据馆方图像推算外观与尺度，景石位置推定'
    return objs
