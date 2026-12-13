# SPDX-License-Identifier: GPL-3.0-only
"""W74. Call apply() after opening R22. No camera or scene changes.
See landmarks/CLOCK.md and references/clockclose-02.jpg. Small fittings,
weather, seams and the time are estimates. The photo cannot resolve lettering.
"""
import bpy
from math import sin, cos, tau
from pathlib import Path
import sys

Z = 21.15 * 6.22 / 4.3
TAG = 'W74 · 近景钟面'


def _dial(ob):
    # Keep the object, original slots, pivot and collection membership intact.
    from clocktower import part
    old = ob.data
    data = part(None)
    steel, bronze = '钢窗', '釉铜'
    for i in range(4):
        face = data.local(yaw=i*tau/4, dz=Z)

        def turn(profile, material, x=0, z=0, n=144, hollow=False):
            rows = [[(x+r*cos(tau*j/n), -depth, z+r*sin(tau*j/n))
                     for j in range(n)] for r,depth in profile]
            start = len(data.verts)
            face.sweep(rows,material,lids=not hollow)
            if hollow:
                a = start + (len(rows)-1)*n
                for j in range(n):
                    k=(j+1)%n
                    face.add((a+j,a+k,start+k,start+j),material)

        def bar(angle, low, high, w0, w1, back, front, material=steel, x=0,z=0):
            # Pressed flat stock with a shallow bevel. Widths are full widths.
            ca,sa=cos(angle),sin(angle)
            bevel=min(.003,(front-back)*.35,min(w0,w1)*.17)
            def row(d,b):
                return [(x+u*ca+v*sa,-d,z-u*sa+v*ca)
                        for u,v in ((-w0/2+b,low+b),(w0/2-b,low+b),
                                    (w1/2-b,high-b),(-w1/2+b,high-b))]
            face.sweep([row(back,0),row(front-bevel,0),row(front,bevel)],material)

        # Layered rolled rim, inner gasket, enamel face and raised hour chapter.
        turn([(1.219,2.623),(1.247,2.824),(1.247,2.888),
              (1.232,2.924),(1.211,2.930)],bronze)
        turn([(1.209,2.923),(1.207,2.939),(1.199,2.951),
              (1.162,2.951),(1.156,2.943),(1.156,2.924)],steel,hollow=True)
        turn([(1.161,2.928),(1.161,2.936)],'钟盘')
        for radius,width,depth in ((1.126,.016,2.949),(.714,.030,2.958)):
            a=radius+width/2
            b=radius-width/2
            turn([(a,2.935),(a,depth-.003),(a-.003,depth),
                  (b+.003,depth),(b,depth-.003),(b,2.935)],steel,hollow=True)
        for tick in range(60):
            t=tau*tick/60
            if tick%5:
                bar(t,1.061,1.114,.012,.012,2.935,2.941)
            else:
                w=.094 if tick%15==0 else .067
                bar(t,.724,1.121,w,w+.011,2.934,2.968)
                # Slotted bezel fasteners, positioned between hour markers.
                u=t+tau/24
                x,z=1.183*sin(u),1.183*cos(u)
                turn([(.012,2.950),(.012,2.954),(.010,2.957)],bronze,x,z,12)
                bar(2.33*t,-.008,.008,.004,.004,2.956,2.958,steel,x,z)
        # The small red trace at twelve is left abstract. No invented names.
        turn([(.037,2.935),(.037,2.938)],'灯红',z=.467,n=28)
        # 14:12. The hour hand advances half a degree per elapsed minute.
        turn([(.094,2.935),(.094,2.980),(.083,2.987)],steel,n=48)
        bar(tau*132/720,-.078,.616,.099,.061,2.980,3.001)
        turn([(.063,2.999),(.063,3.011)],bronze,n=40)
        bar(tau*12/60,-.095,1.022,.052,.026,3.009,3.027)
        turn([(.071,3.026),(.071,3.036),(.062,3.044)],steel,n=48)
        turn([(.031,3.043),(.031,3.052),(.027,3.056)],bronze,n=32)
        bar(.48,-.019,.019,.006,.006,3.055,3.057)
    slots = [next(j for j,m in enumerate(old.materials) if m and m.name.endswith(k))
             for k in data.used]
    mesh=bpy.data.meshes.new(ob.name+' · 14时12分')
    for m in old.materials:
        mesh.materials.append(m)
    mesh.from_pydata(data.verts,[],data.faces)
    mesh.polygons.foreach_set('material_index',[slots[j] for j in data.slots])
    mesh.update()
    ob.data=mesh
    ob['钟面说明']='四面暂用同一时刻 14:12。字样不可辨，留白。圈缘螺钉及指针截面为推定。'
    return len(mesh.polygons)


