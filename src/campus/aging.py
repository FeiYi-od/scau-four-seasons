# SPDX-License-Identifier: GPL-3.0-only
"""Tea Hill gate, worked in metres in the original gate's local space.

Call apply(common_collection) once after appending the gate. Everything is
stored on the meshes and in shader nodes. No images or file loading required.
"""
import bpy
import math
import random
import numpy as np

MASK = '茶山 · 石缝汇水'
FLOW = '茶山 · 偏流坐标'
TAG = 'chashan_rain_1'


class Nodes:
    def __init__(self,tree):
        self.t=tree

    def link(self,value,socket):
        if isinstance(value,bpy.types.NodeSocket):
            self.t.links.new(value,socket)
        else:
            socket.default_value=value

    def add(self,kind,x,y,label=''):
        n=self.t.nodes.new(kind if kind.startswith('Node') else 'ShaderNode'+kind)
        n.location=x,y
        n.label=label
        return n

    def math(self,x,y,op,*vs):
        n=self.add('Math',x,y)
        n.operation=op
        for i,v in enumerate(vs):self.link(v,n.inputs[i])
        return n.outputs[0]

    def remap(self,x,y,v,lo,hi,a,b,label=''):
        n=self.add('MapRange',x,y,label)
        n.clamp=True
        for i,val in enumerate((v,lo,hi,a,b)):self.link(val,n.inputs[i])
        return n.outputs[0]

    def noise(self,x,y,vec,scale,detail,label):
        n=self.add('TexNoise',x,y,label)
        self.link(vec,n.inputs[0])
        n.inputs['Scale'].default_value=scale
        n.inputs['Detail'].default_value=detail
        n.inputs['Roughness'].default_value=.61
        return n.outputs[0]

    def tint(self,x,y,base,color,factor,label,mode='MULTIPLY'):
        n=self.add('MixRGB',x,y,label)
        n.blend_type=mode
        for i,v in enumerate((factor,base,color)):self.link(v,n.inputs[i])
        return n.outputs[0]


def _masonry(mesh,pillar):
    """Signed distance across a leak, distance down, and joint porosity.
    The coordinates vary linearly across a face, even after triangulation.
    """
    rng=random.Random(314 if pillar else 945)
    masks=np.zeros((len(mesh.loops),3),'f')
    flows=np.zeros_like(masks)
    for p in mesh.polygons:
        if abs(p.normal.z)>.35 or p.area<.012:continue
        x,y,z=p.center
        axis=int(abs(p.normal.x)>abs(p.normal.y))
        pts=[mesh.vertices[i].co for i in p.vertices]
        top=max(v.z for v in pts)
        width=max(v[axis] for v in pts)-min(v[axis] for v in pts)
        h=top-min(v.z for v in pts)
        if min(width,h)<.025:continue
        anchor=p.center[axis]+rng.uniform(-.4,.4)*width
        rad=rng.uniform(.17,.57)
        length=min(h*1.5,rng.uniform(.28,1.22))
        strength=rng.uniform(.11,.56)
        # The front left pier in the photograph has the heaviest seepage
        # at the inner corner directly below the eave.
        if pillar:
            if z<1.35:strength=rng.uniform(.37,.92)
            elif z<5.5:strength*=.50
            elif z>11:strength*=.66
            if y<-2.5 and not axis and 3.5<abs(x)<5:
                presets={
                    (-1,8):(-3.87,.44,1.38,1.04),
                    (-1,7):(-4.43,.42,.78,.89),
                    (-1,10):(-3.82,.54,1.29,.66),
                    ( 1,8):(4.17,.38,.96,.72),
                    ( 1,7):(3.92,.32,.67,.48),
                    ( 1,10):(4.57,.61,1.65,.74),
                }
                anchor,rad,length,strength=presets.get((1 if x>0 else -1,round(z)),(anchor,rad,length,strength))
        elif abs(x)<3.6 and not axis:
            if 8.1<z<8.87:
                idx=round(x/1.07)+3
                edge,rad,length,strength=[
                    (.41,.48,.91,.54),(.46,.37,1.03,.77),(.44,.18,1.12,.92),
                    (.27,.56,.97,.35),(-.44,.41,.89,.73),(-.21,.32,.74,.43),(.44,.32,.75,.51)
                ][idx]
                anchor=x+edge
            elif 8.87<z<9.95:anchor,rad,length,strength=1.72,.43,1.08,.30
            else:anchor,rad,length,strength=-2.59,.93,.65,.37
        drift=rng.uniform(-.105,.105)
        for i,v in zip(p.loop_indices,pts):
            depth=top-v.z
            run=v[axis]-depth*drift
            masks[i]=((run-anchor)/rad,depth/length,strength)
            flows[i]=(run*9.4,v[1-axis]*7.7,v.z*.94)
    for name,a in ((MASK,masks),(FLOW,flows)):
        attr=mesh.attributes.get(name) or mesh.attributes.new(name,'FLOAT_VECTOR','CORNER')
        attr.data.foreach_set('vector',a.ravel())
    mesh.update()


