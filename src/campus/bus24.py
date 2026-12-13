# SPDX-License-Identifier: GPL-3.0-only
"""R24. Local details for the stationary southbound campus shuttle. See gate_check/references/423.jpg.
Route 2 and school name only. No registration, advertising or operator identity reproduced."""
import bpy,bmesh,math
from math import sin,cos,pi,tau
from arena.gym import Fabric,material,FINISH
D=bpy.data
# 华南农业大学 · 16 by 16 per character, precomputed for cross-platform reconstruction
DOTS=(0x0,
      0x198001800260018001800330,
      0x199801800260018001803330,
      0x990018002603ffc7ffe3b18,
      0xc0001803260318c01800f18,
      0x7ffe7ffe326631cc2184039c,
      0x60060180326c01c03ffc03d6,
      0x60060180126c1960264c6310,
      0xff003801a681f30224c3e10,
      0xf0002c01a7806382ffc0198,
      0x18006c00a78063e218c0180,
      0x7ffe0c6002600c2627ec7ffe,
      0x1801c3802603d20218c0180,
      0x180781e026079e0318c0180,
      0x1c0200c7ffe20f0398c0180,
      0xc0000000000030380c0180)

def glass(m,fac):
    t=m.node_tree
    p=t.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(.028,.057,.08,1)
    p.inputs['Metallic'].default_value=.47
    p.inputs['Roughness'].default_value=.137
    p.inputs['Coat Weight'].default_value=.93
    p.inputs['Coat Roughness'].default_value=.08
    p.inputs['Transmission Weight'].default_value=0.
    tr=t.nodes.new('ShaderNodeBsdfTransparent')
    tr.inputs[0].default_value=(.79,.93,.97,1)
    tr.location=(0,-390)
    fres=t.nodes.new('ShaderNodeFresnel');fres.location=(-380,-620)
    blend=t.nodes.new('ShaderNodeMapRange');blend.location=(-150,-630)
    blend.inputs[3].default_value=fac;blend.inputs[4].default_value=.11
    mix=t.nodes.new('ShaderNodeMixShader');mix.location=(362,123)
    out=t.nodes.get('Material Output');out.location=(584,132)
    link=t.links.new
    link(fres.outputs[0],blend.inputs[0]);link(blend.outputs[0],mix.inputs[0])
    link(p.outputs[0],mix.inputs[1]);link(tr.outputs[0],mix.inputs[2])
    link(mix.outputs[0],out.inputs[0])

