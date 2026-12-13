# SPDX-License-Identifier: GPL-3.0-only
"""Editable surface wear for the Wushan sports complex.
Use build(parent_collection) on the populated file, without a save or render operator.
Keeps the old surface shader chains and all unrelated material assignments intact.
"""
import bpy
from mathutils import Vector

_PREFIXES=('树伞广场 / 花池','庭院与泳馆 · 石砌树池','环廊 / ','泳馆 · 入口石阶',
           '主馆 / 入口','东馆 / 辅房','三馆 · 地面分格','三馆 · 连桥水磨石','树伞 ')
_STONES=('花岗岩铺地','花岗岩','三馆砂石','三馆石灰','三馆石浅','三馆石深',
         '地面分缝','浅色混凝土','石英砂白','土陶','沿石','旧烧面','壤土','浅色搪瓷')
_FIRST='三馆 · 板边起点米'
_LAST='三馆 · 板边终点米'
_DONE='三馆_表面养护'


def _wear(base):
    """Metric stone seams, local occlusion, rain runoff and high frequency grit."""
    name='三馆风化 / '+base.name.split('/')[-1].strip()
    if bpy.data.materials.get(name) and bpy.data.materials[name].get(_DONE):
        return bpy.data.materials[name]
    m=base.copy();m.name=name;m[_DONE]=True
    t=m.node_tree
    bs=next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    link=t.links.new
    stone=not base.name.endswith(('浅色搪瓷','石英砂白'))
    well=base.name.endswith(('旧烧面','沿石','壤土','土陶'))
    def nd(kind,x,y,title):
        n=t.nodes.new('ShaderNode'+kind)
        n.location=(x,y-2150);n.label=title
        return n
    def src(i,v):
        if isinstance(v,(float,int,tuple)):i.default_value=v
        else:link(v,i)
    def math(op,a,b,x,y,label=''):
        n=nd('Math',x,y,label);n.operation=op
        src(n.inputs[0],a);src(n.inputs[1],b)
        return n.outputs[0]
    def remap(value,a,b,c,d,x,y,title):
        n=nd('MapRange',x,y,title)
        n.clamp=True
        for i,v in enumerate((value,a,b,c,d)):src(n.inputs[i],v)
        return n.outputs[0]
    def previous(k):
        sock=bs.inputs[k]
        if sock.is_linked:return sock.links[0].from_socket
        return tuple(sock.default_value) if k=='Base Color' else float(sock.default_value)
    pos=nd('NewGeometry',-3280,-150,'世界坐标')
    def noise(vec,scale,x,y,label,detail):
        n=nd('TexNoise',x,y,label)
        link(vec,n.inputs[0]);n.inputs['Scale'].default_value=scale
        n.inputs['Detail'].default_value=detail;n.inputs['Roughness'].default_value=.65
        return n.outputs['Fac']
    stretch=nd('VectorMath',-2970,-200,'顺重力方向的水迹')
    stretch.operation='MULTIPLY';link(pos.outputs['Position'],stretch.inputs[0])
    stretch.inputs[1].default_value=(1.2,1.2,.23)
    stain=noise(stretch.outputs[0],3.1,-2740,-100,'水迹与雨溅',4.7)
    grain=noise(pos.outputs['Position'],137.,-2690,-680,'裸露骨料',2.4)
    patches=noise(pos.outputs['Position'],.52,-2690,-1050,'干湿斑块',4.4)
    dust=remap(stain,.31,.68,.26,.92,-2480,-110,'滞尘不均')
    weather=remap(patches,.31,.71,.16 if stone else .085,.008,-2420,-1030,'表面褪色')
    # Physical proximity to risers, masonry, rail feet and kerbstones.
    ao=nd('AmbientOcclusion',-2740,340,'邻接面沉积范围')
    ao.samples=3;ao.only_local=False
    ao.inputs['Distance'].default_value=.17 if well else .25
    cavity=remap(ao.outputs['AO'],.99,.35,0.,.62 if stone else .42,-2440,300,'接触角积尘')
    # Interpolated distances to the four actual edges of the stone piece.
    distances=[]
    for k,attr in enumerate((_FIRST,_LAST)):
        node=nd('Attribute',-3250,1200-k*385,attr);node.attribute_name=attr
        xyz=nd('SeparateXYZ',-3010,1160-k*385,'板边分量');link(node.outputs['Vector'],xyz.inputs[0])
        distances.append(math('MINIMUM',xyz.outputs[0],xyz.outputs[1],-2800,1160-k*385))
    edge=math('MINIMUM',*distances,-2570,960,'距最近接缝')
    seam=remap(edge,.001,.035 if well else .056,.34 if well else .215,0.,-2360,990,'接缝滞留')
    combined=math('ADD',seam,cavity,-1990,750,'积尘和湿缝')
    irregular=math('MULTIPLY',combined,dust,-1760,490,'断续渗痕')
    mottling=math('ADD',irregular,weather,-1550,210,'面层变色')
    if well or not stone:
        xyz=nd('SeparateXYZ',-2100,-570,'离地标高');link(pos.outputs['Position'],xyz.inputs[0])
        sole=remap(xyz.outputs[2],.07,.29 if well else .52,.42 if well else .28,0.,
                   -1860,-570,'树池脚与立柱底缘')
        splash=math('MULTIPLY',sole,dust,-1540,-530,'雨溅')
        mottling=math('ADD',mottling,splash,-1290,210)
    amount=math('MINIMUM',mottling,.73,-1070,320,'保留原石纹')
    mud=nd('MixRGB',-805,400,'泥尘 · 保留原材质');mud.blend_type='MULTIPLY'
    src(mud.inputs[1],previous('Base Color'));link(amount,mud.inputs[0])
    mud.inputs[2].default_value=(.29,.214,.133,1) if stone else (.40,.34,.27,1)
    link(mud.outputs[0],bs.inputs['Base Color'])
    rough=nd('MixRGB',-828,30,'细沙粗糙度')
    val=previous('Roughness');src(rough.inputs[1],(val,val,val,1) if isinstance(val,float) else val);src(rough.inputs[2],(.92,.92,.92,1))
    link(amount,rough.inputs[0]);link(rough.outputs[0],bs.inputs['Roughness'])
    detail=math('MULTIPLY',grain,.32,-1340,-849,'矿物颗粒')
    h=math('SUBTRACT',detail,seam,-1070,-650,'磨蚀的边沿')
    bump=nd('Bump',-780,-485,'磨毛面与旧接缝')
    bump.inputs['Strength'].default_value=.31 if stone else .17
    bump.inputs['Distance'].default_value=.0036 if stone else .0012
    normal=bs.inputs['Normal']
    if normal.is_linked:link(normal.links[0].from_socket,bump.inputs['Normal'])
    link(h,bump.inputs['Height']);link(bump.outputs[0],normal)
    return m