def _rain_group():
    group=bpy.data.node_groups.new('茶山 · 石板接缝与水蚀','ShaderNodeTree')
    group.interface.new_socket(name='原石',in_out='INPUT',socket_type='NodeSocketColor')
    group.interface.new_socket(name='石面',in_out='OUTPUT',socket_type='NodeSocketColor')
    n=Nodes(group)
    inp=n.add('NodeGroupInput',-270,730)
    out=n.add('NodeGroupOutput',1490,640)
    v=n.add('Attribute',-2160,480,'缝口宽度、流长与渗透量')
    v.attribute_name=MASK
    f=n.add('Attribute',-2160,-190,'每块石材的斜率')
    f.attribute_name=FLOW
    sep=n.add('SeparateXYZ',-1930,480)
    n.link(v.outputs['Vector'],sep.inputs[0])
    across,down,power=sep.outputs
    pos=n.add('TexCoord',-2160,-500).outputs['Object']
    broad=n.noise(-1860,-530,pos,2.42,4.2,'水晕边缘')
    pore=n.noise(-1860,-950,pos,32.,3.2,'细孔')
    rivulet=n.noise(-1860,-102,f.outputs['Vector'],1.,3.1,'风偏流痕')
    skew=n.remap(-1615,-481,broad,.28,.72,-.36,.36)
    offset=n.math(-1390,598,'ADD',across,skew)
    radius=n.math(-1160,598,'ABSOLUTE',offset)
    width=n.remap(-935,598,radius,.26,1.28,1.,0.,'缝边扩散')
    length=n.remap(-1615,166,rivulet,.32,.68,-.58,.55)
    travel=n.math(-1390,278,'ADD',down,length)
    tail=n.remap(-1160,278,travel,.19,1.2,1.,0.,'随机断流')
    area=n.math(-688,572,'MULTIPLY',width,tail)
    leak=n.math(-462,487,'MULTIPLY',area,power)
    c=n.remap(-1270,-476,broad,.31,.61,.92,.09,'不均匀润湿')
    d=n.remap(-1270,-157,rivulet,.35,.62,1.14,.17,'毛细渗出')
    dust=n.remap(-1270,-830,pore,.32,.71,.23,-.19)
    damp=n.math(-946,-285,'MULTIPLY',c,d)
    wash=n.math(-706,-285,'ADD',damp,dust)
    wet=n.math(-462,-285,'MULTIPLY_ADD',wash,.9,.41)
    concentration=n.math(-218,410,'MULTIPLY',leak,wet)
    weather=n.math(0,300,'MULTIPLY_ADD',wash,.206,concentration)
    ramp=n.add('ValToRGB',296,397,'铁黄渗出与陈年积灰')
    ramp.width=234
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for j,(t,color) in enumerate([
        (.00,(.96,.98,1.058)),(.16,(.898,.914,.952)),(.35,(.84,.789,.635)),
        (.68,(.70,.567,.328)),(.99,(.458,.32,.166))
    ]):
        stop=ramp.color_ramp.elements.new(t) if j else ramp.color_ramp.elements[0]
        stop.position=t
        stop.color=(*color,1)
    n.link(weather,ramp.inputs[0])
    surface=n.tint(973,644,inp.outputs[0],ramp.outputs[0],1.,'叠加石材底色')
    n.link(surface,out.inputs[0])
    return group


def _insert(material,group=None,tint=None,wear=None):
    if material.get(TAG):return
    t=material.node_tree
    n=Nodes(t)
    bs=next(b for b in t.nodes if b.type=='BSDF_PRINCIPLED')
    base=bs.inputs['Base Color']
    source=base.links[0].from_socket if base.is_linked else tuple(base.default_value)
    x,y=bs.location
    for b in t.nodes:
        if b.type in ('BSDF_PRINCIPLED','OUTPUT_MATERIAL'):b.location.x+=1260 if wear is not None else 350
    if group:
        g=n.add('Group',x,y+160,'茶山 · 水蚀')
        g.node_tree=group
        g.width=240
        n.link(source,g.inputs[0])
        result=g.outputs[0]
    elif wear is not None:
        pos=n.add('NewGeometry',x,y-140).outputs['Position']
        fade=n.noise(x+238,y-120,pos,15.7,3.5,'反光膜剥蚀')
        dirt=n.remap(x+462,y-114,fade,.5-wear,.67-wear,.028,.635,'磨耗程度')
        dulled=n.tint(x+725,y+195,source,tint,1.,'褪色')
        result=n.tint(x+973,y+195,dulled,(.316,.264,.18,1.),dirt,'露出灰石','MIX')
    else:
        result=n.tint(x,y+162,source,tint,1.,'石色差')
    n.link(result,base)
    material[TAG]=True


def _unique_tint(o,tint,wear=None):
    for i,m in enumerate(o.data.materials):
        if not m or (wear is not None and '膜' not in m.name):continue
        if wear is None and i>0:continue
        mat=m.copy()
        mat.name='茶山 · '+o.name+' · '+('膜'+str(i) if wear is not None else '石色')
        _insert(mat,tint=(*tint,1.),wear=wear)
        o.material_slots[i].link='OBJECT'
        o.material_slots[i].material=mat