def apply():
    bus=D.objects['粤汉路 · 南向校巴']
    if bus.get('驾驶室细化'):return bus
    bus.data=bus.data.copy()
    me=bus.data
    me.name='粤汉路 · 校巴驾驶室与车体'
    pal={
        '窗胶':('151c24',.39,.06),'显示底':('0c1521',.49,.04),'黄绿点阵':('d2fc63',.37,.05),
        '紫色点阵':('efa1ff',.25,.06),'行车灯':('ffefce',.14,.28),'反射碗':('818e9f',.18,.92),
        '灯罩':('a9c0c9',.13,.42),'路牌黄':('e9ac20',.23,.22),'示宽灯':('f59421',.22,.32),
        '尾灯':('d61020',.21,.27),'灰蓝座布':('42586d',.69,.03),'车厢':('bcb4a5',.73,.04),
        '扶杆':('ce9f48',.33,.56),'驾驶员':('c18764',.61,.0),'短袖':('76a8ca',.68,.01),
        '表台':('30383f',.52,.09),'发色':('271e19',.69,.03),'磨砂纸':('e2ebef',.82,.01),
        '金属条':('b6bbba',.22,.8),'屏幕':('58aebe',.29,.14)}
    FINISH.update(pal)
    for name,power in {'黄绿点阵':2.15,'紫色点阵':2.3,'示宽灯':.25,'行车灯':1.28,'屏幕':.65,'尾灯':.32}.items():
        m=material(name)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Emission Color'].default_value=m.diffuse_color
        p.inputs['Emission Strength'].default_value=power
    wind=me.materials[20].copy();wind.name='粤汉路 · 夹层前风挡';glass(wind,.81)
    side=me.materials[20].copy();side.name='粤汉路 · 侧窗隔热膜';glass(side,.53)
    me.materials[20]=side
    me.materials.append(wind);wi=len(me.materials)-1
    # Make the actual front shell transparent through the old mid-height seam.
    # Delete the redundant overlay rather than tinting the original opaque panel.
    bm=bmesh.new()
    bm.from_mesh(me)
    remove=[]
    for f in bm.faces:
        x,y,z=f.calc_center_median()
        if f.index<336 and x>3.5 and abs(y)<1.13 and 1.258<z<2.91:
            f.material_index=wi if abs(y)<1.06 and z<2.768 else 0
        elif f.index>=336 and x>4.3 and abs(y)<.02 and f.material_index==20:
            remove.append(f)
        elif x>3.8 and z>2.37 and z<2.52 and abs(y)<.43 and f.index>10420:
            remove.append(f)
        elif f.material_index==11 and abs(x)>4.22:
            f.material_index=0
        elif x>4.2 and z<1.05 and abs(y)>.53 and f.index>336:
            f.material_index=14
    assert remove
    bmesh.ops.delete(bm,geom=remove,context='FACES')
    bm.to_mesh(me);bm.free()
    m=Fabric(None)
    m.part('南向校巴')
    B=m.box;R=m.rod
    def oval(x,y,z,a,b,c,k,n=16):
        def ring(t):
            return [(x+a*cos(t)*cos(j*tau/n),y+b*cos(t)*sin(j*tau/n),z+c*sin(t)) for j in range(n)]
        last=ring(-1.56)
        for j in range(1,9):
            q=ring(-1.56+j*.39)
            for i in range(n):
                m.smooth.append(len(m.f));m.face([last[i-1],last[i],q[i],q[i-1]],k)
            last=q
    def chain(path,r,k):
        for a,b in zip(path[:-1],path[1:]):R(a,b,r,k)
    # Facing the camera, the passenger doors are on the viewer's left.
    B(-4.12,3.91,-1.101,1.101,.61,.69,'表台')
    B(-4.,3.52,-1.,1.,2.819,2.909,'车厢')
    B(3.72,4.27,-1.,1.,1.063,1.302,'表台')
    B(3.8,4.24,-.04,.894,1.26,1.395,'窗胶')
    B(3.75,3.85,-.32,-.101,1.29,1.5,'表台')
    B(3.846,3.856,-.299,-.12,1.315,1.482,'屏幕')
    B(4.179,4.2,-.858,-.481,1.29,1.487,'磨砂纸')
    for j in range(4):
        B(4.2,4.205,-.818,-.541,1.321+j*.037,1.329+j*.037,'表台')
    for s in (-1,1):
        R((2.922,s*.896,.68),(2.922,s*.896,2.81),.02,'扶杆')
        R((-3.91,s*.647,2.51),(2.93,s*.647,2.51),.019,'扶杆')
        for i in range(8):
            x=-3.75+i*.817
            for dy in (.43,.855):
                y=s*dy
                B(x,x+.393,y-.193,y+.193,1.,1.127,'灰蓝座布')
                B(x-.068,x+.033,y-.197,y+.197,1.124,1.811,'灰蓝座布')
                oval(x-.037,y,1.826,.083,.183,.104,'灰蓝座布',10)
            if i%2==0:R((x,s*.643,2.501),(x,s*.643,2.831),.013,'金属条')
        R((3.205,s*1.104,1.309),(3.205,s*1.104,2.72),.021,'窗胶')
        # Windshield seal, corners and wiper pivots
        chain([(4.365,1.037*s,1.25),(4.301,1.035*s,1.751),(4.265,1.044*s,1.808),
               (4.136,1.026*s,2.185),(3.821,.966*s,2.77)],.029,'窗胶')
        oval(4.392,s*.765,1.252,.027,.046,.039,'窗胶')
    R((4.372,-1.043,1.252),(4.372,1.043,1.252),.024,'窗胶')
    # Seat, driver and steering wheel.
    B(2.961,3.118,.188,.776,1.,1.899,'灰蓝座布')
    oval(3.299,.485,1.521,.182,.254,.379,'短袖')
    oval(3.31,.49,1.897,.074,.079,.13,'驾驶员')
    oval(3.347,.488,2.015,.115,.099,.153,'驾驶员')
    oval(3.324,.488,2.103,.126,.109,.091,'发色')
    oval(3.449,.488,2.014,.028,.022,.032,'驾驶员',10)
    R((3.76,.49,1.121),(3.681,.49,1.478),.04,'窗胶')
    chain([(3.681+.145*cos(j*tau/32),.49+.198*sin(j*tau/32),1.478+.122*cos(j*tau/32)) for j in range(33)],.015,'窗胶')
    for s in (-1,1):
        a=(3.33,.49+s*.222,1.696);b=(3.467,.49+s*.254,1.48);c=(3.683,.49+s*.195,1.496)
        R(a,b,.073,'短袖',12);R(b,c,.04,'驾驶员',10);oval(*c,.061,.039,.04,'驾驶员',10)
        R(c,(3.681,.49,1.478),.019,'窗胶')
    # LED lamps on a dark fascia behind the rake of the laminated windscreen.
    def led(y,z,dy,dz,key):
        def co(u,v):return (3.973-.502*(v-2.51),u,v)
        m.face([co(y-dy,z-dz),co(y+dy,z-dz),co(y+dy,z+dz),co(y-dy,z+dz)],key)
    m.slab([(3.599,-.87),(3.969,-.87),(3.969,.87),(3.599,.87)],2.51,2.519,'显示底')
    m.face([(3.967,-.893,2.50),(3.967,.893,2.50),(3.821,.843,2.792),(3.821,-.843,2.792)],'显示底')
    for j,row in enumerate(DOTS):
        for x in range(96):
            if row>>x&1:led(-.49+x*.0136,2.737-j*.0128,.00595,.0057,'黄绿点阵')
    for j,row in enumerate(('01110','11011','00011','00110','01100','11000','11111')):
        for x,c in enumerate(row):
            if c=='1':led(-.692+.021*x,2.704-j*.022,.009,.01,'紫色点阵')
    for j in range(36):led(-.65+.119*cos(tau*j/36),2.639+.111*sin(tau*j/36),.009,.009,'紫色点阵')
    # Amber plates with fixing screws, left blank on purpose.
    for s,xx,z in ((1,4.374,.602),(-1,-4.292,.815)):
        R((xx,0,z),(xx+s*.012,0,z),.074,'窗胶',width=.488)
        R((xx+s*.013,0,z),(xx+s*.019,0,z),.063,'路牌黄',width=.443)
        for y in (-.191,.191):
            R((xx+s*.019,y,z+.033),(xx+s*.027,y,z+.033),.009,'金属条')
    oval(4.35,0,1.084,.021,.118,.056,'金属条')
    oval(4.365,0,1.085,.018,.095,.041,'表台')
    R((4.389,-.077,1.082),(4.389,.077,1.082),.008,'金属条')
    for s in (-1,1):
        chain([(4.338,.423*s,.787),(4.345,.627*s,.786),(4.345,.972*s,.811),(4.317,1.066*s,.927)],.011,'金属条')
        for y,z,rad in ((.724,.866,.067),(.86,.876,.055)):
            R((4.369,y*s,z),(4.41,y*s,z),rad,'反射碗',20)
            R((4.41,y*s,z),(4.414,y*s,z),rad*.81,'灯罩',20)
            R((4.414,y*s,z),(4.418,y*s,z),rad*.49,'行车灯',20)
        oval(4.38,.971*s,.901,.027,.04,.055,'示宽灯')
        for j in range(10):oval(4.397,(.628+.035*j)*s,.812+.021*(j/9)**2,.01,.014,.011,'行车灯',8)
        B(4.314,4.323,min(.653*s,.918*s),max(.653*s,.918*s),.554,.624,'表台')
        B(4.324,4.331,min(.716*s,.875*s),max(.716*s,.875*s),.568,.591,'行车灯')
        R((4.285,.221*s,.478),(4.303,.663*s,.714),.006,'表台')
        for j in range(4):
            R((-4.30,.917*s,1.017+.068*j),(-4.32,.917*s,1.017+.068*j),.027,'尾灯',width=.176)
        for j in range(3):
            oval(3.8,.68*s+j*.04*s,2.854,.027,.018,.018,'示宽灯',8)
            oval(-4.13,.744*s+j*.043*s,2.833,.024,.018,.017,'尾灯',8)
        for i in range(8):
            x=-3.68+.934*i
            B(x,x+.184,min(1.179*s,1.188*s),max(1.179*s,1.188*s),.519,.547,'示宽灯')
    R((-4.134,-.31,2.736),(-4.134,.31,2.736),.024,'尾灯')
    # Consolidate local details into the shuttle itself so any future relocation
    # preserves all local offsets. No camera or original nursery mesh is touched.
    ids={}
    for key in dict.fromkeys(m.colors):
        ids[key]=len(me.materials)
        me.materials.append(material(key))
    bm=bmesh.new()
    bm.from_mesh(me)
    verts=[bm.verts.new(co) for co in m.v]
    smooth=set(m.smooth)
    for j,(face,key) in enumerate(zip(m.f,m.colors)):
        poly=bm.faces.new([verts[k] for k in face])
        poly.material_index=ids[key]
        poly.smooth=j in smooth
    bm.to_mesh(me);bm.free()
    me.validate();me.update()
    bus['驾驶室细化']='实拍参考 423，2 路及校名字样，车牌留空。驾驶室构造与停靠位置为示意。'
    print('BUS24',len(me.vertices),len(me.polygons),flush=True)
    return bus