def build(parent_collection):
    """Create local material variants only on selected sports-complex faces."""
    changed=0;surfaces=0;copies={}
    for ob in list(bpy.data.objects):
        if ob.type!='MESH' or not ob.name.startswith(_PREFIXES) or ob.get(_DONE):continue
        if not ob.data.materials:continue
        slots={i:m for i,m in enumerate(ob.data.materials) if m and m.name.endswith(_STONES)
               and m.node_tree and any(n.type=='BSDF_PRINCIPLED' for n in m.node_tree.nodes)}
        if not slots:continue
        if ob.data.users>1:ob.data=ob.data.copy()
        me=ob.data
        a=me.attributes.get(_FIRST) or me.attributes.new(_FIRST,'FLOAT_VECTOR','CORNER')
        b=me.attributes.get(_LAST) or me.attributes.new(_LAST,'FLOAT_VECTOR','CORNER')
        a=me.attributes[_FIRST]
        indices={}
        # Some built meshes span e.g. both the stadium and a separate teaching
        # block. Only the faces inside the stadium envelope receive new slots.
        for poly in me.polygons:
            idx=poly.material_index
            if idx not in slots:continue
            x,y,z=ob.matrix_world@poly.center
            if not (-80<x<319 and -601<y<-487 and -.14<z<7.1):continue
            if idx not in indices:
                original=slots[idx]
                if original.name not in copies:copies[original.name]=_wear(original)
                indices[idx]=len(me.materials);me.materials.append(copies[original.name])
            poly.material_index=indices[idx]
            surfaces+=1
            if poly.loop_total==4:
                pts=[ob.matrix_world@me.vertices[j].co for j in poly.vertices]
                w=.5*((pts[1]-pts[0]).length+(pts[2]-pts[3]).length)
                h=.5*((pts[2]-pts[1]).length+(pts[0]-pts[3]).length)
                for k,(u,v) in zip(poly.loop_indices,((0,0),(w,0),(w,h),(0,h))):
                    a.data[k].vector=(u,v,0);b.data[k].vector=(w-u,h-v,0)
            else:
                for k in poly.loop_indices:
                    a.data[k].vector=(1,1,0);b.data[k].vector=(1,1,0)
        if indices:changed+=1;ob[_DONE]=True
        me.update()
    return {'objects':changed,'faces':surfaces,'materials':len(copies)}