def _band(o,angle,shift,thickness,wear):
    # Reproject the hand-wrapped vinyl onto the existing oblate granite sphere.
    # Shift only the wrap, keeping both sphere and ground contact stationary.
    if o.data.users>1:o.data=o.data.copy()
    for v in o.data.vertices:
        x,y,z=v.co
        a=math.atan2(y,x)
        w=a+o.parent.rotation_euler.z+angle
        nz=.297+(z-.297)*thickness+shift+.018*math.sin(w)+.003*math.sin(3*w)
        r=.265*math.sqrt(1.-((nz-.297)/.25)**2)
        v.co=(r*math.cos(a),r*math.sin(a),nz)
    o.data.update()
    _unique_tint(o,(.94-wear,.92-wear,.9),wear)


def _plants(o,j,rng):
    """Asymmetric growth, drooping outer leaves, residual flowers."""
    if o.data.users>1:o.data=o.data.copy()
    mesh=o.data
    a=rng.random()*math.tau
    h=rng.uniform(.75,1.22)
    spread=rng.uniform(.93,1.14)
    if j==3:h,spread=1.27,1.08
    if j==12:h,spread=.68,1.06
    vn=np.empty((len(mesh.vertices),3),'f')
    mesh.vertices.foreach_get('co',vn.ravel())
    x,y,z=vn.T
    height=np.maximum(z-.425,0.)
    r=np.hypot(x,y)
    az=np.arctan2(y,x)+a
    crown=np.sin(az*3+a)*.16+np.cos(az*5)*.094+np.sin(az)*.24
    z+=height*(h-1.+crown*np.minimum(1.,r*5.))
    x*=spread+.08*np.cos(3*az)
    y*=spread+.11*np.sin(2*az)
    x+=height*.23*math.cos(a)
    y+=height*.19*math.sin(a)
    mesh.vertices.foreach_set('co',vn.ravel())
    # Vary whole five-petal blooms and leaf colour by individual clump.
    drop=rng.uniform(.08,.67)
    shade=rng.uniform(.02,.55)
    tone=2 if j%3==1 else 0
    remove=False
    for p in mesh.polygons:
        if p.material_index<3:
            if rng.random()<shade:p.material_index=tone
            remove=rng.random()<drop
            leaf=rng.randrange(3)
        elif remove:
            p.material_index=leaf
    mesh.update()


def apply(common_collection):
    """Update the supplied collection in place. Safe to re-run or omit roads."""
    objs=list(common_collection.all_objects)
    selected=[o for o in objs if o.type=='MESH' and not o.get(TAG)]
    stone=[o for o in selected if o.name.startswith(('牌坊门｜石柱与柱础','牌坊门｜梁与额枋'))]
    if stone:
        group=_rain_group()
        for o in stone:
            _masonry(o.data,'石柱' in o.name)
            for m in o.data.materials:
                if m and '风化' in m.name:_insert(m,group)
            o[TAG]=True
    balls=sorted((o for o in selected if o.name.startswith('圆形路障')),key=lambda o:o.location.x)
    bands={o.parent:o for o in objs if o.parent and o.name.startswith('反光带 · 黄黑斜纹')}
    palette=[
        (.4,.005,1.03,.012,(.87,.89,.91)),(2.9,-.008,.92,.106,(.76,.74,.71)),
        (4.6,.009,1.06,-.05,(.96,1.,1.08)),(1.7,-.016,.97,.144,(.61,.63,.68)),
        (5.7,.009,1.04,.021,(.92,.86,.78)),(2.6,-.002,.90,.089,(.83,.84,.89))
    ]
    rng=random.Random(29324)
    for j,o in enumerate(balls):
        angle,z,width,wear,tint=palette[j%len(palette)]
        _unique_tint(o,tint)
        scale=rng.uniform(.98,1.02)
        o.scale*=scale
        o.location.z+=(1.-scale)*.047
        if o in bands:_band(bands[o],angle,z,width,wear)
        o[TAG]=True
    pots=sorted((o for o in selected if o.name.startswith('翻沿花钵')),key=lambda o:o.name)
    plants={tuple(o.location):o for o in selected if o.name.startswith('红花与灌木')}
    colors=[(.71,.75,.84),(.98,1.,1.04),(.88,.75,.61),(.91,.95,1.06),(.55,.54,.52)]
    for j,o in enumerate(pots):
        plant=plants.get(tuple(o.location))
        tint=colors[(j*7+j//3)%len(colors)]
        _unique_tint(o,tint)
        o.rotation_euler.z+=rng.random()*math.tau
        offset=rng.uniform(-.105,.105),rng.uniform(-.12,.12)
        w,h=rng.uniform(.968,1.03),rng.uniform(.956,1.04)
        for item in (o,plant):
            if item is None:continue
            item.location.x+=offset[0]
            item.location.y+=offset[1]
            item.location.z+=(1.-h)*.044
            item.scale=(w,w,h)
            item[TAG]=True
        if plant:_plants(plant,j,rng)
    return dict(masonry=len(stone),balls=len(balls),wraps=sum(o in bands for o in balls),pots=len(pots))
