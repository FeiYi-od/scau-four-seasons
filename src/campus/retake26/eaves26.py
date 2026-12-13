# SPDX-License-Identifier: GPL-3.0-only
"""Incremental on 26a. West-eave rafter ends, polychrome infills and glazing."""
import bpy, json
from math import sin,cos,tau,hypot
from random import Random
import facade26 as f

D=bpy.data
TAG='西檐26 · 方椽与彩绘'


def apply():
    roof=D.objects[f.HALL+'五片屋顶、歇山与吻兽']
    if TAG in roof:
        return json.loads(roof[TAG])
    beam=D.objects[f.HALL+'藻饰 · 花心、旋纹与垂花']
    r=Random(714)
    u=r.uniform
    b=f.Layer()
    def paint(label,pal):
        return f.paint('檐口 '+label,pal,(28,35,17),109,.79,bump=.0014,
                       stops=(.377,.502,.592))
    timber=paint('暗木','1c0e11 422123 825341')
    red=paint('朱漆','371c17 782d1f b57448')
    ash=paint('露底','41271e 84624e b29a76')
    amber=paint('退金','5a3821 a6793f cab071')
    cream=D.materials['西廊26 · 描粉']
    blue=D.materials['西廊26 · 退色花青']
    green=D.materials['西廊26 · 绿心']

    def box(x,y,z,w,d,h,m):
        start=len(b.v)
        for yy in (y-d/2,y+d/2):
            for a,c in [(-1,-1),(1,-1),(1,1),(-1,1)]:
                b.v.append((x+a*w/2,yy,z+c*h/2))
        for face in ((0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)):
            b.face([start+j for j in face],m)

    def stroke(points,y,th,m):
        for (x,z),(a,c) in zip(points,points[1:]):
            l=hypot(a-x,c-z)
            if l<.0001:continue
            t=th*u(.92,1.08)/l
            dx,dz=(z-c)*t,(a-x)*t
            b.poly([(x-dx,y,z-dz),(a-dx,y,c-dz),(a+dx,y,c+dz),(x+dx,y,z+dz)],m)

    # The red darts in J07 are the exposed undersides of long six-sided rafters.
    # Tuck just these rafters inside the roof shell, preserving every other tile.
    me=roof.data
    src=me.materials.find(f.HALL+'廊柱')
    caps=[p for p in me.polygons if p.material_index==src and p.loop_total==6
          and abs(p.center.y+7.7175)<.001 and abs(p.center.x)<11.39 and 8.60<p.center.z<9.02]
    assert len(caps)==47, len(caps)
    for p in caps:
        x,y,z=p.center
        i=min(p.vertices)
        for j in range(i,i+12):
            q=me.vertices[j].co
            q.y+=.14
            q.z+=.129 if j<i+6 else .178
        # Aged square timber, exposed face and stepped end-grain reveal.
        z-=u(.116,.138)
        box(x,-7.439,z,.153,.67,.159,r.choice((red,red,timber)))
        box(x,-7.786,z,.142,.029,.146,r.choice((red,ash)))
        box(x,-7.807,z,.109,.017,.114,r.choice((ash,amber,ash)))
        box(x,-7.819,z,.081,.011,.084,timber)
        for a in (-1,1):
            box(x+a*.019,-7.826,z,.014,.008,.061,r.choice((ash,red,amber)))
        box(x,-7.829,z+u(-.013,.013),.069,.008,.012,ash)
    me.update()
    # Recessed dark fascia below the rafter heads.
    box(0,-7.029,8.481,19.65,.215,.175,timber)
    box(0,-7.148,8.535,19.65,.026,.033,red)
    # Avoid the dotted line of exposed pale spacers under the cantilever.
    port=D.objects[f.HALL+'石阶、廊柱与飞檐彩画']
    f.reface(port,f.HALL+'砂岩',timber,
             lambda p: 8.095<p.center.z<8.239 and -6.50<p.center.y<-6.31)
    box(0,-6.495,8.164,19.63,.057,.165,timber)
    box(0,-6.526,8.104,19.63,.018,.032,red)

    posts=(-9.30,-6.535,-2.31,2.31,6.535,9.30)
    for a,c in zip(posts,posts[1:]):
        x=(a+c)/2
        h=min(1.,(c-a-.675)/3.822)
        # Double-line cartouche, scalloped shoulders and short pendant tabs.
        for side in (-1,1):
            for k,m in ((1.,cream),(.92,amber)):
                path=[(x+side*h*k*dx,7.555+k*dz) for dx,dz in
                      ((0,-.209),(.384,-.209),(.513,-.12),(.583,0),(.513,.12),(.391,.209),(0,.209))]
                stroke(path,-6.114,.007,m)
            for t in (.119,.297):
                box(x+side*h*t,-6.121,7.747,.043*h,.008,.101,timber)
                box(x+side*h*t,-6.127,7.757,.021*h,.006,.079,green)
            for i in (0,1):
                xx=x+side*h*(.90+.611*i)
                for s in (-1,1):
                    for turn in (-1,1):
                        cx=xx+turn*h*.176
                        cz=7.54+s*h*.188
                        line=[]
                        for j in range(31):
                            angle=j*.284
                            rad=(.109-j*.003)*h
                            line.append((cx+turn*rad*cos(angle),cz+s*rad*sin(angle)))
                        stroke(line,-6.108,.0075,cream)
    for x in posts:
        for side in (-1,1):
            line=[(x+side*(.558+.116*cos(j*.32)*(1-j/39)),7.083+.106*sin(j*.32)*(1-j/39))
                  for j in range(36)]
            stroke(line,-6.071,.010,amber)
            stroke([(x+side*dx,z) for dx,z in ((.337,7.186),(.45,7.102),(.565,7.206),(.726,7.17),(.901,7.205))],
                   -6.065,.008,cream)
        box(x,-6.162,7.405,.079,.055,.157,amber)
        box(x,-6.196,7.405,.051,.022,.131,green)
        box(x,-6.209,7.405,.027,.007,.102,ash)
    b.install(beam,'方椽与彩绘')
    obj=D.objects['西廊26 · 方椽与彩绘']
    obj.name=TAG
    bevel=obj.modifiers.new('旧木钝棱','BEVEL')
    bevel.width=.0024
    bevel.segments=2
    bevel.use_clamp_overlap=False

    # Interrupt the pale streaks with denser oxide freckles.
    column=D.materials['西廊26 · 粉柱 · 退朱']
    ramp=next(n for n in column.node_tree.nodes if n.type=='VALTORGB').color_ramp
    for el,v,col in zip(ramp.elements, (.392,.525,.607), ('5f221e','9c473e','d99686')):
        el.position=v
        el.color=f.rgba(col)
    for n in column.node_tree.nodes:
        if n.label=='颗粒比例':n.inputs[0].default_value=.74
        if n.label=='砂眼与失光':n.inputs['Scale'].default_value=77.
        if n.label=='顺纹方向与尺度':n.inputs[1].default_value=(19.,19.,4.1)
        if n.type=='BUMP':n.inputs['Distance'].default_value=.0022

    for i in range(1,7):
        mat=D.materials['西廊26 · 明窗 %02d'%i]
        bs=next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        bs.inputs['Coat Weight'].default_value=.065
        bs.inputs['Specular IOR Level'].default_value=.15 if i<5 else .29
        bs.inputs['Transmission Weight'].default_value=.12
        ramp=next(n for n in mat.node_tree.nodes if n.type=='VALTORGB').color_ramp
        for el in ramp.elements:
            el.color=tuple(c*(.38 if i<5 else .66) for c in el.color[:3])+(1.,)
    stats={'旧椽内收':len(caps),'方木端面':len(caps),'檐饰面':len(b.f),'调整窗材':6}
    roof[TAG]=json.dumps(stats,ensure_ascii=False)
    return stats