def _stone(mat):
    """Layer fine aggregate, lift lines and local drips over R21 stone nodes."""
    nt=mat.node_tree
    bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    def node(kind,col,row,label=''):
        n=nt.nodes.new('ShaderNode'+kind)
        n.location=(-2700+col*215,-1600+row*340)
        n.label=label
        return n
    def wire(sock,val):
        if isinstance(val,(float,int,tuple)):
            sock.default_value=val
        else:
            nt.links.new(val,sock)
    def calc(op,a,b,c,r,label=''):
        q=node('Math',c,r,label)
        q.operation=op
        wire(q.inputs[0],a)
        if b is not None:wire(q.inputs[1],b)
        return q.outputs[0]
    def range01(val,start,end,amount,c,r,label=''):
        q=node('MapRange',c,r,label)
        q.clamp=True
        for sock,v in zip(q.inputs,(val,start,end,0.,amount)):wire(sock,v)
        return q.outputs[0]
    def noise(v,scale,c,r,label):
        q=node('TexNoise',c,r,label)
        wire(q.inputs['Vector'],v)
        q.inputs['Scale'].default_value=scale
        q.inputs['Detail'].default_value=3.5
        return q.outputs['Fac']
    p=node('TexCoord',0,0,'塔身局部米制坐标').outputs['Object']
    sep=node('SeparateXYZ',1,0)
    wire(sep.inputs[0],p)
    x,y,z=sep.outputs[:3]
    ax=calc('ABSOLUTE',x,None,2,1)
    ay=calc('ABSOLUTE',y,None,2,0)
    u=calc('MINIMUM',ax,ay,3,1,'距四面钟轴')
    middle=range01(u,1.16,.14,1.,4,1,'雨水集中在底缘')
    dz=calc('SUBTRACT',Z,z,2,-1)
    top=range01(dz,.92,1.26,1.,3,-1)
    fade=range01(dz,4.98,1.26,1.,3,0)
    envelope=calc('MULTIPLY',top,fade,4,0)
    wet=calc('MULTIPLY',middle,envelope,5,1)
    stretch=node('VectorMath',1,-2,'纵向水迹')
    stretch.operation='MULTIPLY'
    wire(stretch.inputs[0],p)
    wire(stretch.inputs[1],(1.,1.,.066))
    rain=noise(stretch.outputs[0],8.2,2,-2,'水分流挂')
    thin=range01(rain,.41,.685,.56,4,-2)
    drip=calc('MULTIPLY',thin,wet,6,1,'钟座下方雨痕')
    stain=calc('MULTIPLY',thin,.26,6,0,'塔身自然风化')
    offset=calc('ADD',z,.375,2,-3)
    seam=calc('PINGPONG',offset,1.625,3,-3,'分段浇筑估计间距 3.25 米')
    edge=range01(seam,.009,.002,.43,4,-3,'浅施工缝')
    rim=range01(seam,.055,.002,.119,5,-3,'缝口积尘')
    joint=calc('ADD',edge,rim,6,-3)
    weather=calc('ADD',drip,stain,7,1)
    amount=calc('ADD',joint,weather,8,0)
    grain=noise(p,79.,3,-4,'水刷石细骨料')
    flecks=range01(grain,.65,.27,.185,6,-4)
    total=calc('ADD',amount,flecks,9,0)
    color=node('MixRGB',10,0,'保留原水刷石色阶')
    color.blend_type='MULTIPLY'
    wire(color.inputs[0],total)
    wire(color.inputs[1],bs.inputs['Base Color'].links[0].from_socket)
    wire(color.inputs[2],(.39,.294,.202,1.))
    wire(bs.inputs['Base Color'],color.outputs[0])
    bump=node('Bump',10,-2,'浅缝与外露骨料')
    wire(bump.inputs['Height'],calc('SUBTRACT',grain,edge,8,-3))
    wire(bump.inputs['Distance'],.0036)
    wire(bump.inputs['Strength'],.52)
    if bs.inputs['Normal'].is_linked:
        wire(bump.inputs['Normal'],bs.inputs['Normal'].links[0].from_socket)
    wire(bs.inputs['Normal'],bump.outputs[0])


def apply():
    """In-memory, repeatable. Retains both original tower objects."""
    folder=str(Path(__file__).resolve().parent)
    if folder not in sys.path:sys.path.insert(0,folder)
    dial=bpy.data.objects['泰山钟楼 ∙ 四面钟盘和指针']
    shaft=bpy.data.objects['泰山钟楼 ∙ 水刷石折面与金属尖顶']
    if not dial.get(TAG):
        _dial(dial)
        dial[TAG]=True
    if not shaft.get(TAG):
        slot=next(s for s in shaft.material_slots if s.material and '钟体石材' in s.material.name)
        stone=slot.material.copy()
        stone.name='五山实景 ∙ 钟体石材 · 雨迹与分缝'
        _stone(stone)
        slot.material=stone
        shaft[TAG]=True
        shaft['表面说明']='施工分缝间距、雨痕分布为视觉推定。'
    return {'dials':4,'time':'14:12','faces':len(dial.data.polygons)}
